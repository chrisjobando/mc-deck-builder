import { requireAuth } from '@/lib/auth';
import { loadBuilderHero, loadDeckCards, loadDeckCatalog, loadHeroList } from '@/lib/builder-data';
import { prisma } from '@/lib/db';
import { DeckInputError, isRecord, prepareDeck } from '@/lib/deckInput';
import { compatibleSeats, handleDeckRequest } from '@/lib/deckRequest';
import { pickError } from '@/lib/heroDraft';
import { EVENTS, notifySession } from '@/lib/pusher';
import { inviteCode } from '@/lib/sessionConstants';
import { computeSessionCollection, controlledSeat, withLockedRoster } from '@/lib/sessions';

import type { Prisma } from '@prisma/client';
import type { APIRoute } from 'astro';

export const GET: APIRoute = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id) return new Response(null, { status: 401 });
  const heroId = context.url.searchParams.get('hero');
  if (heroId) {
    const [setup, kit] = await Promise.all([loadBuilderHero(heroId), loadDeckCards([heroId], [])]);
    if (!setup) return Response.json({ error: 'Hero unavailable.' }, { status: 404 });
    return Response.json({ ...setup, kit });
  }
  const [heroes, decks] = await Promise.all([
    loadHeroList(),
    prisma.deck.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        heroCardId: true,
        name: true,
        aspects: true,
        isPublic: true,
      },
    }),
  ]);
  return Response.json(
    {
      heroes: heroes.map(({ id, name, isMultiAspect, packCode, packName }) => ({
        id,
        name,
        isMultiAspect,
        packCode,
        packName,
      })),
      decks,
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
};

export const POST: APIRoute = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  const userId = user.id;
  if (!userId) return new Response(null, { status: 401 });
  return handleDeckRequest(context.request, async (body) => {
    const { deck, currentId, mode, version, sessionCode } = body;
    if (
      !isRecord(deck) ||
      typeof deck.heroCardId !== 'string' ||
      !deck.heroCardId ||
      !Array.isArray(deck.cards) ||
      !Array.isArray(deck.sideboard) ||
      (mode !== 'copy' && mode !== 'replace' && mode !== 'switch')
    )
      throw new DeckInputError('Review the deck before importing.');
    const code = typeof sessionCode === 'string' && inviteCode(sessionCode);
    if (!code && body.seatId !== undefined) throw new DeckInputError('Choose a session.');
    if (sessionCode !== undefined && !code) throw new DeckInputError('Invalid session code.');
    const [catalog, identity] = await Promise.all([
      loadDeckCatalog(deck.heroCardId),
      prisma.heroCard.findFirst({
        where: { id: deck.heroCardId, identities: { some: {} } },
        select: { id: true },
      }),
    ]);
    if (!identity) throw new DeckInputError('This hero is unavailable in the builder.', {}, 404);
    if (
      mode === 'switch' &&
      (!isRecord(body.guide) || !isRecord(body.guide.strategy) || !('description' in body.guide))
    )
      throw new DeckInputError('Invalid deck notes.');
    const guide =
      mode === 'switch' && isRecord(body.guide)
        ? { strategy: body.guide.strategy, description: body.guide.description }
        : {};
    const { data } = prepareDeck(
      {
        ...guide,
        heroCardId: deck.heroCardId,
        name: deck.name,
        aspects: deck.aspects,
        cards: deck.cards,
        sideboard: deck.sideboard,
      },
      catalog
    );
    const { heroCardId, aspects, cards, sideboard } = data;
    const hero = catalog.heroes.get(heroCardId);
    if (!hero) throw new DeckInputError('Hero not found.', {}, 404);

    const creating = mode === 'copy' || (mode === 'switch' && !!code && currentId == null);
    const save = async (db: Prisma.TransactionClient) => {
      const select = { id: true, updatedAt: true };
      if (creating) {
        return db.deck.create({ data: { ...data, userId }, select });
      }
      if (
        typeof currentId !== 'string' ||
        !currentId ||
        currentId === body.sourceDeckId ||
        typeof version !== 'string' ||
        !Number.isFinite(Date.parse(version))
      )
        throw new DeckInputError('Choose a different saved deck to replace.');
      const [saved] = await db.deck.updateManyAndReturn({
        where: {
          id: currentId,
          userId,
          updatedAt: new Date(version),
          ...(mode === 'replace' && { heroCardId }),
          ...compatibleSeats(heroCardId, aspects, code || undefined),
        },
        data: {
          aspects,
          cards,
          sideboard,
          ...(mode === 'switch' && {
            heroCardId,
            name: data.name,
            description: data.description,
            strategy: data.strategy,
          }),
        },
        select,
      });
      if (!saved)
        throw new DeckInputError(
          'This deck changed or is linked to another session. Reload and check its current pick.',
          {},
          409
        );
      return saved;
    };
    const confirmed = (deck: { id: string; updatedAt: Date }) =>
      Response.json(
        { deckId: deck.id, version: deck.updatedAt.toISOString() },
        { status: creating ? 201 : 200 }
      );
    if (!code) return confirmed(await save(prisma));
    const response = await withLockedRoster(code, async (session, tx) => {
      const player = controlledSeat(session, userId, body.seatId);
      if (!player) throw new DeckInputError('Not a participant.', {}, 403);
      if (session.status !== 'building' || !player.isLocked || !player.heroCardId)
        throw new DeckInputError('Imports are only available while building.', {}, 409);
      if (
        (currentId ?? null) !== player.deckId ||
        (version ?? null) !== (player.deck?.updatedAt.toISOString() ?? null)
      )
        throw new DeckInputError('Your session deck changed. Reload and try again.', {}, 409);
      if (mode === 'replace' && player.heroCardId !== heroCardId)
        throw new DeckInputError('A different hero needs a new private deck.');
      if (
        session.participants.some(
          (p) => p.id !== player.id && p.isLocked && p.heroCardId === heroCardId
        )
      )
        throw new DeckInputError('A teammate has already locked this hero.', {}, 409);
      const { collectionCodes } = await computeSessionCollection(session, []);
      const issue = pickError(hero, aspects, true, new Set(collectionCodes));
      if (issue) throw new DeckInputError(issue);
      const saved = await save(tx);
      await tx.sessionParticipant.update({
        where: { id: player.id },
        data: {
          heroCardId,
          aspects,
          deckId: saved.id,
          ...(player.requestedById && player.heroCardId !== heroCardId && { requestedById: null }),
          ...(player.reserved?.length && { reserved: [] }),
        },
      });
      return confirmed(saved);
    });
    if (response.ok) await notifySession(code, EVENTS.PARTICIPANT_UPDATED);
    return response;
  });
};
