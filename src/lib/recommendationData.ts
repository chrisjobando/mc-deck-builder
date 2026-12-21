import { prisma } from '@/lib/db';
import { isGameCards } from '@/lib/games';
import { EXPERT_SETS, STANDARD_SETS } from '@/lib/scenario';

import type { RecommendationData } from '@/lib/recommendationContext';

type Catalog = Pick<RecommendationData, 'sets' | 'villains'>;

let catalogRead: Promise<Catalog> | undefined;

async function encounterCatalog(): Promise<Catalog> {
  const rows = await prisma.encounterCard.findMany({
    where: {
      heroId: null,
      OR: [
        { setType: { in: ['villain', 'modular'] } },
        { setCode: { in: [...STANDARD_SETS.keys(), ...EXPERT_SETS.keys()] } },
      ],
    },
    select: {
      attack: true,
      boost: true,
      health: true,
      isHealthPerHero: true,
      quantity: true,
      scheme: true,
      schemeAcceleration: true,
      setCode: true,
      setName: true,
      setType: true,
      text: true,
      type: true,
    },
  });
  const sets = new Map<string, Catalog['sets'][string]>();
  const villains: Catalog['villains'] = [];
  for (const [code, cards] of Map.groupBy(rows, (card) => card.setCode)) {
    const name =
      cards.find((card) => card.setName)?.setName ??
      STANDARD_SETS.get(code) ??
      EXPERT_SETS.get(code) ??
      code;
    if (cards.some((card) => card.setType === 'villain')) villains.push({ code, name });

    let attack = 0;
    let health = 0;
    let scheme = 0;
    let stalwart = false;
    let attacks = 0;
    let schemes = 0;
    let minions = 0;
    for (const card of cards) {
      const text = (card.text ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '');
      // Stages are alternatives, not extra copies of the villain in play.
      if (card.type === 'villain') {
        attack = Math.max(attack, card.attack ?? 0);
        scheme = Math.max(scheme, card.scheme ?? 0);
        if (card.isHealthPerHero) health = Math.max(health, card.health ?? 0);
        // A keyword sentence on the villain itself, not a conditional grant or a minion.
        stalwart ||= /(?:^|[.\n])\s*stalwart\s*(?:[.]|$)/im.test(text);
      }
      if (card.type === 'main_scheme') scheme = Math.max(scheme, card.schemeAcceleration ?? 0);
      if (
        card.type === 'minion' ||
        /\bengaged with .{1,25} as a (?:\[\[[^\]]+\]\] )?minion\b/i.test(text)
      )
        minions += card.quantity;
      if (card.type === 'side_scheme') schemes += card.quantity;
      if (/(?:^|[.:])\s*the villain attacks\b/im.test(text)) attacks += card.quantity;
      if (/(?:^|[.:])\s*the villain schemes\b/im.test(text)) schemes += card.quantity;
      attacks += (Math.max(0, (card.boost ?? 0) - 1) * card.quantity) / 8;
    }
    sets.set(code, {
      name,
      damage: health / 5 + minions / 2 + Number(stalwart),
      defense: attack + attacks,
      minions,
      stalwart,
      thwart: scheme + schemes,
    });
  }
  return {
    sets: Object.fromEntries(sets),
    villains: villains.sort((a, b) => a.name.localeCompare(b.name, 'en')),
  };
}

export async function loadRecommendationData(
  userId: string,
  view: 'all' | 'preferences' | 'team' = 'all'
): Promise<RecommendationData> {
  if (view === 'preferences')
    return { sets: {}, villains: [], preferences: await playerPreferences(userId) };
  // Share only concurrent catalog reads. A later open may follow a catalog sync.
  catalogRead ??= encounterCatalog().finally(() => {
    catalogRead = undefined;
  });
  const [catalog, preferences] = await Promise.all([
    catalogRead,
    view === 'team' ? {} : playerPreferences(userId),
  ]);
  return { ...catalog, preferences };
}

async function playerPreferences(userId: string) {
  if (!userId) return {};
  const snapshots = await prisma.gamePlayer.findMany({
    where: { userId, deckId: { not: null } },
    orderBy: [{ game: { playedOn: 'desc' } }, { game: { createdAt: 'desc' } }],
    take: 50,
    select: { cards: true },
  });
  const appearances = new Map<string, number>();
  let games = 0;
  for (const { cards } of snapshots) {
    if (!isGameCards(cards)) continue;
    const choices = new Set(cards.filter((card) => !card.signature).map((card) => card.cardId));
    if (!choices.size) continue;
    games++;
    for (const id of choices) appearances.set(id, (appearances.get(id) ?? 0) + 1);
  }
  // Shrink inclusion rates toward zero with six prior games. Never send one-off picks.
  return Object.fromEntries(
    [...appearances]
      .filter(([, count]) => count >= 2)
      .map(([id, count]) => [id, count / (games + 6)])
  );
}
