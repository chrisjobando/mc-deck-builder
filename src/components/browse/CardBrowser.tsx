'use client';

import { ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react';
import { useMemo, useState } from 'react';

import AspectMark from '@/components/cards/AspectMark';
import CardTile from '@/components/cards/CardTile';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer';
import FilterResults from '@/components/ui/FilterResults';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  compareCardNames,
  COST_BUCKETS,
  costBucket,
  displayAspect,
  formatType,
} from '@/lib/cardFormatting';
import { filterBrowsePacks } from '@/lib/cardPool';
import { groupHeroCopies } from '@/lib/heroSets';
import { cn } from '@/lib/utils';

import type { BrowseCard } from '@/lib/builder-data';

const ASPECT_ORDER = ['Aggression', 'Justice', 'Leadership', 'Protection', 'Pool', 'Basic'];

export default function CardBrowser({ cards, ownedPackNames }: Props) {
  const [search, setSearch] = useState('');
  const [includeHeroes, setIncludeHeroes] = useState(false);
  const [ownedOnly, setOwnedOnly] = useState(false);
  const owned = useMemo(() => new Set(ownedPackNames), [ownedPackNames]);
  const [aspects, setAspects] = useState<Set<string>>(new Set());
  const [types, setTypes] = useState<Set<string>>(new Set());
  const [costs, setCosts] = useState<Set<number>>(new Set());
  const [packs, setPacks] = useState<Set<string>>(new Set());
  const [packReset, setPackReset] = useState(0);
  const [sort, setSort] = useState('name');
  const [visible, setVisible] = useState(PAGE);

  const playerCards = useMemo(() => cards.filter((card) => !card.heroId), [cards]);
  const pool = includeHeroes ? cards : playerCards;
  const aspectOptions = useMemo(() => {
    const present = new Set(playerCards.map(displayAspect));
    return ASPECT_ORDER.filter((a) => present.has(a));
  }, [playerCards]);
  const typeOptions = useMemo(
    () => [...new Set([...pool.map((card) => card.type), ...types])].sort(),
    [pool, types]
  );
  const packOptions = useMemo(() => [...new Set(cards.flatMap((c) => c.packs))].sort(), [cards]);
  const filtered = useMemo(() => {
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
        !query ||
        `${card.name} ${card.traits ?? ''} ${card.text ?? ''}`.toLowerCase().includes(query)
      );
    });
    const stacks = groupHeroCopies(filterBrowsePacks(matches, packs));
    return stacks.sort(
      ([a], [b]) =>
        (sort === 'cost' && (a.cost ?? Infinity) - (b.cost ?? Infinity)) ||
        compareCardNames(a.name, b.name)
    );
  }, [pool, search, aspects, types, costs, packs, sort, owned, ownedOnly]);

  const count = filtered.length.toLocaleString('en-US');
  const active = aspects.size + types.size + costs.size + packs.size;
  const showReset = filtered.length > 0 && (active > 0 || !!search || includeHeroes || ownedOnly);

  function reset() {
    setSearch('');
    setIncludeHeroes(false);
    setOwnedOnly(false);
    setAspects(new Set());
    setTypes(new Set());
    setCosts(new Set());
    setPacks(new Set());
    setPackReset((version) => version + 1);
    setVisible(PAGE);
  }

  const aspectChoices = (
    <div aria-label="Aspect" className="flex flex-wrap gap-2" role="group">
      {aspectOptions.map((aspect) => {
        const selected = aspects.has(aspect);
        return (
          <button
            aria-pressed={selected}
            className="ob-button gap-2 px-3 @5xl:px-4"
            data-variant="secondary"
            key={aspect}
            onClick={() => {
              setAspects(toggle(aspects, aspect));
              setVisible(PAGE);
            }}
            type="button"
          >
            <AspectMark aspect={aspect} />
            {aspect}
          </button>
        );
      })}
    </div>
  );

  const typeChoices = (
    <div className="grid">
      {typeOptions.map((type) => (
        <label className="ob-choice" key={type}>
          <input
            checked={types.has(type)}
            onChange={() => {
              setTypes(toggle(types, type));
              setVisible(PAGE);
            }}
            type="checkbox"
          />
          {formatType(type)}
        </label>
      ))}
    </div>
  );

  const costChoices = (
    <div aria-label="Cost" className="flex flex-wrap gap-2" role="group">
      {COST_BUCKETS.map((bucket) => (
        <button
          aria-pressed={costs.has(bucket)}
          className="ob-button min-w-11"
          data-variant="secondary"
          key={bucket}
          onClick={() => {
            setCosts(toggle(costs, bucket));
            setVisible(PAGE);
          }}
          type="button"
        >
          {bucket === 4 ? '4+' : bucket}
        </button>
      ))}
    </div>
  );

  const packChoices = (
    <PackChoices
      key={packReset}
      onChange={(next) => {
        setPacks(next);
        setVisible(PAGE);
      }}
      options={packOptions}
      selected={packs}
    />
  );

  const resetButton = (
    <button className="mc-action" onClick={reset} type="button">
      <X aria-hidden className="size-4" /> Reset
    </button>
  );

  return (
    <div className="@container space-y-5 sm:space-y-6">
      <header className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-x-4 sm:flex-row sm:items-baseline">
          <h1 className="text-[1.625rem] leading-tight font-bold tracking-tight sm:text-4xl">
            Browse cards
          </h1>
          <span
            aria-live="polite"
            className="text-sm font-medium text-muted-foreground tabular-nums"
          >
            {count} {filtered.length === 1 ? 'card' : 'cards'}
          </span>
        </div>
        <label className="flex shrink-0 items-center gap-3 text-sm font-medium">
          <span className="hidden text-muted-foreground sm:inline">Sort by</span>
          <select
            aria-label="Sort by"
            className="ob-control w-24 text-sm font-semibold sm:w-28"
            onChange={(event) => {
              setSort(event.target.value);
              setVisible(PAGE);
            }}
            value={sort}
          >
            <option value="name">Name</option>
            <option value="cost">Cost</option>
          </select>
        </label>
      </header>

      <section aria-label="Card filters" className="ob-surface mc-panel grid gap-4 p-3 sm:p-4">
        <div className="flex items-center gap-3">
          <label className="relative min-w-0 flex-1">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
            />
            <input
              aria-label="Search cards by name, trait or text"
              className="ob-control pl-10 placeholder:text-muted-foreground"
              onChange={(event) => {
                setSearch(event.target.value);
                setVisible(PAGE);
              }}
              placeholder="Search"
              type="search"
              value={search}
            />
          </label>
          <div className="hidden items-center gap-3 @2xl:flex">
            <FilterPopover count={types.size} label="Type">
              {typeChoices}
            </FilterPopover>
            <FilterPopover count={costs.size} label="Cost">
              {costChoices}
            </FilterPopover>
            <FilterPopover count={packs.size} label="Packs">
              {packChoices}
            </FilterPopover>
          </div>
          <Drawer>
            <DrawerTrigger
              className="ob-button w-26 shrink-0 gap-1 px-1.5 text-sm tabular-nums @2xl:hidden"
              data-variant="secondary"
            >
              <SlidersHorizontal aria-hidden className="size-4" />
              Filters{active > 0 && ` (${active})`}
            </DrawerTrigger>
            <DrawerContent aria-describedby={undefined}>
              <DrawerHeader>
                <DrawerTitle>Filters</DrawerTitle>
                <DrawerClose
                  aria-label="Close filters"
                  className="ob-button mc-icon"
                  data-variant="secondary"
                >
                  <X className="size-4" />
                </DrawerClose>
              </DrawerHeader>
              <div className="space-y-5 overflow-y-auto overscroll-contain p-4">
                <fieldset>
                  <legend className="mb-2 font-semibold">Aspect</legend>
                  {aspectChoices}
                </fieldset>
                <fieldset>
                  <legend className="mb-2 font-semibold">Cost</legend>
                  {costChoices}
                </fieldset>
                <fieldset>
                  <legend className="mb-1 font-semibold">Type</legend>
                  {typeChoices}
                </fieldset>
                <fieldset className="min-w-0">
                  <legend className="mb-2 font-semibold">Packs</legend>
                  {packChoices}
                </fieldset>
              </div>
              <div className="flex items-center justify-between gap-3 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                {resetButton}
                <DrawerClose className="ob-button">
                  <span>
                    Show {count} {filtered.length === 1 ? 'card' : 'cards'}
                  </span>
                </DrawerClose>
              </div>
            </DrawerContent>
          </Drawer>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <div className="hidden min-w-0 @2xl:block">{aspectChoices}</div>
          <div
            className={cn(
              'shrink-0 @2xl:ml-auto',
              !showReset && 'invisible',
              owned.size > 0 && 'hidden @2xl:block'
            )}
          >
            {resetButton}
          </div>
          {owned.size > 0 && (
            <label className="ob-choice shrink-0">
              <input
                checked={ownedOnly}
                onChange={(event) => {
                  setOwnedOnly(event.target.checked);
                  setVisible(PAGE);
                }}
                role="switch"
                type="checkbox"
              />
              Owned only
            </label>
          )}
          <label className="ob-choice shrink-0">
            <input
              checked={includeHeroes}
              onChange={(event) => {
                setIncludeHeroes(event.target.checked);
                setVisible(PAGE);
              }}
              role="switch"
              type="checkbox"
            />
            Include hero cards
          </label>
        </div>
      </section>

      {filtered.length === 0 && (
        <div className="ob-notice bg-card" data-kind="empty">
          <p className="font-semibold" role="status">
            No cards match your search and filters.
          </p>
          {resetButton}
        </div>
      )}
      <FilterResults
        className="grid grid-cols-2 gap-5 pt-3 pr-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
        results={filtered}
      >
        {filtered.slice(0, visible).map((copies) => (
          <CardTile
            card={copies[0]}
            copies={copies}
            key={copies[0].id}
            ownedPackNames={owned}
            packs={copies[0].packs.map((name) => ({
              name,
              quantity: copies[0].quantitiesByPack?.[name] ?? copies.length,
            }))}
            selectedPacks={packs}
            showCaption
            showSetQuantity
          />
        ))}
      </FilterResults>
      {visible < filtered.length && (
        <div className="flex justify-center pb-12">
          <button className="ob-button" onClick={() => setVisible(visible + PAGE)} type="button">
            <span>Load more ({filtered.length - visible} remaining)</span>
          </button>
        </div>
      )}
    </div>
  );
}

function FilterPopover({
  children,
  count,
  label,
}: {
  children: React.ReactNode;
  count: number;
  label: 'Type' | 'Cost' | 'Packs';
}) {
  return (
    <Popover>
      <PopoverTrigger
        className={cn(
          'ob-button w-28 shrink-0 justify-between gap-1 px-3 tabular-nums',
          label === 'Packs' && 'w-32',
          count > 0 && 'border-ring bg-secondary text-ring'
        )}
        data-variant="secondary"
      >
        <span>
          {label === 'Packs' && !count ? 'All packs' : label}
          {count > 0 && ` (${count})`}
        </span>
        <ChevronDown aria-hidden className="size-4" />
      </PopoverTrigger>
      <PopoverContent
        align={label === 'Packs' ? 'end' : 'start'}
        aria-label={label}
        className={label === 'Packs' ? 'w-80' : 'w-max min-w-52 px-4'}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

const PAGE = 60;

function PackChoices({
  onChange,
  options,
  selected,
}: {
  onChange: (next: Set<string>) => void;
  options: string[];
  selected: Set<string>;
}) {
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const matches = options.filter((name) => name.toLowerCase().includes(term));
  return (
    <div className="flex min-h-0 flex-col gap-1">
      <input
        aria-label="Search packs"
        className="ob-control shrink-0"
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search packs"
        type="search"
        value={query}
      />
      <div className="flex shrink-0 items-center justify-between gap-2">
        <span aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
          {selected.size ? `${selected.size} selected` : 'All packs'}
        </span>
        <button
          className="mc-action disabled:opacity-50"
          disabled={!selected.size && !query}
          onClick={() => {
            onChange(new Set());
            setQuery('');
          }}
          type="button"
        >
          Clear packs
        </button>
      </div>
      <div className="grid max-h-64 overflow-y-auto overscroll-contain px-1" data-vaul-no-drag>
        {matches.map((name) => (
          <label className="ob-choice gap-2 px-1" key={name}>
            <input
              checked={selected.has(name)}
              onChange={() => onChange(toggle(selected, name))}
              type="checkbox"
            />
            {name}
          </label>
        ))}
        {!matches.length && (
          <p className="py-2 text-sm" role="status">
            No matching packs.
          </p>
        )}
      </div>
    </div>
  );
}

type Props = { cards: BrowseCard[]; ownedPackNames: string[] };

function toggle<T>(values: Set<T>, value: T) {
  const next = new Set(values);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}
