'use client';

import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import EmptyState from '@/components/app/EmptyState';
import HeroCardTile, { type HeroListItem } from '@/components/heroes/HeroCardTile';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type Props = {
  heroes: HeroListItem[];
};

const ALL_PACKS = '__all__';

/**
 * Client island for the /heroes index. Filters the (small) hero list by name
 * search and pack, entirely client-side.
 */
export default function HeroGrid({ heroes }: Props) {
  const [query, setQuery] = useState('');
  const [pack, setPack] = useState<string>(ALL_PACKS);

  const packs = useMemo(() => {
    const set = new Set<string>();
    for (const h of heroes) if (h.packName) set.add(h.packName);
    return [...set].sort();
  }, [heroes]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return heroes.filter((h) => {
      if (pack !== ALL_PACKS && h.packName !== pack) return false;
      if (q && !h.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [heroes, pack, query]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search heroes…"
            type="search"
            value={query}
          />
        </div>
        <Select onValueChange={setPack} value={pack}>
          <SelectTrigger className="sm:w-56">
            <SelectValue placeholder="All packs" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_PACKS}>All packs</SelectItem>
            {packs.map((p) => (
              <SelectItem key={p} value={p}>
                {p}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="text-xs text-muted-foreground">
        {filtered.length} {filtered.length === 1 ? 'hero' : 'heroes'}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          body="No heroes match your search. Try a different name or pack."
          icon={Search}
          title="No heroes found"
        />
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {filtered.map((hero) => (
            <HeroCardTile hero={hero} key={hero.id} />
          ))}
        </div>
      )}
    </div>
  );
}
