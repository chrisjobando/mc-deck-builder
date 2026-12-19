'use client';

import { Check, ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react';
import { useMemo, useState } from 'react';

import CardTile from '@/components/cards/CardTile';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  compareCardNames,
  COST_BUCKETS,
  costBucket,
  displayAspect,
  formatType,
} from '@/lib/cardFormatting';
import { groupHeroCopies } from '@/lib/heroSets';
import { cn } from '@/lib/utils';

import type { BrowseCard } from '@/lib/builder-data';

const ASPECT_ORDER = ['Aggression', 'Justice', 'Leadership', 'Protection', 'Pool', 'Basic', 'Hero'];

export default function CardBrowser({ cards }: Props) {
  const [search, setSearch] = useState('');
  const [aspects, setAspects] = useState<Set<string>>(new Set());
  const [types, setTypes] = useState<Set<string>>(new Set());
  const [costs, setCosts] = useState<Set<number>>(new Set());
  const [pack, setPack] = useState('');
  const [sort, setSort] = useState('name');
  const [visible, setVisible] = useState(PAGE);

  const aspectOptions = useMemo(() => {
    const present = new Set(cards.map(displayAspect));
    return ASPECT_ORDER.filter((a) => present.has(a));
  }, [cards]);
  const typeOptions = useMemo(() => [...new Set(cards.map((c) => c.type))].sort(), [cards]);
  const packOptions = useMemo(() => [...new Set(cards.flatMap((c) => c.packs))].sort(), [cards]);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const matches = cards.filter((card) => {
      if (aspects.size && !aspects.has(displayAspect(card))) return false;
      if (types.size && !types.has(card.type)) return false;
      if (costs.size) {
        const bucket = costBucket(card);
        if (bucket === null || !costs.has(bucket)) return false;
      }
      if (pack && !card.packs.includes(pack)) return false;
      return (
        !query ||
        `${card.name} ${card.traits ?? ''} ${card.text ?? ''}`.toLowerCase().includes(query)
      );
    });
    const stacks = groupHeroCopies(
      matches.map((card) => {
        const quantity = pack ? card.quantitiesByPack?.[pack] : undefined;
        return quantity === undefined ? card : { ...card, quantity };
      })
    );
    return stacks.sort(
      ([a], [b]) =>
        (sort === 'cost' && (a.cost ?? Infinity) - (b.cost ?? Infinity)) ||
        compareCardNames(a.name, b.name)
    );
  }, [cards, search, aspects, types, costs, pack, sort]);

  const count = filtered.length.toLocaleString('en-US');
  const active = aspects.size + types.size + costs.size + Number(!!pack);

  function reset() {
    setSearch('');
    setAspects(new Set());
    setTypes(new Set());
    setCosts(new Set());
    setPack('');
    setVisible(PAGE);
  }

  const aspectChoices = (
    <div aria-label="Aspect" className="flex flex-wrap gap-2" role="group">
      {aspectOptions.map((aspect) => {
        const selected = aspects.has(aspect);
        return (
          <button
            aria-pressed={selected}
            className="ob-button gap-2"
            data-variant="secondary"
            key={aspect}
            onClick={() => {
              setAspects(toggle(aspects, aspect));
              setVisible(PAGE);
            }}
            type="button"
          >
            <span
              aria-hidden
              className="size-3 rounded-full ring-1 ring-black/15"
              style={{ backgroundColor: `var(--color-aspect-${aspect.toLowerCase()})` }}
            />
            {aspect}
            {selected && <Check aria-hidden className="size-4" />}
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

  const packSelect = (
    <select
      aria-label="Pack"
      className="ob-control truncate text-sm font-medium"
      onChange={(event) => {
        setPack(event.target.value);
        setVisible(PAGE);
      }}
      value={pack}
    >
      <option value="">All packs</option>
      {packOptions.map((name) => (
        <option key={name}>{name}</option>
      ))}
    </select>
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
              placeholder="Search cards"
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
            <div className={cn('w-44 lg:w-56', pack && 'rounded-lg ring-2 ring-ring')}>
              {packSelect}
            </div>
          </div>
          <Drawer>
            <DrawerTrigger className="ob-button gap-2 @2xl:hidden" data-variant="secondary">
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
                  <legend className="mb-2 font-semibold">Pack</legend>
                  {packSelect}
                </fieldset>
                <fieldset>
                  <legend className="mb-1 font-semibold">Type</legend>
                  {typeChoices}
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
        <div className="hidden flex-wrap items-center justify-between gap-2 @2xl:flex">
          {aspectChoices}
          {filtered.length > 0 && (active > 0 || search) && resetButton}
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="ob-notice bg-card" data-kind="empty">
          <p className="font-semibold" role="status">
            No cards match your search and filters.
          </p>
          {resetButton}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-5 pt-3 pr-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {filtered.slice(0, visible).map((copies) => (
              <CardTile
                card={copies[0]}
                copies={copies}
                key={copies[0].id}
                packs={copies[0].packs}
                showCaption
                showSetQuantity
              />
            ))}
          </div>
          {visible < filtered.length && (
            <div className="flex justify-center pb-12">
              <button
                className="ob-button"
                onClick={() => setVisible(visible + PAGE)}
                type="button"
              >
                <span>Load more ({filtered.length - visible} remaining)</span>
              </button>
            </div>
          )}
        </>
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
  label: string;
}) {
  return (
    <Popover>
      <PopoverTrigger
        className={cn('ob-button gap-2', count > 0 && 'border-ring bg-secondary text-ring')}
        data-variant="secondary"
      >
        <span>
          {label}
          {count > 0 && ` (${count})`}
        </span>
        <ChevronDown aria-hidden className="size-4" />
      </PopoverTrigger>
      <PopoverContent align="start" aria-label={label} className="w-max min-w-52 px-4">
        {children}
      </PopoverContent>
    </Popover>
  );
}

const PAGE = 60;
type Props = { cards: BrowseCard[] };

function toggle<T>(values: Set<T>, value: T) {
  const next = new Set(values);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}
