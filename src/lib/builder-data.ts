import { groupPrintings } from '@/lib/cardPool';
import { prisma } from '@/lib/db';
import { createDeckCatalog } from '@/lib/deckInput';

export { heroSlug, WARLOCK_ID } from '@/lib/utils';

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

export type BuilderCard = Awaited<ReturnType<typeof loadBuilderPool>>[number];

export async function loadBrowseCards(): Promise<BrowseCard[]> {
  const cards = await loadBuilderPool();
  return cards.map((c) => ({
    aspect: c.aspect,
    cost: c.cost,
    heroId: c.heroId,
    id: c.id,
    imageUrl: c.imageUrl,
    isUnique: c.isUnique,
    name: c.name,
    packCodes: c.packCodes,
    packs: c.packs,
    quantity: c.quantity,
    text: c.text,
    traits: c.traits,
    type: c.type,
  }));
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

  const cardPool = groupPrintings(rawCards).map(
    ({ dataHash: _hash, syncedAt: _date, ...card }) => card
  );

  return { heroOptions, cardPool };
}

export async function loadBuilderPool(heroId?: string) {
  const cards = await prisma.deckCard.findMany({
    where: heroId ? { OR: [{ heroId }, { heroId: null, setType: null }] } : undefined,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: {
      aspect: true,
      cost: true,
      deckLimit: true,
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
      traits: true,
      type: true,
    },
  });
  return groupPrintings(cards);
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
