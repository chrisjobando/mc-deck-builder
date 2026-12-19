'use client';

import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import EmptyState from '@/components/app/EmptyState';
import HeroCardTile from '@/components/heroes/HeroCardTile';
import FilterResults from '@/components/ui/FilterResults';

import type { HeroListItem } from '@/components/heroes/HeroCardTile';

const ALL_PACKS = '__all__';

type Props = {
  heroes: HeroListItem[];
  pickForDeck?: boolean;
};

export default function HeroGrid({ heroes, pickForDeck = false }: Props) {
  const [query, setQuery] = useState('');
  const [pack, setPack] = useState<string>(ALL_PACKS);

  const packs = useMemo(() => {
    const set = new Set<string>();
    for (const h of heroes) if (h.packName) set.add(h.packName);
    return [...set].sort();
  }, [heroes]);

  const filtered = useMemo(() => {
    const q = searchKey(query);
    return heroes.filter((h) => {
      if (pack !== ALL_PACKS && h.packName !== pack) return false;
      if (q && ![h.name, ...h.aliases].some((name) => searchKey(name).includes(q))) return false;
      return true;
    });
  }, [heroes, pack, query]);

  return (
    <div className="space-y-4">
      <div className="ob-surface mc-panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            aria-label="Search heroes"
            className="ob-control pl-9"
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search hero or alter-ego"
            type="search"
            value={query}
          />
        </div>
        <select
          aria-label="Hero pack"
          className="ob-control sm:w-64"
          onChange={(e) => setPack(e.target.value)}
          value={pack}
        >
          <option value={ALL_PACKS}>All packs</option>
          {packs.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </div>

      <div aria-live="polite" className="text-sm text-muted-foreground">
        {filtered.length} {filtered.length === 1 ? 'hero' : 'heroes'}
      </div>

      {filtered.length === 0 && (
        <div className="space-y-3">
          <EmptyState body="Try a different name or pack." icon={Search} title="No heroes found" />
          <button
            className="ob-button"
            data-variant="secondary"
            onClick={() => {
              setQuery('');
              setPack(ALL_PACKS);
            }}
            type="button"
          >
            <span>Reset filters</span>
          </button>
        </div>
      )}
      <FilterResults
        className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
        results={filtered}
      >
        {filtered.map((hero) => (
          <HeroCardTile
            hero={hero}
            href={pickForDeck ? `/build?hero=${encodeURIComponent(hero.id)}` : undefined}
            key={hero.id}
          />
        ))}
      </FilterResults>
    </div>
  );
}

function searchKey(name: string) {
  return name.toLowerCase().replace(/[\s/-]+/g, '');
}
