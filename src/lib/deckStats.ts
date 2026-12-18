import { COST_BUCKETS } from '@/lib/cardFormatting';
import { isAspect } from '@/lib/deckRules';

import type { Aspect, DeckCard } from '@/lib/db';
import type { DeckJson } from '@/lib/types';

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
    if (card.cost !== null && card.cost >= 0 && card.type !== 'resource') {
      costs[Math.min(card.cost, COST_BUCKETS[COST_BUCKETS.length - 1])] += quantity;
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
