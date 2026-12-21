import { requireAuth } from '@/lib/auth';
import { isRecord } from '@/lib/deckInput';
import { isAspect } from '@/lib/deckRules';
import { pickError } from '@/lib/heroDraft';
import { EVENTS, notifySession } from '@/lib/pusher';
import { inviteCode } from '@/lib/sessionConstants';
import { computeSessionCollection, controlledSeat, withLockedRoster } from '@/lib/sessions';

import type { APIRoute } from 'astro';

export const PATCH: APIRoute = async (context) => {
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
  const { heroCardId, aspects, isLocked, deckId } = body;
  const picking = heroCardId !== undefined || aspects !== undefined || isLocked !== undefined;
  if (!picking && deckId === undefined) return invalid('No changes provided.');
  if (isLocked !== undefined && isLocked !== true)
    return invalid('Cannot unlock after locking in.');
  if (
    heroCardId !== undefined &&
    heroCardId !== null &&
    (typeof heroCardId !== 'string' || !heroCardId)
  )
    return invalid('Invalid hero.');
  if (deckId !== undefined && deckId !== null && (typeof deckId !== 'string' || !deckId))
    return invalid('Invalid deck.');
  if (aspects !== undefined && (!Array.isArray(aspects) || !aspects.every(isAspect)))
    return invalid('Invalid aspects.');

  const response = await withLockedRoster(code, async (session, tx) => {
    const player = controlledSeat(session, userId, body.seatId);
    if (!player) return invalid('Not a participant.', 403);
    if (deckId !== undefined && (session.status === 'building' || session.status === 'completed'))
      return invalid('Session decks cannot be reassigned after building starts.', 409);
    if (picking && (session.status !== 'drafting' || player.isLocked))
      return invalid('Picks can only change during the draft before lock-in.', 409);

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
        return invalid('Another player locked this hero. Choose a different hero.', 409);
      const hero = nextId
        ? await tx.heroCard.findFirst({
            where: { id: nextId, identities: { some: {} } },
            select: { id: true, isMultiAspect: true },
          })
        : null;
      if (nextId && !hero) return invalid('Hero not found.', 404);
      const { collectionCodes } = await computeSessionCollection(session, []);
      const issue = pickError(hero, nextAspects, !!isLocked, new Set(collectionCodes));
      if (issue) return invalid(issue);
    }
    if (deckId) {
      if (session.participants.some((p) => p.id !== player.id && p.deckId === deckId))
        return invalid('This deck is already linked to another seat.', 409);
      const deck = await tx.deck.findUnique({
        where: { id: deckId },
        select: { userId: true, heroCardId: true },
      });
      if (!deck) return invalid('Deck not found.', 404);
      if (deck.userId !== userId) return invalid('Not your deck.', 403);
      if (deck.heroCardId !== nextId) return invalid('Deck does not match the selected hero.');
    }
    await tx.sessionParticipant.update({
      where: { id: player.id },
      data: {
        ...(picking && { heroCardId: nextId, aspects: nextAspects }),
        ...(isLocked && { isLocked: true }),
        ...(deckId !== undefined ? { deckId } : changed ? { deckId: null } : {}),
      },
    });
    return Response.json({ ok: true });
  });
  if (response.ok)
    await notifySession(code, isLocked ? EVENTS.PARTICIPANT_LOCKED : EVENTS.PARTICIPANT_UPDATED);
  return response;
};

function invalid(error: string, status = 400) {
  return Response.json({ error }, { status });
}
