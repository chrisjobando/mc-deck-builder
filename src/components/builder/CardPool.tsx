import { Layers, Search, SlidersHorizontal } from 'lucide-react';
import { useCallback, useId, useMemo, useState } from 'react';

import CardPeek from '@/components/builder/CardPeek';
import PoolDetails from '@/components/builder/PoolDetails';
import { PoolRow } from '@/components/builder/PoolRow';
import AspectMark from '@/components/cards/AspectMark';
import CardGrid from '@/components/cards/CardGrid';
import { useCardPickup } from '@/components/cards/useCardPickup';
import { Button } from '@/components/ui/button';
import FilterResults from '@/components/ui/FilterResults';
import { compareCardNames, formatType } from '@/lib/cardFormatting';
import { countOwned, matchesPoolFilters, POOL_COSTS } from '@/lib/cardPool';
import {
  getAvailableAspects,
  getMaxAspects,
  getMaxCopies,
  isCardLegalForDeck,
  MAX_SIDEBOARD,
} from '@/lib/deckRules';
import { cn, WARLOCK_ID } from '@/lib/utils';

import type { ReactNode } from 'react';

import type { Peek } from '@/components/builder/CardPeek';
import type { PoolSelection } from '@/components/builder/PoolDetails';
import type { Target, useDeckBuilder } from '@/components/builder/useDeckBuilder';
import type { BuilderCard } from '@/lib/builder-data';
import type { PoolFilters } from '@/lib/cardPool';
import type { HeroCard } from '@/lib/db';
import type { TeamCard } from '@/lib/sessionBuild';

export default function CardPool({
  builder,
  changePick,
  hero,
  kit,
  onChange,
  onStarter,
  ownedPacks,
  pool,
  shared,
  tracking,
}: Props) {
  const { dispatch, draft, saving, setTarget, target } = builder;
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const filterId = useId();
  const [expanded, setExpanded] = useState(false);
  const [ownedOnly, setOwnedOnly] = useState(tracking);
  const [peek, setPeek] = useState<Peek | null>(null);
  const [selection, setSelection] = useState<PoolSelection | null>(null);
  const pickup = useCardPickup<HTMLDivElement>(selection?.trigger);
  const [visible, setVisible] = useState(PAGE);
  const active = [
    filters.origin,
    ...filters.types.map(formatType),
    ...filters.costs.map((cost) => `Cost ${cost === 5 ? '5+' : cost}`),
  ].filter(Boolean);
  const limit = getMaxAspects(hero);
  const selected = draft.aspects;
  const ready = selected.length === limit;
  const available = new Set([...getAvailableAspects(ownedPacks), ...selected]);
  const sideCount = draft.sideboard.reduce((sum, entry) => sum + entry.quantity, 0);
  const counts = {
    cards: new Map(draft.cards.map((entry) => [entry.cardId, entry.quantity])),
    sideboard: new Map(draft.sideboard.map((entry) => [entry.cardId, entry.quantity])),
  };
  const eligible = useMemo(() => {
    if (!ready) return [];
    return pool
      .filter(
        (card) =>
          !card.heroId &&
          !card.setType &&
          isCardLegalForDeck(card, { heroId: hero.id, aspects: selected })
      )
      .sort((a, b) => compareCardNames(a.name, b.name))
      .map((card) => ({
        card,
        owned: shared
          ? (shared.get(card.id)?.copies ?? 0)
          : tracking
            ? countOwned(card, ownedPacks)
            : null,
      }));
  }, [pool, hero.id, selected, ownedPacks, ready, shared, tracking]);
  const results = useMemo(
    () =>
      eligible.filter(
        ({ card, owned }) => (!ownedOnly || owned !== 0) && matchesPoolFilters(card, filters)
      ),
    [eligible, filters, ownedOnly]
  );
  const openCard = useCallback((card: BuilderCard, trigger: HTMLButtonElement) => {
    setPeek(null);
    setSelection({ card, trigger, drawer: window.matchMedia('(width < 64rem)').matches });
  }, []);
  const preview = useCallback((next: Peek | null) => {
    if (
      !next ||
      window.matchMedia('(min-width: 64rem) and (hover: hover) and (pointer: fine)').matches
    )
      setPeek(next);
  }, []);
  const countLabel = `${results.length} ${results.length === 1 ? 'card' : 'cards'}`;

  function updateFilters(next: Partial<PoolFilters>) {
    setFilters({ ...filters, ...next });
    setVisible(PAGE);
    setPeek(null);
  }

  const loadMore = useCallback(() => setVisible((size) => size + PAGE), []);
  const observeMore = useCallback(
    (button: HTMLButtonElement | null) => {
      if (!button || !('IntersectionObserver' in window)) return;
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) loadMore();
        },
        { rootMargin: '600px' }
      );
      observer.observe(button);
      return () => observer.disconnect();
    },
    [loadMore]
  );

  const clearFilters = (
    <button
      className="mc-action ml-auto shrink-0 justify-center min-w-11"
      onClick={() => {
        updateFilters(EMPTY_FILTERS);
        setOwnedOnly(false);
      }}
      type="button"
    >
      <span>
        Clear<span className={expanded ? '@max-sm:sr-only' : undefined}> filters</span>
      </span>
    </button>
  );

  const aspectOptions = (
    <fieldset className="min-w-0" data-pool-aspects disabled={saving}>
      <legend className="sr-only">Aspects</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">
          {limit === 1 ? 'Choose an aspect' : `Choose ${limit} aspects`}{' '}
          <span className="text-sm font-normal text-muted-foreground">· Basic is included</span>
        </p>
        {changePick}
        <div className="order-last flex w-full flex-wrap gap-2">
          {[...available].map((aspect) => {
            const active = selected.includes(aspect);
            return (
              <button
                aria-pressed={active}
                className="ob-button gap-1.5 px-2 @xl:px-4"
                data-variant="secondary"
                disabled={!active && limit > 1 && selected.length >= limit}
                key={aspect}
                onClick={() => {
                  dispatch({ type: 'aspect', aspect, limit });
                  updateFilters({ origin: '' });
                }}
                type="button"
              >
                <AspectMark aspect={aspect} />
                {aspect}
              </button>
            );
          })}
        </div>
        {!ready && onStarter && (
          <button className="mc-action" onClick={onStarter} type="button">
            <Layers className="size-4" />
            Use starter deck
          </button>
        )}
      </div>
      {hero.id === WARLOCK_ID && (
        <p className="mt-3 text-sm text-muted-foreground">
          <strong className="text-foreground">Avatar of Life:</strong> Use equal numbers of cards
          from all four aspects. You can add only one copy of each non-signature card, including
          Basic cards.
        </p>
      )}
    </fieldset>
  );

  return (
    <section aria-label="Card pool" className="@container min-w-0 space-y-3">
      {!ready ? (
        <div className="space-y-3">
          {aspectOptions}
          <h2 className="text-xl font-semibold">Signature cards</h2>
          <p className="text-sm text-muted-foreground">
            These cards are already in your deck. Choose{' '}
            {limit === 1 ? 'an aspect' : `${limit} aspects`} to add more.
          </p>
          <CardGrid
            cards={kit}
            className="md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4"
            showSetQuantity
          />
        </div>
      ) : (
        <>
          <div
            className="sticky top-16 z-10 flex flex-wrap items-center justify-between gap-2 bg-background py-1"
            data-pool-toolbar
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="flex items-baseline gap-2 font-heading text-xl font-semibold">
                Card pool
                <span
                  aria-live="polite"
                  className="text-sm font-medium text-muted-foreground tabular-nums"
                >
                  {countLabel}
                </span>
              </h2>
              {changePick}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Add to</span>
              <div
                aria-label="Add cards to"
                className="mc-segments [&>button]:min-h-11"
                role="group"
              >
                {(['cards', 'sideboard'] as const).map((value) => (
                  <button
                    aria-label={
                      value === 'cards'
                        ? 'Add to deck'
                        : `Add to sideboard (${sideCount}/${MAX_SIDEBOARD})`
                    }
                    aria-pressed={target === value}
                    className="max-sm:px-2"
                    key={value}
                    onClick={() => setTarget(value)}
                    type="button"
                  >
                    {value === 'cards' ? 'Deck' : `Sideboard ${sideCount}/${MAX_SIDEBOARD}`}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="space-y-2 [&_button]:scroll-mt-48 [&_input]:scroll-mt-48">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <label className="relative min-w-0 flex-1 basis-36">
                <Search
                  aria-hidden
                  className="absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  aria-label="Search the card pool by name, trait or text"
                  className="ob-control pl-10 placeholder:text-[0.8125rem] @xl:placeholder:text-base"
                  onChange={(e) => updateFilters({ query: e.target.value })}
                  placeholder="Search name, trait or text…"
                  type="search"
                  value={filters.query}
                />
              </label>
              <Button
                aria-controls={filterId}
                aria-expanded={expanded}
                className={cn('px-3', (expanded || active.length > 0) && 'border-ring text-ring')}
                onClick={() => setExpanded(!expanded)}
                variant="secondary"
              >
                <SlidersHorizontal aria-hidden className="size-4" /> Filters
                {active.length > 0 && ` (${active.length})`}
              </Button>
              {tracking && (
                <label className="ob-choice min-h-11 @lg:ml-2">
                  <input
                    checked={ownedOnly}
                    onChange={(e) => {
                      setOwnedOnly(e.target.checked);
                      setPeek(null);
                      setVisible(PAGE);
                    }}
                    role="switch"
                    type="checkbox"
                  />
                  {shared ? 'Shared collection only' : 'Owned only'}
                </label>
              )}
            </div>
            {!expanded && active.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
                <span className="text-muted-foreground">{active.join(' · ')}</span>
                {clearFilters}
              </div>
            )}
            <div
              className="space-y-2 rounded-lg border bg-card p-3"
              hidden={!expanded}
              id={filterId}
            >
              <div className="flex items-center gap-2">
                <FilterRow
                  label="Origin"
                  onSelect={(origin) => updateFilters({ origin })}
                  options={['', ...selected, 'Basic']}
                  selected={[filters.origin]}
                />
                {(active.length > 0 || filters.query || ownedOnly) && clearFilters}
              </div>
              <FilterRow
                label="Type"
                onSelect={(type) => updateFilters({ types: toggle(filters.types, type) })}
                options={TYPES}
                selected={filters.types}
              />
              <FilterRow
                label="Cost"
                onSelect={(cost) => updateFilters({ costs: toggle(filters.costs, cost) })}
                options={POOL_COSTS}
                selected={filters.costs}
              />
            </div>
          </div>
          {!results.length && (
            <p className="ob-notice bg-card" role="status">
              No cards match. Try another search
              {ownedOnly ? ` or turn off ${shared ? 'Shared collection only' : 'Owned only'}` : ''}.
            </p>
          )}
          <FilterResults
            as="ul"
            className="ob-surface divide-y overflow-clip p-0 [&_button]:scroll-mt-48 [&_button]:scroll-mb-24"
            label="Matching cards"
            results={results}
          >
            {results.slice(0, visible).map(({ card, owned }) => (
              <PoolRow
                card={card}
                count={counts[target].get(card.id) ?? 0}
                disabled={saving}
                full={target === 'sideboard' && sideCount >= MAX_SIDEBOARD}
                inDeck={counts.cards.has(card.id)}
                inMain={counts.cards.get(card.id) ?? 0}
                key={card.id}
                max={getMaxCopies(card, hero.id)}
                onChange={onChange}
                onOpen={openCard}
                onPeek={preview}
                owned={owned}
                shared={shared?.get(card.id)}
                target={target}
              />
            ))}
          </FilterResults>
          {visible < results.length && (
            <button
              className="ob-button"
              data-variant="secondary"
              onClick={loadMore}
              ref={observeMore}
              type="button"
            >
              Show more cards ({results.length - visible} remaining)
            </button>
          )}
          <CardPeek onDismiss={setPeek} peek={peek} pickingUp={!!selection} ref={pickup.trigger} />
          {selection && (
            <PoolDetails
              builder={builder}
              counts={{
                cards: counts.cards.get(selection.card.id) ?? 0,
                sideboard: counts.sideboard.get(selection.card.id) ?? 0,
              }}
              max={getMaxCopies(selection.card, hero.id)}
              onChange={onChange}
              onClose={() => {
                setSelection(null);
                setPeek(null);
              }}
              pickup={pickup.destination}
              selection={selection}
              sideCount={sideCount}
            />
          )}
        </>
      )}
    </section>
  );
}

const EMPTY_FILTERS: PoolFilters = { origin: '', query: '', types: [], costs: [] };

function FilterRow<T extends string | number>({
  label,
  onSelect,
  options,
  selected,
}: {
  label: string;
  onSelect: (value: T) => void;
  options: readonly T[];
  selected: T[];
}) {
  return (
    <div aria-label={label} className="flex items-baseline gap-2" role="group">
      <span className="w-12 shrink-0 text-sm font-medium text-muted-foreground">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <button
            aria-label={option === 'player_side_scheme' ? 'Player Side Scheme' : undefined}
            aria-pressed={selected.includes(option)}
            className="ob-button min-h-8 min-w-8 gap-1.5 px-2.5 py-1 text-sm pointer-coarse:min-h-11"
            data-variant="secondary"
            key={option}
            onClick={() => onSelect(option)}
            type="button"
          >
            {label === 'Origin' && option !== '' && <AspectMark aspect={String(option)} compact />}
            {typeof option === 'number'
              ? option === 5
                ? '5+'
                : option
              : option === 'player_side_scheme'
                ? 'PSS'
                : formatType(option) || 'All'}
          </button>
        ))}
      </div>
    </div>
  );
}

const PAGE = 60;

type Props = {
  builder: Pick<
    ReturnType<typeof useDeckBuilder>,
    'dispatch' | 'draft' | 'saving' | 'setTarget' | 'target'
  >;
  changePick: ReactNode;
  hero: Pick<HeroCard, 'id' | 'isMultiAspect'>;
  kit: BuilderCard[];
  onChange: (cardId: string, delta: 1 | -1, target: Target) => void;
  onStarter?: () => void;
  ownedPacks: ReadonlySet<string>;
  pool: BuilderCard[];
  shared?: ReadonlyMap<string, TeamCard>;
  tracking: boolean;
};

const TYPES = ['ally', 'event', 'player_side_scheme', 'support', 'upgrade', 'resource'];

function toggle<T>(values: T[], value: T) {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
}
