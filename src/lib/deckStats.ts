import { compareCardNames, COST_BUCKETS, costBucket, formatType } from '@/lib/cardFormatting';
import { isAspect } from '@/lib/deckRules';

import type { Aspect, DeckCard } from '@/lib/db';
import type { DeckCardEntry, DeckJson } from '@/lib/types';

type StatCard = Pick<
  DeckCard,
  | 'aspect'
  | 'cost'
  | 'resourceEnergy'
  | 'resourceMental'
  | 'resourcePhysical'
  | 'resourceWild'
  | 'type'
>;

export function deckHighlights<
  T extends Pick<DeckCard, 'cost' | 'imageUrl' | 'isUnique' | 'name' | 'type'>,
>(entries: DeckJson, lookup: ReadonlyMap<string, T>) {
  const cards = new Set<T>();
  for (const { cardId } of entries) {
    const card = lookup.get(cardId);
    if (card?.imageUrl) cards.add(card);
  }
  const priority = (card: T) => Number(card.isUnique && card.type === 'ally');
  return [...cards]
    .sort(
      (a, b) =>
        priority(b) - priority(a) ||
        (b.cost ?? -1) - (a.cost ?? -1) ||
        compareCardNames(a.name, b.name)
    )
    .slice(0, 6);
}

export function deckStats(
  deck: DeckJson,
  lookup: ReadonlyMap<string, StatCard>,
  kit: (StatCard & { quantity: number })[]
) {
  const aspects: Partial<Record<Aspect, number>> = {};
  const costs: Record<number, number> = Object.fromEntries(COST_BUCKETS.map((cost) => [cost, 0]));
  const resources = { energy: 0, mental: 0, physical: 0, wild: 0 };
  const types: Record<string, number> = {};
  let totalCost = 0;
  let pricedCards = 0;

  function count(card: StatCard, quantity: number) {
    types[card.type] = (types[card.type] ?? 0) + quantity;
    resources.energy += (card.resourceEnergy ?? 0) * quantity;
    resources.mental += (card.resourceMental ?? 0) * quantity;
    resources.physical += (card.resourcePhysical ?? 0) * quantity;
    resources.wild += (card.resourceWild ?? 0) * quantity;
    const bucket = costBucket(card);
    if (bucket !== null && card.cost !== null) {
      costs[bucket] += quantity;
      totalCost += card.cost * quantity;
      pricedCards += quantity;
    }
  }

  for (const card of kit) count(card, card.quantity);
  for (const { cardId, quantity } of deck) {
    const card = lookup.get(cardId);
    if (!card) throw new Error(`Unknown card: ${cardId}`);
    count(card, quantity);
    const aspect = isAspect(card.aspect) ? card.aspect : 'Basic';
    aspects[aspect] = (aspects[aspect] ?? 0) + quantity;
  }
  return {
    aspects,
    averageCost: pricedCards ? totalCost / pricedCards : null,
    costs,
    resources,
    types,
  };
}

export function groupDeckEntries(
  entries: DeckJson,
  lookup: ReadonlyMap<string, Pick<DeckCard, 'name' | 'type'>>
) {
  const groups = new Map<string, { count: number; entries: DeckCardEntry[]; type: string }>();
  for (const entry of entries) {
    const type = lookup.get(entry.cardId)?.type ?? 'unknown';
    const group = groups.get(type) ?? { count: 0, entries: [], type };
    group.count += entry.quantity;
    group.entries.push(entry);
    groups.set(type, group);
  }
  for (const group of groups.values()) {
    group.entries.sort((a, b) =>
      compareCardNames(
        lookup.get(a.cardId)?.name ?? a.cardId,
        lookup.get(b.cardId)?.name ?? b.cardId
      )
    );
  }
  return [...groups.values()].sort((a, b) => a.type.localeCompare(b.type, 'en'));
}

export function typeHeading(type: string, count: number) {
  if (type === 'unknown') return 'Unknown cards';
  if (count === 1) return formatType(type);
  return type === 'ally' ? 'Allies' : `${formatType(type)}s`;
}
