import { requireAuth } from '@/lib/auth';
import { rpc } from '@/lib/db';
import { isRecord } from '@/lib/deckInput';
import { isAspect } from '@/lib/deckRules';
import { pickError } from '@/lib/heroDraft';
import { EVENTS } from '@/lib/realtime';
import { sameAspects } from '@/lib/sessionBuild';
import { inviteCode } from '@/lib/sessionConstants';
import {
  computeSessionCollection,
  controlledSeat,
  sessionWrite,
  staleSession,
  withSession,
} from '@/lib/sessions';

import type { RequestHandler } from '@sveltejs/kit';

import type { Deck } from '@/lib/db';

export const PATCH: RequestHandler = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  const userId = user.id;
  if (!userId) return new Response(null, { status: 401 });
  const code = inviteCode(context.params.code ?? '');
  if (!code) return invalid('Invalid invite code.');
  let body: unknown;
  try {
    body = await context.request.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return invalid('Invalid JSON.');
  }
  if (!isRecord(body)) return invalid('Expected a participant update.');
  const { heroCardId, aspects, isLocked, deckId, deckVersion } = body;
  const picking = heroCardId !== undefined || aspects !== undefined || isLocked !== undefined;
  if (!picking && deckId === undefined) return invalid('No changes provided.');
  if (isLocked !== undefined && isLocked !== true)
    return invalid('You can switch a reserved hero when building your deck.');
  if (
    heroCardId !== undefined &&
    heroCardId !== null &&
    (typeof heroCardId !== 'string' || !heroCardId)
  )
    return invalid('Invalid hero.');
  if (deckId !== undefined && deckId !== null && (typeof deckId !== 'string' || !deckId))
    return invalid('Invalid deck.');
  if (deckVersion !== undefined && (!deckId || typeof deckVersion !== 'string' || !deckVersion))
    return invalid('Invalid deck version.');
  if (aspects !== undefined && (!Array.isArray(aspects) || !aspects.every(isAspect)))
    return invalid('Invalid aspects.');

  const event = isLocked ? EVENTS.PARTICIPANT_LOCKED : EVENTS.PARTICIPANT_UPDATED;
  return withSession(code, event, async (session) => {
    const player = controlledSeat(session, userId, body.seatId);
    if (!player) return invalid('Not a participant.', 403);
    if (deckId !== undefined && (session.status === 'building' || session.status === 'completed'))
      return invalid('Session decks cannot be reassigned after building starts.', 409);
    if (picking && (session.status !== 'drafting' || player.isLocked))
      return invalid('You can edit a draft pick only before reserving a hero.', 409);

    const nextId = heroCardId === undefined ? player.heroCardId : heroCardId;
    const changed = nextId !== player.heroCardId;
    const nextAspects = aspects ?? (changed ? [] : player.aspects);
    if (picking) {
      if (
        nextId &&
        session.participants.some(
          (p) => p.id !== player.id && p.isLocked && p.heroCardId === nextId
        )
      )
        return invalid('Another player reserved this hero. Choose a different hero.', 409);
      const hero = nextId
        ? await rpc<{ id: string; isMultiAspect: boolean } | null>('mc_session_hero', {
            p_id: nextId,
          })
        : null;
      if (nextId && !hero) return invalid('Hero not found.', 404);
      const { collectionCodes } = computeSessionCollection(session);
      const issue = pickError(hero, nextAspects, !!isLocked, new Set(collectionCodes));
      if (issue) return invalid(issue);
    }
    if (deckId && session.participants.some((p) => p.id !== player.id && p.deckId === deckId))
      return invalid('This deck is already linked to another seat.', 409);
    if (deckId && (picking || deckVersion !== undefined)) {
      const deck = await rpc<Deck | null>('mc_owned_deck', { p_owner: userId, p_id: deckId });
      if (!deck) return invalid('That saved deck is unavailable.', 404);
      if (
        deck.updatedAt !== deckVersion ||
        deck.heroCardId !== nextId ||
        !sameAspects(deck.aspects, nextAspects)
      )
        return invalid('This deck changed. Choose your hero and deck again.', 409);
    }
    const result = await rpc<number>('mc_session_pick', {
      ...sessionWrite(session, userId),
      p_seat: player.id,
      p_data: {
        ...(picking && { heroCardId: nextId, aspects: nextAspects }),
        ...(isLocked && { isLocked: true }),
        ...(deckId !== undefined ? { deckId } : changed ? { deckId: null } : {}),
      },
    });
    if (result === 404) return invalid('Deck not found.', 404);
    if (result === 403) return invalid('Not your deck.', 403);
    if (result === 400) return invalid('Deck does not match the selected hero.');
    if (result !== 200) return staleSession();
    return Response.json({ ok: true });
  });
};

function invalid(error: string, status = 400) {
  return Response.json({ error }, { status });
}
