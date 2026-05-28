import { prisma } from './db';
export { heroSlug, WARLOCK_ID } from './utils';

/** Trimmed card shape for the /browse grid — only fields the browser renders/filters. */
export type BrowseCard = {
  aspect: string | null;
  cost: number | null;
  heroId: string | null;
  id: string;
  imageUrl: string | null;
  isUnique: boolean;
  name: string;
  packCodes: string[];
  packs: string[];
  quantity: number;
  text: string | null;
  traits: string | null;
  type: string;
};

/**
 * Lean loader for /browse: queries only deck cards and dedupes non-hero cards
 * by name + text + resources (so reprints collapse, but same-name/different-
 * resource cards stay distinct). Hero-specific cards are kept separate. Returns
 * a trimmed shape — no combat stats, no hero/encounter queries — to keep the
 * client payload small.
 */
export async function loadBrowseCards(): Promise<BrowseCard[]> {
  const rawCards = await prisma.deckCard.findMany({ orderBy: { name: 'asc' } });

  const lean = (c: (typeof rawCards)[number]): BrowseCard => ({
    aspect: c.aspect,
    cost: c.cost,
    heroId: c.heroId,
    id: c.id,
    imageUrl: c.imageUrl,
    isUnique: c.isUnique,
    name: c.name,
    packCodes: c.packCode ? [c.packCode] : [],
    packs: c.packName ? [c.packName] : [],
    quantity: c.quantity,
    text: c.text,
    traits: c.traits,
    type: c.type,
  });

  const byKey = new Map<string, BrowseCard>();
  const result: BrowseCard[] = [];

  for (const card of rawCards) {
    if (card.heroId) {
      result.push(lean(card));
      continue;
    }
    const key = `${card.name}|||${card.text ?? ''}|||${card.resourceEnergy ?? 0}|${card.resourceMental ?? 0}|${card.resourcePhysical ?? 0}|${card.resourceWild ?? 0}`;
    const existing = byKey.get(key);
    if (!existing) {
      const b = lean(card);
      byKey.set(key, b);
      result.push(b);
    } else {
      if (!existing.imageUrl && card.imageUrl) existing.imageUrl = card.imageUrl;
      if (card.packName && !existing.packs.includes(card.packName))
        existing.packs.push(card.packName);
      if (card.packCode && !existing.packCodes.includes(card.packCode)) {
        existing.packCodes.push(card.packCode);
      }
    }
  }

  for (const c of result) {
    c.packs.sort();
    c.packCodes.sort();
  }
  return result;
}

export async function loadBuilderData() {
  const [heroes, rawCards, heroEncounterRows] = await Promise.all([
    prisma.heroCard.findMany({ orderBy: { name: 'asc' }, include: { identities: true } }),
    prisma.deckCard.findMany({ orderBy: { name: 'asc' } }),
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

  // Deduplicate non-hero cards by name + text + resources (reprints collapse to one entry).
  // Hero-specific cards (heroId !== null) are never merged — each set entry is kept distinct
  // so that set_position ordering is preserved.
  const heroSetCards: typeof rawCards = [];
  const cardsByKey = new Map<string, (typeof rawCards)[0]>();
  const cardPacksMap = new Map<string, Set<string>>();
  const cardPackCodesMap = new Map<string, Set<string>>();
  const cardAllIdsMap = new Map<string, Set<string>>(); // Track ALL card IDs for each deduped entry
  for (const card of rawCards) {
    if (card.heroId) {
      heroSetCards.push(card);
      continue;
    }
    const key = `${card.name}|||${card.text ?? ''}|||${card.resourceEnergy ?? 0}|${card.resourceMental ?? 0}|${card.resourcePhysical ?? 0}|${card.resourceWild ?? 0}`;
    const existing = cardsByKey.get(key);
    if (!existing || (!existing.imageUrl && card.imageUrl)) {
      cardsByKey.set(key, card);
    }
    if (card.packName) {
      const s = cardPacksMap.get(key) ?? new Set<string>();
      s.add(card.packName);
      cardPacksMap.set(key, s);
    }
    if (card.packCode) {
      const s = cardPackCodesMap.get(key) ?? new Set<string>();
      s.add(card.packCode);
      cardPackCodesMap.set(key, s);
    }
    const ids = cardAllIdsMap.get(key) ?? new Set<string>();
    ids.add(card.id);
    cardAllIdsMap.set(key, ids);
  }

  const heroOptions = heroes
    .filter((h) => h.identities.length > 0)
    .map((h) => ({
      id: h.id,
      name: h.name,
      health: h.health,
      isMultiAspect: h.isMultiAspect,
      packCode: h.packCode,
      packName: h.packName,
      identities: h.identities.map((i) => ({
        identityType: i.identityType,
        imageUrl: i.imageUrl,
        name: i.name,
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

  function shapeCard(c: (typeof rawCards)[0], key?: string) {
    return {
      id: c.id,
      name: c.name,
      type: c.type,
      aspect: c.aspect,
      cost: c.cost,
      attack: c.attack,
      attackConsequential: c.attackConsequential,
      thwart: c.thwart,
      thwartConsequential: c.thwartConsequential,
      health: c.health,
      traits: c.traits,
      text: c.text,
      imageUrl: c.imageUrl,
      isPermanent: c.isPermanent,
      isUnique: c.isUnique,
      deckLimit: c.deckLimit,
      packCode: c.packCode,
      packName: c.packName,
      heroId: c.heroId,
      resourceEnergy: c.resourceEnergy,
      resourceMental: c.resourceMental,
      resourcePhysical: c.resourcePhysical,
      resourceWild: c.resourceWild,
      quantity: c.quantity,
      setPosition: c.setPosition,
      packs: key
        ? [...(cardPacksMap.get(key) ?? (c.packName ? [c.packName] : []))].sort()
        : c.packName
          ? [c.packName]
          : [],
      packCodes: key
        ? [...(cardPackCodesMap.get(key) ?? (c.packCode ? [c.packCode] : []))].sort()
        : c.packCode
          ? [c.packCode]
          : [],
      allIds: key ? [...(cardAllIdsMap.get(key) ?? new Set([c.id]))] : [c.id],
    };
  }

  const cardPool = [
    ...Array.from(cardsByKey.entries()).map(([key, c]) => shapeCard(c, key)),
    ...heroSetCards.map((c) => shapeCard(c)),
  ];

  return { heroOptions, cardPool };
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
