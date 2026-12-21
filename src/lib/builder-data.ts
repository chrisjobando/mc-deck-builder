import { browseQuantities, groupPrintings } from '@/lib/cardPool';
import { prisma } from '@/lib/db';
import { createDeckCatalog, parseStrategy } from '@/lib/deckInput';
import { isDeckJson } from '@/lib/deckRules';
import { strategyIds } from '@/lib/deckStrategy';
import { displayHeroName, primaryHeroImage } from '@/lib/heroForms';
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
    packCodes: string[];
    packs: string[];
    quantitiesByPack?: Record<string, number>;
    quantity: number;
    text: string | null;
    traits: string | null;
    type: string;
  };

export type BuilderCard = Awaited<ReturnType<typeof loadBuilderPool>>[number];

export async function loadBrowseCards() {
  const [cards, releases] = await Promise.all([
    loadBuilderPool(),
    prisma.syncedPack.findMany({
      orderBy: [
        { available: { sort: 'asc', nulls: 'last' } },
        { position: 'asc' },
        { code: 'asc' },
      ],
      select: { code: true, name: true },
    }),
  ]);
  const rank = new Map(releases.map(({ name }, index) => [name, index]));
  const packNames = new Map(releases.map(({ code, name }) => [code, name]));
  const browseCards: BrowseCard[] = cards.map((c) => ({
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
    packCodes: c.packCodes,
    packs: c.packs.sort(
      (a, b) => (rank.get(a) ?? releases.length) - (rank.get(b) ?? releases.length)
    ),
    ...browseQuantities(c, packNames),
    resourceEnergy: c.resourceEnergy,
    resourceMental: c.resourceMental,
    resourcePhysical: c.resourcePhysical,
    resourceWild: c.resourceWild,
    setType: c.setType,
    text: c.text,
    traits: c.traits,
    type: c.type,
  }));
  return { cards: browseCards, releases };
}

export async function loadBuilderData() {
  const [heroes, rawCards, heroEncounterRows] = await Promise.all([
    prisma.heroCard.findMany({ orderBy: { name: 'asc' }, include: { identities: true } }),
    prisma.deckCard.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }] }),
    prisma.encounterCard.findMany({
      where: { heroId: { not: null } },
      orderBy: [{ heroId: 'asc' }, { type: 'asc' }],
    }),
  ]);

  const encounterByHero = new Map<string, typeof heroEncounterRows>();
  for (const c of heroEncounterRows) {
    if (!c.heroId) continue;
    if (!encounterByHero.has(c.heroId)) encounterByHero.set(c.heroId, []);
    encounterByHero.get(c.heroId)!.push(c);
  }

  const heroOptions = heroes
    .filter((h) => h.identities.length > 0)
    .map((h) => ({
      id: h.id,
      name: displayHeroName(h),
      health: h.health,
      isMultiAspect: h.isMultiAspect,
      packCode: h.packCode,
      packName: h.packName,
      identities: h.identities.map((i) => ({
        identityType: i.identityType,
        imageUrl: i.imageUrl,
        name: displayHeroName(i),
        attack: i.attack,
        thwart: i.thwart,
        defense: i.defense,
        handSize: i.handSize,
        recover: i.recover,
      })),
      encounterCards: (encounterByHero.get(h.id) ?? []).map((c) => ({
        type: c.type,
        name: c.name,
        text: c.text,
        traits: c.traits,
        attack: c.attack,
        health: c.health,
        scheme: c.scheme,
        baseThreat: c.baseThreat,
        baseThreatFixed: c.baseThreatFixed,
        isHealthPerHero: c.isHealthPerHero,
        schemeAcceleration: c.schemeAcceleration,
      })),
    }));

  const cardPool = groupPrintings(rawCards).map(
    ({ dataHash: _hash, syncedAt: _date, ...card }) => card
  );

  return { heroOptions, cardPool };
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
      aspect: true,
      attack: true,
      attackConsequential: true,
      baseThreat: true,
      baseThreatFixed: true,
      baseThreatStar: true,
      cost: true,
      deckLimit: true,
      health: true,
      heroId: true,
      id: true,
      imageUrl: true,
      isPermanent: true,
      isUnique: true,
      name: true,
      packCode: true,
      packName: true,
      quantity: true,
      resourceEnergy: true,
      resourceMental: true,
      resourcePhysical: true,
      resourceWild: true,
      setPosition: true,
      setType: true,
      text: true,
      thwart: true,
      thwartConsequential: true,
      traits: true,
      type: true,
    },
  });
  return groupPrintings(cards);
}

export async function loadCollectionCards() {
  const cards = await loadCards({ heroId: null, setType: null });
  return cards.map(({ id, name, packCodes }) => ({ id, name, packCodes }));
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

export async function loadDeckCatalog(heroId?: string) {
  const [cards, heroes] = await Promise.all([
    loadBuilderPool(heroId),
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

export async function loadHeroList() {
  const heroes = await prisma.heroCard.findMany({
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    where: { identities: { some: {} } },
    select: {
      id: true,
      isMultiAspect: true,
      name: true,
      packCode: true,
      packName: true,
      identities: {
        select: { identityType: true, imageUrl: true, name: true },
      },
    },
  });
  return heroes.map(({ identities, ...hero }) => {
    const name = displayHeroName(hero);
    return {
      ...hero,
      name,
      aliases: [...new Set(identities.map((form) => form.name).filter((alias) => alias !== name))],
      imageUrl: primaryHeroImage(identities),
      slug: heroSlug(name, hero.id),
    };
  });
}
