'use client';

import { Search, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

import EmptyState from '@/components/app/EmptyState';
import HeroCardTile from '@/components/heroes/HeroCardTile';
import FilterResults from '@/components/ui/FilterResults';
import { heroSearchKey } from '@/lib/heroForms';

import type { loadHeroGrid } from '@/lib/builder-data';

const ALL_PACKS = '__all__';

export default function HeroGrid({ heroes, pickForDeck = false }: Props) {
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [pack, setPack] = useState<string>(ALL_PACKS);
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [starterOnly, setStarterOnly] = useState(false);
  const tracking = heroes.some((hero) => hero.owned !== undefined);

  const packs = useMemo(() => {
    const set = new Set<string>();
    for (const h of heroes) if (h.packName) set.add(h.packName);
    return [...set].sort();
  }, [heroes]);

  const filtered = useMemo(() => {
    const q = heroSearchKey(query);
    return heroes.filter((h) => {
      if ((ownedOnly && !h.owned) || (starterOnly && !h.starter)) return false;
      if (pack !== ALL_PACKS && h.packName !== pack) return false;
      if (q && ![h.name, ...h.aliases].some((name) => heroSearchKey(name).includes(q)))
        return false;
      return true;
    });
  }, [heroes, ownedOnly, pack, query, starterOnly]);

  return (
    <div className="space-y-4">
      <div className="ob-surface mc-panel grid gap-3 p-4 sm:grid-cols-[1fr_16rem] sm:items-center">
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            aria-label="Search heroes"
            className="ob-control pl-9"
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search hero or alter-ego"
            ref={search}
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
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 sm:col-span-2">
          {tracking && (
            <label className="ob-choice">
              <input
                checked={ownedOnly}
                onChange={(event) => setOwnedOnly(event.target.checked)}
                role="switch"
                type="checkbox"
              />
              Owned only
            </label>
          )}
          <label className="ob-choice">
            <input
              checked={starterOnly}
              onChange={(event) => setStarterOnly(event.target.checked)}
              role="switch"
              type="checkbox"
            />
            Starter available
          </label>
          {(ownedOnly || starterOnly || query || pack !== ALL_PACKS) && (
            <button
              className="mc-action sm:ml-auto"
              onClick={() => {
                setQuery('');
                setPack(ALL_PACKS);
                setOwnedOnly(false);
                setStarterOnly(false);
                search.current?.focus();
              }}
              type="button"
            >
              <X aria-hidden className="size-4" /> Reset filters
            </button>
          )}
        </div>
      </div>

      <div aria-live="polite" className="text-sm text-muted-foreground">
        {filtered.length} {filtered.length === 1 ? 'hero' : 'heroes'}
      </div>

      {filtered.length === 0 && (
        <EmptyState
          body="Try a different name or change your filters."
          icon={Search}
          title="No heroes found"
        />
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

type Props = {
  heroes: Awaited<ReturnType<typeof loadHeroGrid>>;
  pickForDeck?: boolean;
};
