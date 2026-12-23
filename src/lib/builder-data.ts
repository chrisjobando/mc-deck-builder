import { browseQuantities, groupPrintings } from '@/lib/cardPool';
import { rpc } from '@/lib/db';
import { createDeckCatalog, parseStrategy } from '@/lib/deckInput';
import { isDeckJson } from '@/lib/deckRules';
import { strategyIds } from '@/lib/deckStrategy';
import { displayHeroName, primaryHeroImage } from '@/lib/heroForms';
import { ALWAYS_OWNED_CODES } from '@/lib/packs';
import { heroSlug, timeAgo } from '@/lib/utils';

import type { PrintedStats } from '@/lib/cardFormatting';
import type { Aspect, Deck, DeckCard, HeroCard, HeroIdentity } from '@/lib/db';

export { heroSlug, WARLOCK_ID } from '@/lib/utils';

/** Trimmed card shape for the /browse grid — only fields the browser renders/filters. */
export type BrowseCard = PrintedStats &
  Pick<
    DeckCard,
    'resourceEnergy' | 'resourceMental' | 'resourcePhysical' | 'resourceWild' | 'setType'
  > & {
    aspect: string | null;
    cost: number | null;
    heroId: string | null;
    id: string;
    imageUrl: string | null;
    isUnique: boolean;
    name: string;
    packs: string[];
    quantitiesByPack?: Record<string, number>;
    quantity: number;
    setPosition?: number;
    sortId?: string;
    text: string | null;
    traits: string | null;
    type: string;
  };

export type BuilderCard = Awaited<ReturnType<typeof loadBuilderPool>>[number];

type DeckView = Omit<Deck, 'userId' | 'heroCardId'> & {
  author: string | null;
  heroCard: HeroCard & { identities: HeroIdentityRow[] };
  owner: boolean;
};

type Facets = {
  heroPacks: string[];
  heroTypes: string[];
  releases: { code: string; name: string }[];
};

type HeroIdentityRow =
  | HeroIdentity
  | (Omit<HeroIdentity, 'handSize' | 'identityType' | 'imageUrl'> & {
      handsize: HeroIdentity['handSize'];
      identitytype: string;
      imageurl: HeroIdentity['imageUrl'];
    });

type HeroListRow = Omit<HeroCard, 'health'> & {
  identities: Pick<HeroIdentity, 'identityType' | 'imageUrl' | 'name'>[];
  starter: boolean;
};

function heroSummary(hero: HeroListRow) {
  const name = displayHeroName(hero);
  return {
    aliases: [
      ...new Set(hero.identities.map((form) => form.name).filter((alias) => alias !== name)),
    ],
    imageUrl: primaryHeroImage(hero.identities),
    name,
    packCode: hero.packCode,
  };
}

export async function loadBrowseCards(heroes = false) {
  const [rows, { releases, heroPacks, heroTypes }] = await Promise.all([
    rpc<DeckCard[]>('mc_cards', { p_scope: heroes ? 'heroes' : 'general' }),
    heroes ? { releases: [], heroPacks: [], heroTypes: [] } : rpc<Facets>('mc_browse_facets'),
  ]);
  const rank = new Map(releases.map(({ name }, index) => [name, index]));
  const packNames = new Map(releases.map(({ code, name }) => [code, name]));
  const cards: BrowseCard[] = groupPrintings(rows).map((c) => ({
    aspect: c.aspect,
    ...(c.type === 'ally' && {
      attack: c.attack,
      attackConsequential: c.attackConsequential,
      health: c.health,
      thwart: c.thwart,
      thwartConsequential: c.thwartConsequential,
    }),
    ...(c.type === 'player_side_scheme' && {
      baseThreat: c.baseThreat,
      baseThreatFixed: c.baseThreatFixed,
      baseThreatStar: c.baseThreatStar,
    }),
    cost: c.cost,
    heroId: c.heroId,
    id: c.id,
    imageUrl: c.imageUrl,
    isUnique: c.isUnique,
    name: c.name,
    packs: c.packs.sort(
      (a, b) => (rank.get(a) ?? releases.length) - (rank.get(b) ?? releases.length)
    ),
    ...browseQuantities(c, packNames),
    resourceEnergy: c.resourceEnergy,
    resourceMental: c.resourceMental,
    resourcePhysical: c.resourcePhysical,
    resourceWild: c.resourceWild,
    ...(c.setPosition !== null && { setPosition: c.setPosition }),
    setType: c.setType,
    ...(c.allIds[0] !== c.id && { sortId: c.allIds[0] }),
    text: c.text,
    traits: c.traits,
    type: c.type,
  }));
  return { cards, heroPacks, heroTypes, releases };
}

export async function loadBuilderHero(id: string) {
  const record = await rpc<
    | (HeroCard & {
        identities: HeroIdentityRow[];
        precon: { aspects: Aspect[]; cards: unknown } | null;
      })
    | null
  >('mc_hero', { p_id: id });
  if (!record?.identities.length) return null;
  const { precon, ...hero } = record;
  return {
    hero: {
      ...hero,
      identities: normalizeIdentities(hero.identities),
      name: displayHeroName(hero),
    },
    precon:
      precon && isDeckJson(precon.cards)
        ? { aspects: precon.aspects, cards: precon.cards }
        : undefined,
  };
}

export async function loadBuilderPool(heroId?: string) {
  const cards = await rpc<DeckCard[]>(
    'mc_cards',
    heroId ? { p_scope: 'pool', p_heroes: [heroId] } : { p_scope: 'all' }
  );
  return groupPrintings(cards);
}

export async function loadCollectionCards() {
  const rows = await rpc<DeckCard[]>('mc_cards', { p_scope: 'pool' });
  return groupPrintings(rows).map(({ id, name, packCodes }) => ({ id, name, packCodes }));
}

export async function loadCollectionHeroes() {
  return (await rpc<HeroListRow[]>('mc_heroes')).map(heroSummary);
}

export async function loadDeckCards(heroIds: string[], ids: string[]) {
  // A saved ID represents all equivalent printings. Fetch candidates by name, then
  // let groupPrintings distinguish different rules text and printed resources.
  const pool = groupPrintings(
    await rpc<DeckCard[]>('mc_cards', {
      p_scope: 'deck',
      p_heroes: heroIds,
      p_ids: ids,
    })
  );
  const requested = new Set(ids);
  return pool.filter(
    (card) =>
      (card.heroId && heroIds.includes(card.heroId)) || card.allIds.some((id) => requested.has(id))
  );
}

export async function loadDeckCatalog(heroId?: string, save?: Record<string, unknown>) {
  const [cards, heroes] = await Promise.all([
    heroId && save ? loadSaveCards(heroId, save) : loadBuilderPool(heroId),
    rpc<HeroListRow[]>('mc_heroes', { p_id: heroId ?? null }),
  ]);
  return createDeckCatalog(cards, heroes);
}

export async function loadDeckLibrary(userId: string) {
  const [decks, heroes] = await Promise.all([
    rpc<Omit<Deck, 'userId' | 'description' | 'strategy'>[]>('mc_decks', { p_owner: userId }),
    loadHeroList(),
  ]);
  const ids = new Set<string>();
  const heroIds = new Set<string>();
  for (const deck of decks) {
    heroIds.add(deck.heroCardId);
    for (const pile of [deck.cards, deck.sideboard]) {
      if (!isDeckJson(pile)) continue;
      for (const { cardId } of pile) ids.add(cardId);
    }
  }
  const cards = decks.length ? await loadDeckCards([...heroIds], [...ids]) : [];
  return { cards, decks, heroes };
}

export async function loadDeckView(id: string, viewerId?: string) {
  const deck = await rpc<DeckView | null>('mc_deck_view', { p_id: id, p_viewer: viewerId ?? null });
  if (!deck) return null;
  const { cards, heroCard, sideboard, updatedAt, ...metadata } = deck;
  const summary = {
    ...metadata,
    author: deck.author?.trim() || 'Anonymous',
    strategy: parseStrategy(metadata.strategy),
    updated: timeAgo(new Date(updatedAt)),
  };
  if (!heroCard.identities.length || !isDeckJson(cards) || !isDeckJson(sideboard)) {
    return { ...summary, contents: null };
  }
  const ids = [...cards, ...sideboard].map(({ cardId }) => cardId);
  const pool = await loadDeckCards(
    [heroCard.id],
    [...new Set([...ids, ...strategyIds(deck.description, summary.strategy)])]
  );
  return {
    ...summary,
    contents: {
      cards,
      hero: {
        ...heroCard,
        identities: normalizeIdentities(heroCard.identities),
        name: displayHeroName(heroCard),
      },
      pool,
      sideboard,
    },
  };
}

export function loadEncounterSets() {
  return rpc<{ packName: string | null; setCode: string; setName: string; setType: string }[]>(
    'mc_sets'
  );
}

export async function loadHeroCards(heroId: string) {
  const cards = await rpc<DeckCard[]>('mc_cards', { p_scope: 'kit', p_heroes: [heroId] });
  return cards.sort((a, b) => (a.setPosition ?? Infinity) - (b.setPosition ?? Infinity));
}

export async function loadHeroGrid(collection: string[] | Promise<string[]>) {
  const [heroes, packs] = await Promise.all([loadHeroList(), collection]);
  const owned = new Set([...ALWAYS_OWNED_CODES, ...packs]);
  return heroes.map(({ packCode, ...hero }) => ({
    ...hero,
    ...(packs.length > 0 && { owned: !!packCode && owned.has(packCode) }),
  }));
}

export async function loadHeroList() {
  const heroes = await rpc<HeroListRow[]>('mc_heroes');
  return heroes.map((hero) => {
    const summary = heroSummary(hero);
    return {
      ...summary,
      id: hero.id,
      isMultiAspect: hero.isMultiAspect,
      packName: hero.packName,
      slug: heroSlug(summary.name, hero.id),
      starter: hero.starter,
    };
  });
}

async function loadSaveCards(
  heroId: string,
  { cards = [], sideboard = [] }: Record<string, unknown>
) {
  // prepareDeck still owns malformed-pile errors and their precedence.
  const ids = new Set<string>();
  for (const pile of [cards, sideboard]) {
    if (isDeckJson(pile)) for (const { cardId } of pile) ids.add(cardId);
  }
  // Keep the bounded catalog query for oversized or non-database input.
  if (ids.size > 1000 || [...ids].some((id) => id.includes('\0'))) return loadBuilderPool(heroId);
  const pool = await loadDeckCards([heroId], [...ids]);
  return pool.filter(
    (card) => card.heroId === heroId || (card.heroId === null && card.setType === null)
  );
}

function normalizeIdentities(identities: HeroIdentityRow[]): HeroIdentity[] {
  return identities.map((identity) => {
    if ('identityType' in identity) return identity;
    // Existing catalog RPC deployments can return folded SQL aliases.
    const { handsize, identitytype, imageurl, ...fields } = identity;
    if (
      typeof identitytype !== 'string' ||
      (handsize !== null && typeof handsize !== 'number') ||
      (imageurl !== null && typeof imageurl !== 'string')
    )
      throw new Error('The hero catalog returned an invalid identity.');
    return { ...fields, handSize: handsize, identityType: identitytype, imageUrl: imageurl };
  });
}
