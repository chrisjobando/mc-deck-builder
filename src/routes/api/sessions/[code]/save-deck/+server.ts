import { requireAuth } from '@/lib/auth';
import { loadDeckCards } from '@/lib/builder-data';
import { rpc } from '@/lib/db';
import { createDeckCatalog, DeckInputError, prepareDeck } from '@/lib/deckInput';
import { handleDeckRequest } from '@/lib/deckRequest';
import { isDeckJson } from '@/lib/deckRules';
import { EVENTS } from '@/lib/realtime';
import { sameAspects } from '@/lib/sessionBuild';
import { inviteCode } from '@/lib/sessionConstants';
import { controlledSeat, sessionWrite, withSession } from '@/lib/sessions';

import type { RequestHandler } from '@sveltejs/kit';

import type { SavedDeck } from '@/lib/deckRequest';

export const POST: RequestHandler = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  const userId = user.id;
  if (!userId) return new Response(null, { status: 401 });
  const code = inviteCode(context.params.code ?? '');
  if (!code) return Response.json({ error: 'Invalid invite code.' }, { status: 400 });

  return handleDeckRequest(context.request, (body) =>
    withSession(code, EVENTS.PARTICIPANT_UPDATED, async (session) => {
      const player = controlledSeat(session, userId, body.seatId);
      if (!player) throw new DeckInputError('Not a participant.', {}, 403);
      if (session.status !== 'building' || !player.isLocked || !player.heroCard)
        throw new DeckInputError('This session is not open for building.', {}, 409);
      const { deck, heroCard, aspects } = player;
      if (body.heroCardId !== heroCard.id || !sameAspects(aspects, body.aspects))
        throw new DeckInputError('Use your locked hero and aspects.');
      if (deck && (deck.userId !== userId || deck.heroCardId !== heroCard.id))
        throw new DeckInputError('The linked deck does not match your seat.', {}, 409);
      if (
        (body.deckId ?? null) !== player.deckId ||
        (body.version ?? null) !== (deck?.updatedAt.toISOString() ?? null)
      )
        throw new DeckInputError(
          'This deck changed elsewhere. Reload before editing further.',
          {},
          409
        );

      const { cards, sideboard = [] } = body;
      if (!isDeckJson(cards) || !isDeckJson(sideboard))
        throw new DeckInputError('Invalid card quantities.');
      const pool = await loadDeckCards(
        [heroCard.id],
        [...cards, ...sideboard].map((entry) => entry.cardId)
      );
      const { data } = prepareDeck({ ...body, aspects }, createDeckCatalog(pool, [heroCard]));
      const saved = await rpc<SavedDeck | null>('mc_session_save', {
        ...sessionWrite(session, userId),
        p_seat: player.id,
        p_mode: 'save',
        p_data: { ...data, isPublic: deck ? undefined : false },
      });
      if (!saved)
        throw new DeckInputError(
          'This deck changed elsewhere. Reload before editing further.',
          {},
          409
        );
      return Response.json(
        { deckId: saved.id, version: saved.updatedAt },
        { status: deck ? 200 : 201 }
      );
    })
  );
};
