import { requireAuth } from '@/lib/auth';
import { loadDeckCards } from '@/lib/builder-data';
import { rpc } from '@/lib/db';
import { createDeckCatalog, DeckInputError, prepareDeck } from '@/lib/deckInput';
import { handleDeckRequest } from '@/lib/deckRequest';
import { isDeckJson } from '@/lib/deckRules';
import { EVENTS } from '@/lib/realtime';
import { sameAspects } from '@/lib/sessionBuild';
import { inviteCode, ROOM_CHANGED } from '@/lib/sessionConstants';
import { controlledSeat, getSessionByCode, sessionWrite, withSession } from '@/lib/sessions';

import type { RequestHandler } from '@sveltejs/kit';

import type { SavedDeck } from '@/lib/deckRequest';
import type { SessionWithParticipants } from '@/lib/sessions';

// Any seat's save or pick changes the room revision, so a write can lose that race
// more than once. Each retry revalidates the fresh room; the bound keeps a busy room
// from looping.
const ATTEMPTS = 3;

export const POST: RequestHandler = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  const userId = user.id;
  if (!userId) return new Response(null, { status: 401 });
  const code = inviteCode(context.params.code ?? '');
  if (!code) return Response.json({ error: 'Invalid invite code.' }, { status: 400 });

  return handleDeckRequest(context.request, (body) =>
    withSession(code, EVENTS.PARTICIPANT_UPDATED, async (first) => {
      let session = first;
      let player = seatFor(session, userId, body);

      const { cards, sideboard = [] } = body;
      if (!isDeckJson(cards) || !isDeckJson(sideboard))
        throw new DeckInputError('Invalid card quantities.');
      const { heroCard, aspects } = player;
      const pool = await loadDeckCards(
        [heroCard.id],
        [...cards, ...sideboard].map((entry) => entry.cardId)
      );
      const { data } = prepareDeck({ ...body, aspects }, createDeckCatalog(pool, [heroCard]));

      for (let attempt = 1; ; attempt++) {
        const saved = await rpc<SavedDeck | null>('mc_session_save', {
          ...sessionWrite(session, userId),
          p_seat: player.id,
          p_mode: 'save',
          p_data: { ...data, isPublic: player.deck ? undefined : false },
        });
        if (saved)
          return Response.json(
            { deckId: saved.id, version: saved.updatedAt },
            { status: player.deck ? 200 : 201 }
          );
        // SQL refuses a stale roster snapshot and a rejected write the same way. Reread
        // the room: if only its revision moved (for example a teammate saved their own
        // deck), revalidate this seat against it and write again. Otherwise it is a
        // genuine conflict.
        const fresh = await getSessionByCode(code);
        if (!fresh) throw new DeckInputError('Session not found.', {}, 404);
        if (fresh.id !== first.id || sameRevision(fresh, session)) throw deckChanged();
        // Judge the newest room even when this was the last attempt, so a real conflict
        // is never reported as retryable.
        const next = seatFor(fresh, userId, body);
        // A first save has no deck ID to pin, so the same seat in the same room must.
        if (next.id !== player.id) throw deckChanged();
        if (attempt >= ATTEMPTS)
          throw new DeckInputError(
            'The room changed while saving. Your changes are still here; try again.',
            { code: ROOM_CHANGED },
            409
          );
        session = fresh;
        player = next;
      }
    })
  );
};

function deckChanged() {
  return new DeckInputError('This deck changed elsewhere. Reload before editing further.', {}, 409);
}

function sameRevision(a: SessionWithParticipants, b: SessionWithParticipants) {
  return JSON.stringify(a.revision) === JSON.stringify(b.revision);
}

// Every check here must pass against the exact room snapshot SQL will verify.
function seatFor(session: SessionWithParticipants, userId: string, body: Record<string, unknown>) {
  const player = controlledSeat(session, userId, body.seatId);
  if (!player) throw new DeckInputError('Not a participant.', {}, 403);
  const { deck, heroCard, aspects } = player;
  if (session.status !== 'building' || !player.isLocked || !heroCard)
    throw new DeckInputError('This session is not open for building.', {}, 409);
  if (body.heroCardId !== heroCard.id || !sameAspects(aspects, body.aspects))
    throw new DeckInputError('Use the hero and aspects selected for this seat.');
  if (deck && (deck.userId !== userId || deck.heroCardId !== heroCard.id))
    throw new DeckInputError('The linked deck does not match your seat.', {}, 409);
  if (
    (body.deckId ?? null) !== player.deckId ||
    (body.version ?? null) !== (deck?.updatedAt.toISOString() ?? null)
  )
    throw deckChanged();
  return { ...player, heroCard };
}
