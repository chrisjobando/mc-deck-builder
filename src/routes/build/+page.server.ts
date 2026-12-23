import { error, redirect } from '@sveltejs/kit';

import { getUser, getUserCollection, getUserOwnedPacks } from '@/lib/auth';
import { loadBuilderHero, loadBuilderPool, loadHeroGrid } from '@/lib/builder-data';
import { packPool } from '@/lib/builderPool';
import { signInWithReturn } from '@/lib/clientFetch';
import { rpc } from '@/lib/db';
import { parseStrategy } from '@/lib/deckInput';
import { isDeckJson } from '@/lib/deckRules';
import { inviteCode, seatKey } from '@/lib/sessionConstants';
import { controlledSeat, getSessionByCode, lobbySnapshot } from '@/lib/sessions';

import type { Deck } from '@/lib/db';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  event.setHeaders({ 'Cache-Control': 'private, no-store' });
  const user = await getUser(event);
  if (!user?.id) redirect(302, signInWithReturn(event.url.pathname + event.url.search));
  const params = event.url.searchParams;
  const code = inviteCode(params.get('session') ?? '');
  const room = code ? await getSessionByCode(code) : null;
  const seat = room ? controlledSeat(room, user.id, params.get('seat') ?? undefined) : undefined;
  if (params.has('seat') && !seat) error(404, 'Page not found');
  if (params.has('session')) {
    if (!room || !seat || params.has('hero') || params.has('deck')) error(404, 'Page not found');
    if (room.status !== 'building' || !seat.isLocked || !seat.heroCardId)
      redirect(302, `/sessions/${code}`);
  }
  const deckId = seat?.deckId ?? params.get('deck');
  const deck = deckId
    ? await rpc<Deck | null>('mc_owned_deck', { p_id: deckId, p_owner: user.id })
    : null;
  if (deckId !== null && (!deck || (seat && deck.heroCardId !== seat.heroCardId)))
    error(404, 'Page not found');
  const heroId = seat?.heroCardId ?? deck?.heroCardId ?? params.get('hero');
  const setup = heroId ? await loadBuilderHero(heroId) : null;
  const hero = setup?.hero;
  if (heroId !== null && !hero) error(404, 'Page not found');
  const cards = deck ? deck.cards : [];
  const sideboard = deck ? deck.sideboard : [];
  if (!isDeckJson(cards) || !isDeckJson(sideboard))
    error(422, 'This deck has unreadable card data. It has not been changed.');
  const [pool, collection, session] = hero
    ? await Promise.all([
        loadBuilderPool(hero.id),
        room ? null : getUserCollection(event),
        room ? lobbySnapshot(room, user.id) : null,
      ])
    : [[], null, null];
  const heroes = hero ? [] : await loadHeroGrid(getUserOwnedPacks(event));
  const builder = hero
    ? {
        viewerId: user.id,
        hero,
        pool: packPool(pool),
        precon: setup?.precon,
        deckId: deck?.id,
        version: deck?.updatedAt,
        openStrategy:
          params.get('strategy') === '1' && !(session && params.get('teamPlan') === '1'),
        initial: {
          name: deck?.name ?? `${hero.name} deck`,
          aspects: seat?.aspects ?? deck?.aspects ?? [],
          cards,
          sideboard,
          description: deck?.description ?? null,
          strategy: parseStrategy(deck?.strategy),
        },
      }
    : null;
  return {
    builder,
    collection,
    heroes,
    session,
    heroName: hero?.name ?? null,
    seat: seat ? { id: seat.id, managedName: seat.managedName } : null,
    seatId: seat ? seatKey(seat) : null,
  };
};
