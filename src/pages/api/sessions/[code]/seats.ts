import { requireAuth } from '@/lib/auth';
import { loadDeckCards } from '@/lib/builder-data';
import { createDeckCatalog, DeckInputError, prepareDeck } from '@/lib/deckInput';
import { handleDeckRequest } from '@/lib/deckRequest';
import { isDeckJson } from '@/lib/deckRules';
import { EVENTS, notifySession } from '@/lib/pusher';
import { sameAspects } from '@/lib/sessionBuild';
import { inviteCode, MAX_PLAYERS } from '@/lib/sessionConstants';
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
      const { action, seatId } = body;
      const { participants, hostId, status } = session;
      const host = userId === hostId;
      const ok = () => Response.json({ ok: true });
      if (action === 'reserve') {
        const player = controlledSeat(session, userId, seatId);
        if (!player) throw new DeckInputError('Not your seat.', {}, 403);
        const { reserved } = body;
        const cards = player.deck?.cards;
        if (
          status !== 'building' ||
          !player.isLocked ||
          !player.deck ||
          player.deck.userId !== userId ||
          !isDeckJson(cards) ||
          player.deck.updatedAt.toISOString() !== body.version
        )
          throw new DeckInputError('Save your current list before protecting cards.', {}, 409);
        if (
          !Array.isArray(reserved) ||
          reserved.length > cards.length ||
          !reserved.every((id) => cards.some((card) => card.cardId === id))
        )
          throw new DeckInputError('Only main deck cards can be protected.');
        await tx.sessionParticipant.update({
          where: { id: player.id },
          data: { reserved: [...new Set<string>(reserved)] },
        });
        return ok();
      }
      if (action !== 'request' && !host)
        throw new DeckInputError('Only the host can manage seats.', {}, 403);
      if (action === 'add') {
        if (status !== 'draft' && status !== 'drafting')
          throw new DeckInputError('Add seats before building.', {}, 409);
        if (participants.length >= MAX_PLAYERS)
          throw new DeckInputError('All four seats are taken.', {}, 409);
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (
          !name ||
          name.length > 40 ||
          participants.some(
            (p) => (p.managedName ?? p.user.name)?.toLowerCase() === name.toLowerCase()
          )
        )
          throw new DeckInputError('Choose a distinct seat name of 1–40 characters.');
        await tx.sessionParticipant.create({
          data: { sessionId: session.id, userId, managedName: name },
        });
        return ok();
      }
      const seat = participants.find(
        (p) => p.id === seatId && p.managedName && p.userId === hostId
      );
      if (!seat) throw new DeckInputError('This prepared seat is no longer available.', {}, 409);
      const where = { id: seat.id };
      if (action === 'remove' && (status === 'draft' || status === 'drafting')) {
        await tx.sessionParticipant.delete({ where });
        return ok();
      }
      if (
        status !== 'building' ||
        !seat.isLocked ||
        !seat.heroCard ||
        !seat.deck ||
        seat.deck.userId !== hostId
      )
        throw new DeckInputError('A locked, saved deck is required during building.', {}, 409);
      if (action === 'request') {
        if (seat.heroCard.id !== body.heroId)
          throw new DeckInputError('The hero changed. Choose a seat again.', {}, 409);
        if (
          participants.some((p) => p.userId === userId || p.requestedById === userId) ||
          seat.requestedById
        )
          throw new DeckInputError(
            'A player can only hold or request one available seat.',
            {},
            409
          );
        await tx.sessionParticipant.update({ where, data: { requestedById: userId } });
        return ok();
      }
      const requester = seat.requestedById;
      if (
        !requester ||
        requester !== body.requester ||
        participants.some((p) => p.userId === requester)
      )
        throw new DeckInputError('This request has changed. Refresh the lobby.', {}, 409);
      if (action === 'decline') {
        await tx.sessionParticipant.update({ where, data: { requestedById: null } });
        return ok();
      }
      if (action !== 'approve') throw new DeckInputError('Unknown seat action.');
      const { deck, heroCard } = seat;
      if (
        deck.id !== body.deckId ||
        deck.updatedAt.toISOString() !== body.version ||
        !isDeckJson(deck.cards) ||
        deck.heroCardId !== heroCard.id ||
        !sameAspects(seat.aspects, deck.aspects)
      )
        throw new DeckInputError(
          'The prepared deck changed. Refresh before handing it off.',
          {},
          409
        );
      const pool = await loadDeckCards(
        [heroCard.id],
        deck.cards.map((c) => c.cardId),
        tx
      );
      // Hand off only the shared main list. The original, sideboard and notes stay with the host.
      const { data } = prepareDeck(
        {
          name: deck.name,
          heroCardId: heroCard.id,
          aspects: seat.aspects,
          cards: deck.cards,
        },
        createDeckCatalog(pool, [heroCard])
      );
      const copy = await tx.deck.create({
        data: { ...data, userId: requester },
        select: { id: true },
      });
      await tx.sessionParticipant.update({
        where,
        data: { userId: requester, managedName: null, requestedById: null, deckId: copy.id },
      });
      return ok();
    })
  );
  if (response.ok) await notifySession(code, EVENTS.LOBBY_UPDATED);
  return response;
};
