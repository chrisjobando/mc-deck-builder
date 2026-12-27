import { requireAuth } from '@/lib/auth';
import { loadBuilderHero, loadDeckCards, loadDeckCatalog, loadHeroList } from '@/lib/builder-data';
import { rpc } from '@/lib/db';
import { DeckInputError, isRecord, prepareDeck } from '@/lib/deckInput';
import { handleDeckRequest } from '@/lib/deckRequest';
import { pickError } from '@/lib/heroDraft';
import { EVENTS } from '@/lib/realtime';
import { inviteCode } from '@/lib/sessionConstants';
import {
  computeSessionCollection,
  controlledSeat,
  sessionWrite,
  withSession,
} from '@/lib/sessions';

import type { RequestHandler } from '@sveltejs/kit';

import type { Deck } from '@/lib/db';
import type { SavedDeck } from '@/lib/deckRequest';
import type { SessionWithParticipants } from '@/lib/sessions';

export const GET: RequestHandler = async (context) => {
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
    rpc<Pick<Deck, 'aspects' | 'heroCardId' | 'id' | 'isPublic' | 'name'>[]>('mc_decks', {
      p_owner: user.id,
      p_summary: true,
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

export const POST: RequestHandler = async (context) => {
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
      rpc<{ id: string } | null>('mc_session_hero', { p_id: deck.heroCardId }),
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
    const save = async (session?: SessionWithParticipants, seat?: string) => {
      if (
        !creating &&
        (typeof currentId !== 'string' ||
          !currentId ||
          currentId === body.sourceDeckId ||
          typeof version !== 'string' ||
          !Number.isFinite(Date.parse(version)))
      )
        throw new DeckInputError('Choose a different saved deck to replace.');
      const payload = creating
        ? data
        : {
            aspects,
            cards,
            sideboard,
            ...(mode === 'switch' && {
              heroCardId,
              name: data.name,
              description: data.description,
              strategy: data.strategy,
            }),
          };
      const saved = session
        ? await rpc<SavedDeck | null>('mc_session_save', {
            ...sessionWrite(session, userId),
            p_seat: seat,
            p_mode: mode,
            p_data: payload,
          })
        : await rpc<SavedDeck | null>('mc_save_deck', {
            p_owner: userId,
            p_data: payload,
            ...(!creating && {
              p_id: currentId,
              p_version: new Date(String(version)).toISOString(),
            }),
            ...(mode === 'replace' && { p_required_hero: heroCardId }),
          });
      if (!saved)
        throw new DeckInputError(
          'This deck changed or is linked to another session. Reload and check its current pick.',
          {},
          409
        );
      return Response.json(
        { deckId: saved.id, version: saved.updatedAt },
        { status: creating ? 201 : 200 }
      );
    };
    if (!code) return save();
    return withSession(code, EVENTS.PARTICIPANT_UPDATED, async (session) => {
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
        throw new DeckInputError('A teammate has already reserved this hero.', {}, 409);
      const { collectionCodes } = computeSessionCollection(session);
      const issue = pickError(hero, aspects, true, new Set(collectionCodes));
      if (issue) throw new DeckInputError(issue);
      return save(session, player.id);
    });
  });
};
