<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Button, Checkbox, Drawer, Dropdown, Switch } from '@chrisjobando/obando-ui/svelte';
  import { Columns2, Search, SlidersHorizontal, X } from '@lucide/svelte';
  import { tick } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';

  import CompareCards from '@/components/browse/CompareCards.svelte';
  import { defaultFilters } from '@/components/browse/filters';
  import PackChoices from '@/components/browse/PackChoices.svelte';
  import { useBrowse } from '@/components/browse/useBrowse.svelte.ts';
  import AspectMark from '@/components/cards/AspectMark.svelte';
  import CardTile from '@/components/cards/CardTile.svelte';
  import AnimatedValue from '@/components/ui/AnimatedValue.svelte';
  import { drawerInteractions } from '@/components/ui/dialogInteractions';
  import FilterResults from '@/components/ui/FilterResults.svelte';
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
  let openFilter = $state('');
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
  function focusFilter(panel: HTMLElement) {
    void tick().then(() => {
      if (panel.isConnected && !panel.closest('[inert]'))
        panel
          .querySelector<HTMLElement>('input:enabled, button:enabled')
          ?.focus({ preventScroll: true });
    });
  }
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
    {#each aspectOptions as aspect (aspect)}<Button
        aria-pressed={filters.aspects.has(aspect)}
        class="gap-2 px-3 @5xl:px-4"
        variant="secondary"
        onclick={() => browse.change({ aspects: toggle(filters.aspects, aspect) })}
      >
        <AspectMark {aspect} />{aspect}
      </Button>{/each}
  </div>
{/snippet}
{#snippet typeChoices()}
  <div class="grid">
    {#each typeOptions as type (type)}
      <Checkbox
        label={formatType(type)}
        checked={filters.types.has(type)}
        onchange={() => browse.change({ types: toggle(filters.types, type) })}
      />
    {/each}
  </div>
{/snippet}
{#snippet costChoices()}
  <div aria-label="Cost" class="flex flex-wrap gap-2" role="group">
    {#each COST_BUCKETS as bucket (bucket)}<Button
        aria-pressed={filters.costs.has(bucket)}
        class="min-w-11"
        variant="secondary"
        onclick={() => browse.change({ costs: toggle(filters.costs, bucket) })}
      >
        {bucket === 4 ? '4+' : bucket}
      </Button>{/each}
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
      <span
        aria-atomic="true"
        aria-live="polite"
        class="text-sm font-medium text-muted-foreground tabular-nums"
      >
        <AnimatedValue value={count} />
        {browse.pending ? 'general ' : ''}{browse.filtered.length === 1 ? 'card' : 'cards'}
      </span>
    </div>
    <Button
      aria-pressed={!!comparison}
      class="gap-2 text-sm sm:ml-auto"
      variant="secondary"
      onclick={() => (comparison = comparison ? null : [])}
    >
      <Columns2 aria-hidden="true" class="size-4" />{comparison ? 'Done comparing' : 'Compare'}
    </Button>
    <label class="flex shrink-0 items-center gap-3 text-sm font-medium">
      <span class="hidden text-muted-foreground sm:inline">Sort by</span><select
        {@attach selectionMotion}
        aria-label="Sort by"
        class="ob-control w-24 text-sm font-semibold sm:w-28"
        bind:value={() => filters.sort, (sort: string) => browse.change({ sort })}
      >
        <option value="name">Name</option><option value="cost">Cost</option>
      </select>
    </label>
  </header>
  <section
    aria-label="Card filters"
    class={cn('ob-surface mc-panel relative grid gap-4 p-3 sm:p-4', openFilter && 'z-50')}
  >
    <div class="flex items-center gap-3">
      <label class="ob-field relative block min-w-0 flex-1">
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
      <div
        class="hidden items-center gap-3 @2xl:flex"
        bind:clientWidth={
          null,
          (width) => {
            if (!width) openFilter = '';
          }
        }
      >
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
          <Dropdown
            label={caption}
            variant="secondary"
            bind:open={
              () => openFilter === label,
              (open: boolean) => {
                if (open) openFilter = label;
                else if (openFilter === label) openFilter = '';
              }
            }
          >
            {#snippet trigger()}
              <AnimatedValue
                value={caption}
                class={cn(
                  'min-w-16 text-left tabular-nums',
                  label === 'Packs' && 'min-w-20',
                  selected && 'text-ring'
                )}
              />
            {/snippet}
            <div {@attach openFilter === label && focusFilter}>
              {#if label === 'Type'}{@render typeChoices()}{:else if label === 'Cost'}{@render costChoices()}{:else}{@render packChoices()}{/if}
            </div>
          </Dropdown>
        {/each}
      </div>
      <Button
        class="w-26 shrink-0 gap-1 px-1.5 text-sm tabular-nums @2xl:hidden"
        variant="secondary"
        onclick={() => (drawer = true)}
      >
        <SlidersHorizontal aria-hidden="true" class="size-4" />Filters{active > 0
          ? ` (${active})`
          : ''}
      </Button>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 [&>label]:shrink-0">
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
      {#if owned.size > 0}
        <Switch
          label="Owned only"
          bind:checked={
            () => filters.ownedOnly, (ownedOnly: boolean) => browse.change({ ownedOnly })
          }
        />
      {/if}
      <Switch
        label="Include hero cards"
        bind:checked={
          () => filters.includeHeroes, (includeHeroes: boolean) => browse.change({ includeHeroes })
        }
      />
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
          {#snippet action()}{#if comparison}<Button
                aria-label={`Compare ${card.name}`}
                aria-pressed={selected}
                class="mt-1 w-full px-1 text-sm"
                variant="secondary"
                disabled={!selected && comparison.length === 2}
                onclick={() => {
                  if (comparison)
                    comparison = selected
                      ? comparison.filter((chosen) => chosen.id !== card.id)
                      : [...comparison, card];
                }}
              >
                {selected ? 'Selected' : 'Compare'}
              </Button>{/if}{/snippet}
        </CardTile>
      {/each}
    </FilterResults>
    <span class="sr-only" role="status">{browse.range}</span>
  </div>
  {#if browse.visible < browse.filtered.length}<div class="flex justify-center pb-12">
      <Button
        disabled={browse.pending && !browse.failed}
        onclick={(event) => browse.append(event.detail === 0)}
        type="button"
      >
        Load more ({browse.filtered.length - browse.visible} remaining)
      </Button>
    </div>{/if}
</div>
<Drawer bind:open={drawer} title="Filters">
  <div
    class="mc-sheet min-h-0 space-y-5 overflow-y-auto overscroll-contain p-4"
    {@attach drawerInteractions}
  >
    <fieldset><legend class="mb-2 font-semibold">Aspect</legend>{@render aspectChoices()}</fieldset>
    <fieldset><legend class="mb-2 font-semibold">Cost</legend>{@render costChoices()}</fieldset>
    <fieldset><legend class="mb-1 font-semibold">Type</legend>{@render typeChoices()}</fieldset>
    <fieldset class="min-w-0">
      <legend class="mb-2 font-semibold">Packs</legend>{@render packChoices()}
    </fieldset>
  </div>
  <div
    class="flex shrink-0 items-center justify-between gap-3 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
  >
    {@render resetButton()}
    <Button onclick={() => (drawer = false)} type="button">
      Show {count}
      {browse.pending ? 'general ' : ''}{browse.filtered.length === 1 ? 'card' : 'cards'}
    </Button>
  </div>
</Drawer>
