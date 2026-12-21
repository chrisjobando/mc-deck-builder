import { compareCardNames, costBucket, displayAspect } from '@/lib/cardFormatting';
import { filterBrowsePacks } from '@/lib/cardPool';
import { groupHeroCopies } from '@/lib/heroSets';

import type { BrowseCard } from '@/lib/builder-data';

export type BrowseFilters = {
  aspects: Set<string>;
  costs: Set<number>;
  includeHeroes: boolean;
  ownedOnly: boolean;
  packs: Set<string>;
  search: string;
  sort: string;
  types: Set<string>;
};

export function defaultFilters(): BrowseFilters {
  return {
    aspects: new Set(),
    costs: new Set(),
    includeHeroes: false,
    ownedOnly: false,
    packs: new Set(),
    search: '',
    sort: 'name',
    types: new Set(),
  };
}

export function filterBrowseCards(
  general: BrowseCard[],
  heroes: BrowseCard[] | undefined,
  owned: ReadonlySet<string>,
  { aspects, costs, includeHeroes, ownedOnly, packs, search, sort, types }: BrowseFilters
) {
  const pool = includeHeroes && heroes ? [...general, ...heroes] : general;
  const query = search.trim().toLowerCase();
  const matches = pool.filter((card) => {
    if (ownedOnly && !card.packs.some((name) => owned.has(name))) return false;
    if (!card.heroId && aspects.size && !aspects.has(displayAspect(card))) return false;
    if (types.size && !types.has(card.type)) return false;
    if (costs.size) {
      const bucket = costBucket(card);
      if (bucket === null || !costs.has(bucket)) return false;
    }
    return (
      !query || `${card.name} ${card.traits ?? ''} ${card.text ?? ''}`.toLowerCase().includes(query)
    );
  });
  const stacks = groupHeroCopies(filterBrowsePacks(matches, packs));
  return stacks.sort(
    ([a], [b]) =>
      (sort === 'cost' && (a.cost ?? Infinity) - (b.cost ?? Infinity)) ||
      compareCardNames(a.name, b.name) ||
      (a.setPosition ?? Infinity) - (b.setPosition ?? Infinity) ||
      (a.sortId ?? a.id).localeCompare(b.sortId ?? b.id)
  );
}
