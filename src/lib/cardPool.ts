import { cappedCost, COST_BUCKETS, displayAspect } from '@/lib/cardFormatting';
import { ALWAYS_OWNED_CODES } from '@/lib/packs';

import type { DeckCard } from '@/lib/db';

export const POOL_COSTS = [...COST_BUCKETS, 5] as const;

export type PoolFilters = {
  costs: number[];
  origin: string;
  query: string;
  types: string[];
};

type Printing = Pick<
  DeckCard,
  | 'heroId'
  | 'id'
  | 'imageUrl'
  | 'name'
  | 'packCode'
  | 'packName'
  | 'quantity'
  | 'resourceEnergy'
  | 'resourceMental'
  | 'resourcePhysical'
  | 'resourceWild'
  | 'setType'
  | 'text'
>;

export function countOwned(
  card: { packQuantities: Record<string, number> },
  ownedPacks: ReadonlySet<string>
): number {
  return Object.entries(card.packQuantities).reduce(
    (sum, [code, quantity]) =>
      sum + (ALWAYS_OWNED_CODES.has(code) || ownedPacks.has(code) ? quantity : 0),
    0
  );
}

export function groupPrintings<T extends Printing>(cards: T[]) {
  const groups = new Map<string, T[]>();
  for (const card of cards) {
    const key =
      card.heroId || card.setType
        ? card.id
        : JSON.stringify([
            card.name,
            card.text ?? '',
            card.resourceEnergy ?? 0,
            card.resourceMental ?? 0,
            card.resourcePhysical ?? 0,
            card.resourceWild ?? 0,
          ]);
    const group = groups.get(key);
    if (group) group.push(card);
    else groups.set(key, [card]);
  }

  return Array.from(groups.values(), (group) => {
    const representative = group.find((card) => card.imageUrl) ?? group[0];
    const packs = new Set<string>();
    const packQuantities: Record<string, number> = {};
    for (const { packCode, packName, quantity } of group) {
      if (packName) packs.add(packName);
      if (packCode) packQuantities[packCode] = (packQuantities[packCode] ?? 0) + quantity;
    }
    return {
      ...representative,
      allIds: group.map((card) => card.id),
      packCodes: Object.keys(packQuantities).sort(),
      packQuantities,
      packs: [...packs].sort(),
    };
  });
}

export function matchesPoolFilters(
  card: Pick<DeckCard, 'aspect' | 'cost' | 'name' | 'text' | 'traits' | 'type'>,
  { costs, origin, query, types }: PoolFilters
) {
  if (origin && displayAspect(card) !== origin) return false;
  if (types.length && !types.includes(card.type)) return false;
  if (costs.length) {
    const bucket = cappedCost(card, POOL_COSTS[POOL_COSTS.length - 1]);
    if (bucket === null || !costs.includes(bucket)) return false;
  }
  const text = query.trim().toLowerCase();
  return (
    !text || `${card.name} ${card.traits ?? ''} ${card.text ?? ''}`.toLowerCase().includes(text)
  );
}
