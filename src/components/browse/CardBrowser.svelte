<script lang="ts">
  import { Drawer } from '@chrisjobando/obando-ui/svelte';
  import { ChevronDown, Columns2, Search, SlidersHorizontal, X } from '@lucide/svelte';
  import { SvelteSet } from 'svelte/reactivity';

  import CompareCards from '@/components/browse/CompareCards.svelte';
  import { defaultFilters } from '@/components/browse/filters';
  import PackChoices from '@/components/browse/PackChoices.svelte';
  import { useBrowse } from '@/components/browse/useBrowse.svelte.ts';
  import AspectMark from '@/components/cards/AspectMark.svelte';
  import CardTile from '@/components/cards/CardTile.svelte';
  import { dialogLayout } from '@/components/decks/dialogLayout';
  import FilterResults from '@/components/ui/FilterResults.svelte';
  import Popover from '@/components/ui/Popover.svelte';
  import { COST_BUCKETS, displayAspect, formatType } from '@/lib/cardFormatting';
  import { cn } from '@/lib/utils';

  import type { BrowseCard } from '@/lib/builder-data';

  const ASPECT_ORDER = ['Aggression', 'Justice', 'Leadership', 'Protection', 'Pool', 'Basic'];
  let {
    cards,
    heroPacks,
    heroTypes,
    ownedPackNames,
  }: { cards: BrowseCard[]; heroPacks: string[]; heroTypes: string[]; ownedPackNames: string[] } =
    $props();
  let comparison = $state<BrowseCard[] | null>(null);
  let drawer = $state(false);
  let packReset = $state(0);
  const owned = $derived(new Set(ownedPackNames));
  const browse = useBrowse(
    () => cards,
    () => owned
  );
  const filters = $derived(browse.filters);
  const aspectOptions = $derived(
    ASPECT_ORDER.filter((a) => cards.some((card) => displayAspect(card) === a))
  );
  const typeOptions = $derived(
    [
      ...new Set([
        ...cards.map((card) => card.type),
        ...(filters.includeHeroes ? (browse.heroes?.map((card) => card.type) ?? heroTypes) : []),
        ...filters.types,
      ]),
    ].sort()
  );
  const packOptions = $derived(
    [
      ...new Set([
        ...cards.flatMap((card) => card.packs),
        ...(browse.heroes?.flatMap((card) => card.packs) ?? heroPacks),
        ...filters.packs,
      ]),
    ].sort()
  );
  const count = $derived(browse.filtered.length.toLocaleString('en-US'));
  const active = $derived(
    filters.aspects.size + filters.types.size + filters.costs.size + filters.packs.size
  );
  const showReset = $derived(
    browse.filtered.length > 0 &&
      (active > 0 || !!filters.search || filters.includeHeroes || filters.ownedOnly)
  );
  function reset() {
    browse.change({ ...defaultFilters(), sort: filters.sort });
    packReset += 1;
  }
  function toggle<T>(values: Set<T>, value: T) {
    const next = new SvelteSet(values);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    return next;
  }
</script>

{#snippet aspectChoices()}
  <div aria-label="Aspect" class="flex flex-wrap gap-2" role="group">
    {#each aspectOptions as aspect (aspect)}<button
        aria-pressed={filters.aspects.has(aspect)}
        class="ob-button gap-2 px-3 @5xl:px-4"
        data-variant="secondary"
        onclick={() => browse.change({ aspects: toggle(filters.aspects, aspect) })}
        type="button"
      >
        <AspectMark {aspect} />{aspect}
      </button>{/each}
  </div>
{/snippet}
{#snippet typeChoices()}
  <div class="grid">
    {#each typeOptions as type (type)}<label class="ob-choice">
        <input
          checked={filters.types.has(type)}
          onchange={() => browse.change({ types: toggle(filters.types, type) })}
          type="checkbox"
        />{formatType(type)}
      </label>{/each}
  </div>
{/snippet}
{#snippet costChoices()}
  <div aria-label="Cost" class="flex flex-wrap gap-2" role="group">
    {#each COST_BUCKETS as bucket (bucket)}<button
        aria-pressed={filters.costs.has(bucket)}
        class="ob-button min-w-11"
        data-variant="secondary"
        onclick={() => browse.change({ costs: toggle(filters.costs, bucket) })}
        type="button"
      >
        {bucket === 4 ? '4+' : bucket}
      </button>{/each}
  </div>
{/snippet}
{#snippet packChoices()}
  {#key packReset}<PackChoices
      onChange={(packs) => browse.change({ packs })}
      options={packOptions}
      selected={filters.packs}
    />{/key}
{/snippet}
{#snippet resetButton()}<button class="mc-action" onclick={reset} type="button">
    <X aria-hidden="true" class="size-4" /> Reset
  </button>{/snippet}
<div class="@container space-y-5 sm:space-y-6">
  <header class="flex flex-wrap items-center justify-between gap-2">
    <div class="flex min-w-0 flex-col gap-x-4 max-sm:basis-full sm:flex-row sm:items-baseline">
      <h1 class="text-[1.625rem] leading-tight font-bold tracking-tight sm:text-4xl">
        Browse cards
      </h1>
      <span aria-live="polite" class="text-sm font-medium text-muted-foreground tabular-nums">
        {count}
        {browse.pending ? 'general ' : ''}{browse.filtered.length === 1 ? 'card' : 'cards'}
      </span>
    </div>
    <button
      aria-pressed={!!comparison}
      class="ob-button gap-2 text-sm sm:ml-auto"
      data-variant="secondary"
      onclick={() => (comparison = comparison ? null : [])}
      type="button"
    >
      <Columns2 aria-hidden="true" class="size-4" />{comparison ? 'Done comparing' : 'Compare'}
    </button>
    <label class="flex shrink-0 items-center gap-3 text-sm font-medium">
      <span class="hidden text-muted-foreground sm:inline">Sort by</span><select
        aria-label="Sort by"
        class="ob-control w-24 text-sm font-semibold sm:w-28"
        onchange={(event) => browse.change({ sort: event.currentTarget.value })}
        value={filters.sort}
      >
        <option value="name">Name</option><option value="cost">Cost</option>
      </select>
    </label>
  </header>
  <section aria-label="Card filters" class="ob-surface mc-panel grid gap-4 p-3 sm:p-4">
    <div class="flex items-center gap-3">
      <label class="relative min-w-0 flex-1">
        <Search
          aria-hidden="true"
          class="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
        /><input
          aria-label="Search cards by name, trait or text"
          class="ob-control pl-10 placeholder:text-muted-foreground"
          oninput={(event) => browse.change({ search: event.currentTarget.value })}
          placeholder="Search"
          type="search"
          value={filters.search}
        />
      </label>
      <div class="hidden items-center gap-3 @2xl:flex">
        {#each ['Type', 'Cost', 'Packs'] as label (label)}
          {const selected = $derived(
            label === 'Type'
              ? filters.types.size
              : label === 'Cost'
                ? filters.costs.size
                : filters.packs.size
          )}
          {const caption = $derived(
            selected ? `${label} (${selected})` : label === 'Packs' ? 'All packs' : label
          )}
          <Popover
            align={label === 'Packs' ? 'end' : 'start'}
            label={caption}
            triggerClass={cn(
              'w-28 shrink-0 justify-between gap-1 px-3 tabular-nums',
              label === 'Packs' && 'w-32',
              selected > 0 && 'border-ring bg-secondary text-ring'
            )}
            class={cn('max-h-[70dvh] overflow-auto', label === 'Packs' ? 'w-80' : 'w-max min-w-52')}
          >
            {#snippet trigger()}<span>{caption}</span><ChevronDown
                aria-hidden="true"
                class="size-4"
              />{/snippet}
            {#if label === 'Type'}{@render typeChoices()}{:else if label === 'Cost'}{@render costChoices()}{:else}{@render packChoices()}{/if}
          </Popover>
        {/each}
      </div>
      <button
        class="ob-button w-26 shrink-0 gap-1 px-1.5 text-sm tabular-nums @2xl:hidden"
        data-variant="secondary"
        onclick={() => (drawer = true)}
        type="button"
      >
        <SlidersHorizontal aria-hidden="true" class="size-4" />Filters{active > 0
          ? ` (${active})`
          : ''}
      </button>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <div class="hidden min-w-0 @2xl:block">{@render aspectChoices()}</div>
      <div
        class={cn(
          'shrink-0 @2xl:ml-auto',
          !showReset && 'invisible',
          owned.size > 0 && 'hidden @2xl:block'
        )}
      >
        {@render resetButton()}
      </div>
      {#if owned.size > 0}<label class="ob-choice shrink-0">
          <input
            checked={filters.ownedOnly}
            onchange={(event) => browse.change({ ownedOnly: event.currentTarget.checked })}
            role="switch"
            type="checkbox"
          />Owned only
        </label>{/if}
      <label class="ob-choice shrink-0">
        <input
          checked={filters.includeHeroes}
          onchange={(event) => browse.change({ includeHeroes: event.currentTarget.checked })}
          role="switch"
          type="checkbox"
        />Include hero cards
      </label>
    </div>
  </section>
  {#if browse.pending}{#if browse.failed}<div class="ob-notice" data-kind="error" role="alert">
        Hero cards couldn’t load. General cards are still available.<button
          class="mc-action"
          onclick={browse.retry}
          type="button"
        >
          Retry
        </button>
      </div>{:else}<p class="text-sm text-muted-foreground" role="status">
        Loading hero cards…
      </p>{/if}{/if}
  {#if comparison}<CompareCards
      cards={comparison}
      onChange={(cards) => (comparison = cards)}
    />{/if}
  {#if !browse.pending && browse.filtered.length === 0}<div
      class="ob-notice bg-card"
      data-kind="empty"
    >
      <p class="font-semibold" role="status">No cards match your search and filters.</p>
      {@render resetButton()}
    </div>{/if}
  <div bind:this={browse.grid}>
    <FilterResults
      results={browse.filtered}
      class="grid grid-cols-2 gap-5 pt-3 pr-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
    >
      {#each browse.filtered.slice(0, browse.visible) as copies (copies[0].id)}
        {const card = $derived(copies[0])}{const selected = $derived(
          comparison?.some((chosen) => chosen.id === card.id)
        )}
        <CardTile
          {card}
          {copies}
          ownedPackNames={owned}
          packs={card.packs.map((name) => ({
            name,
            quantity: card.quantitiesByPack?.[name] ?? copies.length,
          }))}
          selectedPacks={filters.packs}
          showCaption
          showSetQuantity
        >
          {#snippet action()}{#if comparison}<button
                aria-label={`Compare ${card.name}`}
                aria-pressed={selected}
                class="ob-button mt-1 w-full px-1 text-sm"
                data-variant="secondary"
                disabled={!selected && comparison.length === 2}
                onclick={() => {
                  if (comparison)
                    comparison = selected
                      ? comparison.filter((chosen) => chosen.id !== card.id)
                      : [...comparison, card];
                }}
                type="button"
              >
                {selected ? 'Selected' : 'Compare'}
              </button>{/if}{/snippet}
        </CardTile>
      {/each}
    </FilterResults>
    <span class="sr-only" role="status">{browse.range}</span>
  </div>
  {#if browse.visible < browse.filtered.length}<div class="flex justify-center pb-12">
      <button
        class="ob-button"
        disabled={browse.pending && !browse.failed}
        onclick={(event) => browse.append(event.detail === 0)}
        type="button"
      >
        <span>Load more ({browse.filtered.length - browse.visible} remaining)</span>
      </button>
    </div>{/if}
</div>
<Drawer bind:open={drawer} title="Filters">
  <div
    class="max-h-[calc(90dvh-12rem)] space-y-5 overflow-y-auto overscroll-contain p-4"
    {@attach dialogLayout({ bottom: true })}
  >
    <fieldset><legend class="mb-2 font-semibold">Aspect</legend>{@render aspectChoices()}</fieldset>
    <fieldset><legend class="mb-2 font-semibold">Cost</legend>{@render costChoices()}</fieldset>
    <fieldset><legend class="mb-1 font-semibold">Type</legend>{@render typeChoices()}</fieldset>
    <fieldset class="min-w-0">
      <legend class="mb-2 font-semibold">Packs</legend>{@render packChoices()}
    </fieldset>
  </div>
  <div
    class="flex items-center justify-between gap-3 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
  >
    {@render resetButton()}<button class="ob-button" onclick={() => (drawer = false)} type="button">
      Show {count}
      {browse.pending ? 'general ' : ''}{browse.filtered.length === 1 ? 'card' : 'cards'}
    </button>
  </div>
</Drawer>
