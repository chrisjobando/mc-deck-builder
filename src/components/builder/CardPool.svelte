<script lang="ts">
  import { Button, Notice, RadioGroup, Switch } from '@chrisjobando/obando-ui/svelte';
  import { Layers, Search, SlidersHorizontal } from '@lucide/svelte';
  import { prefersReducedMotion } from 'svelte/motion';

  import CardPeek from '@/components/builder/CardPeek.svelte';
  import FilterRow from '@/components/builder/FilterRow.svelte';
  import PoolDetails from '@/components/builder/PoolDetails.svelte';
  import PoolRow from '@/components/builder/PoolRow.svelte';
  import AspectMark from '@/components/cards/AspectMark.svelte';
  import CardGrid from '@/components/cards/CardGrid.svelte';
  import { useCardPickup } from '@/components/cards/useCardPickup.svelte.ts';
  import AnimatedValue from '@/components/ui/AnimatedValue.svelte';
  import FilterResults from '@/components/ui/FilterResults.svelte';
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

  import type { Snippet } from 'svelte';

  import type { Peek } from '@/components/builder/CardPeek';
  import type { PoolSelection } from '@/components/builder/PoolDetails';
  import type { Target } from '@/components/builder/useDeckBuilder';
  import type { useDeckBuilder } from '@/components/builder/useDeckBuilder.svelte.ts';
  import type { BuilderCard } from '@/lib/builder-data';
  import type { PoolFilters } from '@/lib/cardPool';
  import type { HeroCard } from '@/lib/db';
  import type { TeamCard } from '@/lib/sessionBuild';
  const EMPTY_FILTERS: PoolFilters = { origin: '', query: '', types: [], costs: [] };
  const PAGE = 60;
  type Props = {
    builder: Pick<
      ReturnType<typeof useDeckBuilder>,
      'dispatch' | 'draft' | 'saving' | 'setTarget' | 'target'
    >;
    canMove: (card: BuilderCard, from: Target) => boolean;
    changePick: Snippet;
    copyLimit: (card: BuilderCard, target: Target, transfer?: boolean) => number;
    hero: Pick<HeroCard, 'id' | 'isMultiAspect'>;
    kit: BuilderCard[];
    onChange: (cardId: string, delta: 1 | -1, target: Target) => void;
    onMove: (card: BuilderCard, from: Target) => void;
    onStarter?: () => void;
    ownedOnly: boolean;
    ownedPacks: ReadonlySet<string>;
    pool: BuilderCard[];
    shared?: ReadonlyMap<string, TeamCard>;
    tracking: boolean;
  };
  const TYPES = ['ally', 'event', 'player_side_scheme', 'support', 'upgrade', 'resource'];
  function toggle<T>(values: T[], value: T) {
    return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
  }
  function filterReveal(_node: HTMLElement) {
    // Read the current expanded state when Svelte starts or reverses the transition.
    return () => ({
      duration: prefersReducedMotion.current ? 0 : expanded ? 170 : 100,
      css: (t: number) => `opacity:${0.7 + 0.3 * t};transform:translateY(${(1 - t) * -4}px)`,
    });
  }
  let {
    builder,
    changePick,
    canMove,
    copyLimit,
    hero,
    kit,
    onChange,
    onMove,
    onStarter,
    ownedPacks,
    ownedOnly = $bindable(),
    pool,
    shared,
    tracking,
  }: Props = $props();
  let { dispatch, draft, saving, setTarget, target } = $derived(builder);
  let filters = $state(EMPTY_FILTERS);
  function setFilters(value: typeof filters | ((current: typeof filters) => typeof filters)) {
    filters =
      typeof value === 'function'
        ? (value as (current: typeof filters) => typeof filters)(filters)
        : value;
  }
  const filterId = $props.id();
  let expanded = $state(false);
  function setExpanded(value: typeof expanded | ((current: typeof expanded) => typeof expanded)) {
    expanded =
      typeof value === 'function'
        ? (value as (current: typeof expanded) => typeof expanded)(expanded)
        : value;
  }
  function setOwnedOnly(
    value: typeof ownedOnly | ((current: typeof ownedOnly) => typeof ownedOnly)
  ) {
    ownedOnly =
      typeof value === 'function'
        ? (value as (current: typeof ownedOnly) => typeof ownedOnly)(ownedOnly)
        : value;
  }
  let peek = $state<Peek | null>(null);
  function setPeek(value: Peek | null | ((current: typeof peek) => typeof peek)) {
    peek =
      typeof value === 'function' ? (value as (current: typeof peek) => typeof peek)(peek) : value;
  }
  let selection = $state<PoolSelection | null>(null);
  function setSelection(
    value: PoolSelection | null | ((current: typeof selection) => typeof selection)
  ) {
    selection =
      typeof value === 'function'
        ? (value as (current: typeof selection) => typeof selection)(selection)
        : value;
  }
  let peekElement = $state<HTMLDivElement | null>(null);
  const pickup = useCardPickup({
    trigger: () => peekElement ?? selection?.trigger ?? null,
    returnTo: () => selection?.trigger,
    open: () => !!selection,
  });
  let visible = $state(PAGE);
  function setVisible(value: typeof visible | ((current: typeof visible) => typeof visible)) {
    visible =
      typeof value === 'function'
        ? (value as (current: typeof visible) => typeof visible)(visible)
        : value;
  }
  let active = $derived(
    [
      filters.origin,
      ...filters.types.map(formatType),
      ...filters.costs.map((cost) => `Cost ${cost === 5 ? '5+' : cost}`),
    ].filter(Boolean)
  );
  let limit = $derived(getMaxAspects(hero));
  let selected = $derived(draft.aspects);
  let ready = $derived(selected.length === limit);
  let available = $derived(new Set([...getAvailableAspects(ownedPacks), ...selected]));
  let sideCount = $derived(draft.sideboard.reduce((sum, entry) => sum + entry.quantity, 0));
  let counts = $derived({
    cards: new Map(draft.cards.map((entry) => [entry.cardId, entry.quantity])),
    sideboard: new Map(draft.sideboard.map((entry) => [entry.cardId, entry.quantity])),
  });
  let eligible = $derived.by(() => {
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
  });
  let results = $derived.by(() =>
    eligible.filter(
      ({ card, owned }) => (!ownedOnly || owned !== 0) && matchesPoolFilters(card, filters)
    )
  );
  const openCard = (card: BuilderCard, trigger: HTMLButtonElement) => {
    setPeek(null);
    setSelection({ card, trigger, drawer: window.matchMedia('(width < 64rem)').matches });
  };
  const preview = (next: Peek | null) => {
    if (
      !next ||
      window.matchMedia('(min-width: 64rem) and (hover: hover) and (pointer: fine)').matches
    )
      setPeek(next);
  };
  let countLabel = $derived(`${results.length} ${results.length === 1 ? 'card' : 'cards'}`);
  function updateFilters(next: Partial<PoolFilters>) {
    setFilters({ ...filters, ...next });
    setVisible(PAGE);
    setPeek(null);
  }
  const loadMore = () => setVisible((size) => size + PAGE);
  const observeMore = (button: HTMLButtonElement | null) => {
    if (!button || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) loadMore();
      },
      { rootMargin: '600px' }
    );
    observer.observe(button);
    return () => observer.disconnect();
  };
</script>

{#snippet clearFilters()}<button
    class="mc-action ml-auto shrink-0 justify-center min-w-11"
    onclick={() => {
      updateFilters(EMPTY_FILTERS);
      setOwnedOnly(false);
    }}
    type="button"
  >
    <span>
      Clear <span class={expanded ? '@max-sm:sr-only' : undefined}>filters</span>
    </span>
  </button>{/snippet}
{#snippet aspectOptions()}<fieldset class="min-w-0" data-pool-aspects disabled={saving}>
    <legend class="sr-only">Aspects</legend>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="font-semibold">
        {limit === 1 ? 'Choose an aspect' : `Choose ${limit} aspects`}&#32;
        <span class="text-sm font-normal text-muted-foreground">· Basic is included</span>
      </p>
      {@render changePick()}
      <div class="order-last flex w-full flex-wrap gap-2">
        {#each [...available] as aspect (aspect)}
          {const active = $derived(selected.includes(aspect))}
          <Button
            aria-pressed={active}
            class="gap-1.5 px-2 @xl:px-4"
            variant="secondary"
            disabled={!active && limit > 1 && selected.length >= limit}
            onclick={() => {
              dispatch({ type: 'aspect', aspect, limit });
              updateFilters({ origin: '' });
            }}
          >
            <AspectMark {aspect}></AspectMark>
            {aspect}
          </Button>{/each}
      </div>
      {#if !ready && onStarter}<button class="mc-action" onclick={onStarter} type="button">
          <Layers class="size-4"></Layers>
          Use starter deck
        </button>{/if}
    </div>
    {#if hero.id === WARLOCK_ID}<p class="mt-3 text-sm text-muted-foreground">
        <strong class="text-foreground">Avatar of Life:</strong> Use equal numbers of cards from all four
        aspects. You can add only one copy of each non-signature card, including Basic cards.
      </p>{/if}
  </fieldset>{/snippet}
<section aria-label="Card pool" class="@container min-w-0 space-y-3">
  {#if !ready}<div class="space-y-3">
      {@render aspectOptions()}
      <h2 class="text-xl font-semibold">Signature cards</h2>
      <p class="text-sm text-muted-foreground">
        These cards are already in your deck. Choose&#32;
        {limit === 1 ? 'an aspect' : `${limit} aspects`} to add more.
      </p>
      <CardGrid cards={kit} class="md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4" showSetQuantity
      ></CardGrid>
    </div>{:else}
    <div
      class="sticky top-16 z-10 flex flex-wrap items-center justify-between gap-2 bg-background py-1"
      data-pool-toolbar
    >
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 class="flex items-baseline gap-2 font-heading text-xl font-semibold">
          Card pool
          <span aria-live="polite" class="text-sm font-medium text-muted-foreground tabular-nums">
            {countLabel}
          </span>
        </h2>
        {@render changePick()}
      </div>
      <div class="flex items-center gap-2">
        <span class="text-sm text-muted-foreground">Add to</span>
        <RadioGroup
          label="Add cards to"
          name={`${filterId}-target`}
          aria-describedby={`${filterId}-capacity`}
          class="[&>legend]:sr-only"
          segmented
          bind:value={() => target, setTarget}
          options={[
            { value: 'cards', label: 'Deck' },
            { value: 'sideboard', label: 'Sideboard' },
          ]}
        />
        <span class="min-w-[5ch] text-sm tabular-nums" id={`${filterId}-capacity`}>
          <span class="sr-only">Sideboard </span><AnimatedValue value={sideCount} />/{MAX_SIDEBOARD}
        </span>
      </div>
    </div>
    <div class="space-y-2 [&_button]:scroll-mt-48 [&_input]:scroll-mt-48">
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
        <label class="ob-field relative block min-w-0 flex-1 basis-36">
          <Search
            aria-hidden="true"
            class="absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
          ></Search>
          <input
            aria-label="Search the card pool by name, trait or text"
            class="ob-control pl-10 placeholder:text-[0.8125rem] @xl:placeholder:text-base"
            oninput={(e) => updateFilters({ query: e.currentTarget.value })}
            placeholder="Search name, trait or text…"
            type="search"
            value={filters.query}
          />
        </label>
        <Button
          aria-controls={filterId}
          aria-expanded={expanded}
          class={cn('px-3', (expanded || active.length > 0) && 'border-ring text-ring')}
          onclick={() => setExpanded(!expanded)}
          variant="secondary"
        >
          <SlidersHorizontal aria-hidden="true" class="size-4" />
          {active.length ? `Filters (${active.length})` : 'Filters'}
        </Button>
        {#if tracking}
          <div class="flex min-h-11 @lg:ml-2">
            <Switch
              label={shared ? 'Shared collection only' : 'Owned only'}
              bind:checked={
                () => ownedOnly,
                (next: boolean) => {
                  setOwnedOnly(next);
                  setPeek(null);
                  setVisible(PAGE);
                }
              }
            />
          </div>
        {/if}
      </div>
      {#if !expanded && active.length > 0}<div
          class="flex flex-wrap items-center justify-between gap-x-3 text-sm"
        >
          <span class="text-muted-foreground">{active.join(' · ')}</span>
          {@render clearFilters()}
        </div>{/if}
      {#if expanded}<div
          class="space-y-2 rounded-lg border bg-card p-3"
          id={filterId}
          inert={!expanded}
          transition:filterReveal
        >
          <div class="flex items-center gap-2">
            <FilterRow
              label="Origin"
              onSelect={(origin) => updateFilters({ origin })}
              options={['', ...selected, 'Basic']}
              selected={[filters.origin]}
            ></FilterRow>
            {#if active.length > 0 || filters.query || ownedOnly}{@render clearFilters()}{/if}
          </div>
          <FilterRow
            label="Type"
            onSelect={(type) => updateFilters({ types: toggle(filters.types, type) })}
            options={TYPES}
            selected={filters.types}
          ></FilterRow>
          <FilterRow
            label="Cost"
            onSelect={(cost) => updateFilters({ costs: toggle(filters.costs, cost) })}
            options={POOL_COSTS}
            selected={filters.costs}
          ></FilterRow>
        </div>{/if}
    </div>
    {#if !results.length}<Notice kind="empty">
        No cards match. Try another search
        {ownedOnly ? ` or turn off ${shared ? 'Shared collection only' : 'Owned only'}` : ''}.
      </Notice>{/if}
    <FilterResults
      as="ul"
      class="ob-surface divide-y overflow-clip p-0 [&_button]:scroll-mt-48 [&_button]:scroll-mb-24"
      label="Matching cards"
      {results}
    >
      {#each results.slice(0, visible) as { card, owned } (card.id)}<PoolRow
          {card}
          count={counts[target].get(card.id) ?? 0}
          disabled={saving}
          full={target === 'sideboard' && sideCount >= MAX_SIDEBOARD}
          inDeck={counts.cards.has(card.id)}
          inMain={counts.cards.get(card.id) ?? 0}
          max={getMaxCopies(card, hero.id)}
          limit={copyLimit(card, target)}
          {onChange}
          onOpen={openCard}
          onPeek={preview}
          {owned}
          {ownedOnly}
          shared={shared?.get(card.id)}
          {target}
        ></PoolRow>{/each}
    </FilterResults>
    {#if visible < results.length}<Button
        variant="secondary"
        onclick={loadMore}
        {@attach observeMore}
      >
        Show more cards ({results.length - visible} remaining)
      </Button>{/if}
    <CardPeek
      onDismiss={setPeek}
      {peek}
      pickingUp={!!selection}
      onElement={(node) => {
        peekElement = node;
      }}
    ></CardPeek>
    {#if selection}<PoolDetails
        {canMove}
        {copyLimit}
        {builder}
        counts={{
          cards: counts.cards.get(selection.card.id) ?? 0,
          sideboard: counts.sideboard.get(selection.card.id) ?? 0,
        }}
        {onChange}
        {onMove}
        onClose={() => {
          setSelection(null);
          setPeek(null);
        }}
        pickup={pickup.destination}
        {selection}
        {sideCount}
      ></PoolDetails>{/if}
  {/if}
</section>
