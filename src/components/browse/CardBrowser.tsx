'use client';

import { ChevronDown, Filter, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import EmptyState from '@/components/app/EmptyState';
import CardTile from '@/components/cards/CardTile';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { COST_BUCKETS, displayAspect, formatType } from '@/lib/cardFormatting';
import { cn } from '@/lib/utils';

import type { BrowseCard } from '@/lib/builder-data';

type Props = {
  cards: BrowseCard[];
};

type SortKey = 'cost' | 'name';

const PAGE = 60;
const ALL_PACKS = '__all__';

// Canonical aspect display order for the filter list.
const ASPECT_ORDER = ['Aggression', 'Justice', 'Leadership', 'Protection', 'Pool', 'Basic', 'Hero'];

// Punctuation/case-insensitive name comparison so e.g. `"What Are You?"` sorts
// under W rather than at the top, and Ant-Man / Ant Man collate naturally.
function compareName(a: string, b: string): number {
  return a.localeCompare(b, undefined, { ignorePunctuation: true, sensitivity: 'base' });
}

function toggle<T>(set: Set<T>, value: T): Set<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

/** Toolbar dropdown wrapper: a button with an active-count badge that opens a popover. */
function FilterPopover({
  activeCount,
  children,
  label,
}: {
  activeCount: number;
  children: React.ReactNode;
  label: string;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline">
          {label}
          {activeCount > 0 ? (
            <span className="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
              {activeCount}
            </span>
          ) : null}
          <ChevronDown className="size-3.5 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 p-4">
        {children}
      </PopoverContent>
    </Popover>
  );
}

export default function CardBrowser({ cards }: Props) {
  const [search, setSearch] = useState('');
  const [aspects, setAspects] = useState<Set<string>>(new Set());
  const [types, setTypes] = useState<Set<string>>(new Set());
  const [costs, setCosts] = useState<Set<number>>(new Set());
  const [pack, setPack] = useState(ALL_PACKS);
  const [sort, setSort] = useState<SortKey>('name');
  const [visible, setVisible] = useState(PAGE);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const aspectOptions = useMemo(() => {
    const present = new Set(cards.map((c) => displayAspect(c)));
    return ASPECT_ORDER.filter((a) => present.has(a));
  }, [cards]);

  const typeOptions = useMemo(() => [...new Set(cards.map((c) => c.type))].sort(), [cards]);

  const packOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of cards) for (const p of c.packs) set.add(p);
    return [...set].sort();
  }, [cards]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const out = cards.filter((c) => {
      if (aspects.size > 0 && !aspects.has(displayAspect(c))) return false;
      if (types.size > 0 && !types.has(c.type)) return false;
      if (costs.size > 0 && !costs.has(Math.min(4, c.cost ?? 0))) return false;
      if (pack !== ALL_PACKS && !c.packs.includes(pack)) return false;
      if (q) {
        const hay = `${c.name} ${c.traits ?? ''} ${c.text ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    out.sort((a, b) =>
      sort === 'cost'
        ? (a.cost ?? 0) - (b.cost ?? 0) || compareName(a.name, b.name)
        : compareName(a.name, b.name)
    );
    return out;
  }, [cards, search, aspects, types, costs, pack, sort]);

  // Reset the visible window whenever the result set changes.
  useEffect(() => setVisible(PAGE), [search, aspects, types, costs, pack, sort]);

  const shown = filtered.slice(0, visible);
  const activeFilterCount = aspects.size + types.size + costs.size + (pack !== ALL_PACKS ? 1 : 0);

  function clearAll() {
    setAspects(new Set());
    setTypes(new Set());
    setCosts(new Set());
    setPack(ALL_PACKS);
  }

  const aspectSection = (
    <div className="space-y-2.5">
      {aspectOptions.map((a) => (
        <label className="flex cursor-pointer items-center gap-2 py-0.5 text-sm" key={a}>
          <Checkbox
            checked={aspects.has(a)}
            onCheckedChange={() => setAspects((s) => toggle(s, a))}
          />
          <span
            aria-hidden
            className="size-2.5 rounded-full"
            style={{
              backgroundColor: `var(--color-aspect-${a.toLowerCase()}, var(--color-aspect-basic))`,
            }}
          />
          {a}
        </label>
      ))}
    </div>
  );

  const typeSection = (
    <div className="space-y-2.5">
      {typeOptions.map((t) => (
        <label className="flex cursor-pointer items-center gap-2 py-0.5 text-sm" key={t}>
          <Checkbox checked={types.has(t)} onCheckedChange={() => setTypes((s) => toggle(s, t))} />
          {formatType(t)}
        </label>
      ))}
    </div>
  );

  const costSection = (
    <div className="flex flex-wrap gap-1.5">
      {COST_BUCKETS.map((bucket) => (
        <button
          className={cn(
            'flex size-9 items-center justify-center rounded-md border text-sm font-medium transition-colors',
            costs.has(bucket)
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-background text-muted-foreground hover:bg-muted'
          )}
          key={bucket}
          onClick={() => setCosts((s) => toggle(s, bucket))}
          type="button"
        >
          {bucket === 4 ? '4+' : bucket}
        </button>
      ))}
    </div>
  );

  const packSelect = (
    <Select onValueChange={setPack} value={pack}>
      <SelectTrigger className="w-full sm:w-44">
        <SelectValue placeholder="All packs" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL_PACKS}>All packs</SelectItem>
        {packOptions.map((p) => (
          <SelectItem key={p} value={p}>
            {p}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, traits, or text…"
            type="search"
            value={search}
          />
        </div>

        {/* Desktop: inline dropdown toolbar */}
        <div className="hidden flex-wrap items-center gap-2 sm:flex">
          <FilterPopover activeCount={aspects.size} label="Aspect">
            {aspectSection}
          </FilterPopover>
          <FilterPopover activeCount={types.size} label="Type">
            {typeSection}
          </FilterPopover>
          <FilterPopover activeCount={costs.size} label="Cost">
            {costSection}
          </FilterPopover>
          {packSelect}
          {activeFilterCount > 0 ? (
            <Button onClick={clearAll} size="sm" variant="ghost">
              <X className="size-3.5" />
              Clear
            </Button>
          ) : null}
        </div>

        {/* Mobile: single Filters button → drawer */}
        <Button
          className="sm:hidden"
          onClick={() => setFiltersOpen(true)}
          type="button"
          variant="outline"
        >
          <Filter className="size-4" />
          Filters
          {activeFilterCount > 0 ? (
            <span className="ml-1 rounded-full bg-primary px-1.5 text-xs text-primary-foreground">
              {activeFilterCount}
            </span>
          ) : null}
        </Button>

        <Select onValueChange={(v) => setSort(v as SortKey)} value={sort}>
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="name">Sort: Name</SelectItem>
            <SelectItem value="cost">Sort: Cost</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="text-xs text-muted-foreground">
        {filtered.length} {filtered.length === 1 ? 'card' : 'cards'}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          body="No cards match your filters. Try clearing some, or broadening your search."
          icon={Search}
          title="No cards found"
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {shown.map((card) => (
              <CardTile card={card} key={card.id} showSetQuantity />
            ))}
          </div>
          {visible < filtered.length ? (
            <div className="flex justify-center pt-2">
              <Button onClick={() => setVisible((v) => v + PAGE)} variant="outline">
                Load more ({filtered.length - visible} remaining)
              </Button>
            </div>
          ) : null}
        </>
      )}

      <Drawer onOpenChange={setFiltersOpen} open={filtersOpen}>
        <DrawerContent>
          <DrawerHeader className="flex flex-row items-center justify-between">
            <DrawerTitle>Filters</DrawerTitle>
            {activeFilterCount > 0 ? (
              <button
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                onClick={clearAll}
                type="button"
              >
                <X className="size-3" />
                Clear
              </button>
            ) : null}
          </DrawerHeader>
          <div className="max-h-[70dvh] overflow-y-auto px-4 pb-12">
            <div className="space-y-2 border-t border-border/60 py-5 first:border-t-0 first:pt-0">
              <div className="text-xs font-medium text-muted-foreground">Aspect</div>
              {aspectSection}
            </div>
            <div className="space-y-2 border-t border-border/60 py-5">
              <div className="text-xs font-medium text-muted-foreground">Type</div>
              {typeSection}
            </div>
            <div className="space-y-2 border-t border-border/60 py-5">
              <div className="text-xs font-medium text-muted-foreground">Cost</div>
              {costSection}
            </div>
            <div className="space-y-2 border-t border-border/60 py-5">
              <div className="text-xs font-medium text-muted-foreground">Pack</div>
              {packSelect}
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
