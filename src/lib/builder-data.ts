import { browseQuantities, groupPrintings } from '@/lib/cardPool';
import { prisma } from '@/lib/db';
import { createDeckCatalog, parseStrategy } from '@/lib/deckInput';
import { isDeckJson } from '@/lib/deckRules';
import { strategyIds } from '@/lib/deckStrategy';
import { displayHeroName, primaryHeroImage } from '@/lib/heroForms';
import { ALWAYS_OWNED_CODES } from '@/lib/packs';
import { heroSlug, timeAgo } from '@/lib/utils';

import type { Prisma } from '@prisma/client';

import type { PrintedStats } from '@/lib/cardFormatting';
import type { DeckCard } from '@/lib/db';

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

const HERO_LIST = {
  orderBy: [{ name: 'asc' }, { id: 'asc' }],
  where: { identities: { some: {} } },
  select: {
    id: true,
    name: true,
    packCode: true,
    identities: { select: { identityType: true, imageUrl: true, name: true } },
  },
} satisfies Prisma.HeroCardFindManyArgs;

const PRINTING = {
  heroId: true,
  id: true,
  imageUrl: true,
  name: true,
  packCode: true,
  packName: true,
  quantity: true,
  resourceEnergy: true,
  resourceMental: true,
  resourcePhysical: true,
  resourceWild: true,
  setType: true,
  text: true,
} as const;

const TILE = {
  aspect: true,
  attack: true,
  attackConsequential: true,
  baseThreat: true,
  baseThreatFixed: true,
  baseThreatStar: true,
  cost: true,
  health: true,
  isUnique: true,
  setPosition: true,
  thwart: true,
  thwartConsequential: true,
  traits: true,
  type: true,
} as const;

function heroSummary(hero: Prisma.HeroCardGetPayload<typeof HERO_LIST>) {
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
  const [rows, releases, heroFacets] = await Promise.all([
    prisma.deckCard.findMany({
      where: { heroId: heroes ? { not: null } : null },
      orderBy: [{ name: 'asc' }, { setPosition: 'asc' }, { id: 'asc' }],
      select: { ...PRINTING, ...TILE },
    }),
    // Hero rows never merge across products, so each has only one pack to display.
    heroes
      ? []
      : prisma.syncedPack.findMany({
          orderBy: [
            { available: { sort: 'asc', nulls: 'last' } },
            { position: 'asc' },
            { code: 'asc' },
          ],
          select: { code: true, name: true },
        }),
    heroes
      ? []
      : prisma.deckCard.groupBy({ by: ['packName', 'type'], where: { heroId: { not: null } } }),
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
  return {
    cards,
    heroPacks: [...new Set(heroFacets.flatMap(({ packName }) => (packName ? [packName] : [])))],
    heroTypes: [...new Set(heroFacets.map(({ type }) => type))],
    releases,
  };
}

export async function loadBuilderHero(id: string) {
  const record = await prisma.heroCard.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      health: true,
      isMultiAspect: true,
      packName: true,
      identities: { orderBy: { identityType: 'asc' }, omit: { dataHash: true, heroId: true } },
      precon: { select: { aspects: true, cards: true } },
    },
  });
  if (!record?.identities.length) return null;
  const { precon, ...hero } = record;
  return {
    hero: { ...hero, name: displayHeroName(hero) },
    precon:
      precon && isDeckJson(precon.cards)
        ? { aspects: precon.aspects, cards: precon.cards }
        : undefined,
  };
}

export async function loadBuilderPool(heroId?: string) {
  return loadCards(heroId ? { OR: [{ heroId }, { heroId: null, setType: null }] } : undefined);
}

async function loadCards(where?: Prisma.DeckCardWhereInput, db: Prisma.TransactionClient = prisma) {
  const cards = await db.deckCard.findMany({
    where,
    orderBy: [{ name: 'asc' }, { setPosition: 'asc' }, { id: 'asc' }],
    select: {
      ...PRINTING,
      ...TILE,
      deckLimit: true,
      isPermanent: true,
    },
  });
  return groupPrintings(cards);
}

export async function loadCollectionCards() {
  const rows = await prisma.deckCard.findMany({
    where: { heroId: null, setType: null },
    orderBy: [{ name: 'asc' }, { setPosition: 'asc' }, { id: 'asc' }],
    select: PRINTING,
  });
  return groupPrintings(rows).map(({ id, name, packCodes }) => ({ id, name, packCodes }));
}

export async function loadCollectionHeroes() {
  return (await prisma.heroCard.findMany(HERO_LIST)).map(heroSummary);
}

export async function loadDeckCards(
  heroIds: string[],
  ids: string[],
  db: Prisma.TransactionClient = prisma
) {
  // A saved ID represents all equivalent printings. Fetch candidates by name, then
  // let groupPrintings distinguish different rules text and printed resources.
  const chosen = ids.length
    ? await db.deckCard.findMany({ where: { id: { in: ids } }, select: { name: true } })
    : [];
  const pool = await loadCards(
    {
      OR: [{ heroId: { in: heroIds } }, { name: { in: chosen.map(({ name }) => name) } }],
    },
    db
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
    prisma.heroCard.findMany({
      where: heroId ? { id: heroId } : undefined,
      select: { id: true, name: true, isMultiAspect: true },
    }),
  ]);
  return createDeckCatalog(cards, heroes);
}

export async function loadDeckLibrary(userId: string) {
  const [decks, heroes] = await Promise.all([
    prisma.deck.findMany({
      where: { userId },
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
      select: {
        aspects: true,
        cards: true,
        heroCardId: true,
        id: true,
        isPublic: true,
        name: true,
        sideboard: true,
        updatedAt: true,
      },
    }),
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
  const deck = await prisma.deck.findFirst({
    where: {
      id,
      ...(viewerId ? { OR: [{ userId: viewerId }, { isPublic: true }] } : { isPublic: true }),
    },
    select: {
      aspects: true,
      cards: true,
      description: true,
      heroCard: {
        select: {
          health: true,
          id: true,
          identities: { orderBy: { identityType: 'asc' }, omit: { dataHash: true, heroId: true } },
          isMultiAspect: true,
          name: true,
          packCode: true,
          packName: true,
        },
      },
      id: true,
      isPublic: true,
      name: true,
      sideboard: true,
      strategy: true,
      updatedAt: true,
      user: { select: { name: true } },
      userId: true,
    },
  });
  if (!deck) return null;
  const { cards, heroCard, sideboard, user, userId, updatedAt, ...metadata } = deck;
  const owner = viewerId === userId;
  const summary = {
    ...metadata,
    author: user.name?.trim() || 'Anonymous',
    owner,
    strategy: parseStrategy(metadata.strategy),
    updated: timeAgo(updatedAt),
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
      hero: { ...heroCard, name: displayHeroName(heroCard) },
      pool,
      sideboard,
    },
  };
}

export async function loadEncounterSets() {
  const rows = await prisma.encounterCard.findMany({
    where: { heroId: null },
    select: { setCode: true, setName: true, setType: true, packName: true },
    orderBy: { setName: 'asc' },
  });
  const seen = new Set<string>();
  const sets: { packName: string | null; setCode: string; setName: string; setType: string }[] = [];
  for (const r of rows) {
    if (!r.setName || seen.has(r.setCode)) continue;
    seen.add(r.setCode);
    sets.push({ setCode: r.setCode, setName: r.setName, setType: r.setType, packName: r.packName });
  }
  return sets;
}

export async function loadHeroCards(heroId: string) {
  return prisma.deckCard.findMany({
    where: { heroId },
    orderBy: [{ setPosition: 'asc' }, { name: 'asc' }],
    select: { ...PRINTING, ...TILE, isPermanent: true, packCode: false, packName: false },
  });
}

export async function loadHeroGrid(collection: string[] | Promise<string[]>) {
  const [heroes, starters, packs] = await Promise.all([
    loadHeroList(),
    prisma.precon.findMany({ select: { heroId: true } }),
    collection,
  ]);
  const starterIds = new Set(starters.map(({ heroId }) => heroId));
  const owned = new Set([...ALWAYS_OWNED_CODES, ...packs]);
  return heroes.map(({ packCode, ...hero }) => ({
    ...hero,
    ...(packs.length > 0 && { owned: !!packCode && owned.has(packCode) }),
    starter: starterIds.has(hero.id),
  }));
}

export async function loadHeroList() {
  const heroes = await prisma.heroCard.findMany({
    ...HERO_LIST,
    select: { ...HERO_LIST.select, isMultiAspect: true, packName: true },
  });
  return heroes.map((hero) => {
    const summary = heroSummary(hero);
    return {
      ...summary,
      id: hero.id,
      isMultiAspect: hero.isMultiAspect,
      packName: hero.packName,
      slug: heroSlug(summary.name, hero.id),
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
