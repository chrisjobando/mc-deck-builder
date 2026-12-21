import { requireAuth } from '@/lib/auth';
import { loadDeckCards } from '@/lib/builder-data';
import { createDeckCatalog, DeckInputError, prepareDeck } from '@/lib/deckInput';
import { handleDeckRequest } from '@/lib/deckRequest';
import { isDeckJson } from '@/lib/deckRules';
import { EVENTS, notifySession } from '@/lib/pusher';
import { sameAspects } from '@/lib/sessionBuild';
import { inviteCode } from '@/lib/sessionConstants';
import { controlledSeat, withLockedRoster } from '@/lib/sessions';

import type { APIRoute } from 'astro';

export const POST: APIRoute = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  const userId = user.id;
  if (!userId) return new Response(null, { status: 401 });
  const code = inviteCode(context.params.code ?? '');
  if (!code) return Response.json({ error: 'Invalid invite code.' }, { status: 400 });

  const response = await handleDeckRequest(context.request, (body) =>
    withLockedRoster(code, async (session, tx) => {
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
        [...cards, ...sideboard].map((entry) => entry.cardId),
        tx
      );
      const { data } = prepareDeck({ ...body, aspects }, createDeckCatalog(pool, [heroCard]));
      const select = { id: true, updatedAt: true };
      const saved = deck
        ? (
            await tx.deck.updateManyAndReturn({
              where: { id: deck.id, userId, updatedAt: deck.updatedAt },
              data: { ...data, isPublic: undefined },
              select,
            })
          )[0]
        : await tx.deck.create({ data: { ...data, userId, isPublic: false }, select });
      if (!saved)
        throw new DeckInputError(
          'This deck changed elsewhere. Reload before editing further.',
          {},
          409
        );
      const reserved = player.reserved?.filter((id) =>
        data.cards.some((card) => card.cardId === id)
      );
      if (!deck || reserved?.length !== player.reserved?.length)
        await tx.sessionParticipant.update({
          where: { id: player.id },
          data: {
            deckId: saved.id,
            ...(reserved?.length !== player.reserved?.length && { reserved }),
          },
        });
      return Response.json(
        { deckId: saved.id, version: saved.updatedAt.toISOString() },
        { status: deck ? 200 : 201 }
      );
    })
  );
  if (response.ok) await notifySession(code, EVENTS.PARTICIPANT_UPDATED);
  return response;
};
