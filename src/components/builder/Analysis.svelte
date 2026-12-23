<script lang="ts">
  import { Button } from '@chrisjobando/obando-ui/svelte';
  import { Check, Shuffle, Star } from '@lucide/svelte';
  import { untrack } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';

  import { highlightChanges } from '@/components/builder/deckAnalysis';
  import DrawOdds from '@/components/builder/DrawOdds.svelte';
  import CardImage from '@/components/cards/CardImage.svelte';
  import ResourcePips from '@/components/cards/ResourcePips.svelte';
  import { formatCost } from '@/lib/cardFormatting';
  import { handResources, mulligan, shuffle } from '@/lib/openingHand';
  import { cn } from '@/lib/utils';

  import type { BuilderCard } from '@/lib/builder-data';

  function toggle<T>(values: Set<T>, item: T) {
    const next = new SvelteSet(values);
    if (next.has(item)) next.delete(item);
    else next.add(item);
    return next;
  }
  let {
    pile,
    priorities,
    size,
  }: {
    pile: BuilderCard[];
    priorities: string[];
    size: number;
  } = $props();
  let view = $state<'initial' | 'hand' | 'odds'>('initial');
  function setView(value: 'initial' | 'hand' | 'odds' | ((current: typeof view) => typeof view)) {
    view =
      typeof value === 'function' ? (value as (current: typeof view) => typeof view)(view) : value;
  }
  let odds = $derived(view === 'odds');
  let order = $state(untrack(() => shuffle(pile)));
  function setOrder(value: typeof order | ((current: typeof order) => typeof order)) {
    order =
      typeof value === 'function'
        ? (value as (current: typeof order) => typeof order)(order)
        : value;
  }
  const selected = new SvelteSet<number>();
  function setSelected(value: ReadonlySet<number>) {
    const next = [...value];
    selected.clear();
    for (const index of next) selected.add(index);
  }
  let redrawn = $state(false);
  function setRedrawn(value: typeof redrawn | ((current: typeof redrawn) => typeof redrawn)) {
    redrawn =
      typeof value === 'function'
        ? (value as (current: typeof redrawn) => typeof redrawn)(redrawn)
        : value;
  }
  const slots = { current: null as HTMLDivElement | null };
  let hand = $derived(redrawn ? mulligan(order, size, selected) : order.slice(0, size));
  let { covered, icons, priced } = $derived(handResources(hand));
  let tooMany = $derived(size + selected.size > pile.length);
  $effect(() => {
    void [redrawn];
    return untrack(() => {
      if (redrawn && slots.current)
        return highlightChanges(Array.from(slots.current.querySelectorAll('[data-redrawn]')));
    });
  });
  function deal() {
    setOrder(shuffle(pile));
    setSelected(new SvelteSet());
    setRedrawn(false);
  }
</script>

<div class="space-y-1">
  <h2 class="min-h-11">Deck analysis</h2>
  <p>
    {pile.length} cards · {size}-card alter-ego hand. No sideboard or setup effects.
  </p>
</div>
<div
  aria-label="Analysis view"
  class="mc-segments grid grid-cols-2 [&>button]:min-h-11 [&>button]:px-1"
  role="group"
>
  <button aria-pressed={!odds} onclick={() => odds && setView('hand')} type="button">
    Opening hand
  </button>
  <button aria-pressed={odds} onclick={() => setView('odds')} type="button"> Draw odds </button>
</div>
<div class="min-h-32 overflow-y-auto overscroll-contain p-1.5" hidden={odds}>
  <p class="mb-3 text-sm text-muted-foreground" role="status">
    {redrawn
      ? `Replaced ${selected.size} of ${size}. Draw a new hand to try again.`
      : tooMany
        ? `Only ${pile.length - size} cards remain. Select fewer cards.`
        : 'Select cards to replace. One mulligan per hand.'}
    {#if priorities.length > 0}
      Stars mark the author’s mulligan priorities.{/if}
    {#if redrawn}<span class="sr-only">
        New cards:&#32;
        {hand
          .filter((_, index) => selected.has(index))
          .map((card) => card.name)
          .join(', ')}
        .
      </span>{/if}
  </p>
  <div
    class="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(5.25rem,1fr))] sm:items-start sm:gap-3"
    {@attach (node) => {
      slots.current = node;
      return () => {
        slots.current = null;
      };
    }}
  >
    {#each hand as card, index (index)}
      {const marked = $derived(selected.has(index))}
      <button
        aria-pressed={redrawn ? undefined : marked}
        class={cn(
          'min-w-0 rounded-lg text-left enabled:hover:text-ring max-sm:flex max-sm:items-center max-sm:gap-2 max-sm:border max-sm:p-1.5',
          marked && 'max-sm:border-ring max-sm:bg-secondary'
        )}
        data-redrawn={(marked && redrawn) || undefined}
        disabled={redrawn}
        onclick={() => setSelected(toggle(selected, index))}
        type="button"
      >
        <div
          aria-hidden="true"
          class={cn(
            'relative w-[32%] shrink-0 rounded-lg sm:w-full',
            marked && 'sm:ring-2 sm:ring-ring sm:ring-offset-2 sm:ring-offset-card'
          )}
        >
          <CardImage {card} compact loading="eager"></CardImage>
          {#if marked}<span
              class="absolute inset-x-0 bottom-0 hidden items-center justify-center gap-1 rounded-b-lg bg-primary py-1 text-xs font-bold text-primary-foreground sm:flex"
            >
              <Check aria-hidden="true" class="size-3"></Check>
              {redrawn ? 'New' : 'Replace'}
            </span>{/if}
        </div>
        <span class="block min-w-0 sm:mt-2">
          <span class="sr-only">{index + 1}. </span>
          <span class="block text-sm font-semibold leading-tight [overflow-wrap:anywhere]">
            {#if priorities.includes(card.name)}
              <Star aria-hidden="true" class="mr-1 inline size-4 fill-current text-ring"></Star>
              <span class="sr-only">Mulligan priority: </span>
            {/if}
            {card.name}
          </span>
          <span class="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
            {#if card.cost !== null}<span>Cost {formatCost(card.cost)}</span>{/if}
            <ResourcePips {card}></ResourcePips>
          </span>
          {#if marked}<span class="block text-xs font-bold text-ring sm:sr-only">
              {redrawn ? 'New' : 'Replace'}
            </span>{/if}
        </span>
      </button>{/each}
  </div>
  <div class="mt-4 border-t pt-3 text-sm">
    <p aria-live="polite" class="font-semibold tabular-nums">
      {icons} printed resources{#if priced > 0}{` · ${covered} of ${priced} costs covered`}{/if}
    </p>
    <p class="text-muted-foreground">
      Each cost uses only the other cards’ icons. Ignores abilities and payment restrictions.
    </p>
  </div>
</div>
<div class="flex flex-wrap justify-between gap-2 max-sm:[&>button]:px-2" hidden={odds}>
  <Button onclick={deal} variant="secondary">
    <Shuffle aria-hidden="true" class="size-4"></Shuffle> New hand
  </Button>
  <Button disabled={redrawn || !selected.size || tooMany} onclick={() => setRedrawn(true)}>
    {redrawn ? 'Mulligan used' : `Mulligan (${selected.size})`}
  </Button>
</div>
<div class="flex min-h-0 flex-col gap-3 text-sm" hidden={!odds}>
  {#if view !== 'initial'}<DrawOdds {pile} {size}></DrawOdds>{/if}
</div>
