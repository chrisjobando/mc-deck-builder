<script lang="ts">
  import { Pencil } from '@lucide/svelte';

  import StrategyGuide from '@/components/decks/StrategyGuide.svelte';
  import { hasStrategy } from '@/lib/deckStrategy';

  import type { Snippet } from 'svelte';

  import type { loadDeckView } from '@/lib/builder-data';
  import type { GuideDeck } from '@/lib/deckStrategy';

  import { resolve } from '$app/paths';
  let {
    children,
    deck,
    guideDeck,
  }: {
    children: Snippet;
    deck: NonNullable<Awaited<ReturnType<typeof loadDeckView>>>;
    guideDeck: GuideDeck;
  } = $props();
  let tab = $state('list');
  const tabsId = $props.id();
  function navigate(event: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    tab =
      event.key === 'Home'
        ? 'list'
        : event.key === 'End'
          ? 'guide'
          : tab === 'list'
            ? 'guide'
            : 'list';
    document.getElementById(`${tabsId}-${tab}`)?.focus();
  }
</script>

{#if !hasStrategy(deck)}{@render children()}
{:else}
  <div class="space-y-4">
    <div aria-label="Deck view" class="flex gap-5 border-b" role="tablist">
      {#each [['list', 'Deck list'], ['guide', 'Strategy']] as [value, label] (value)}
        <button
          aria-controls={`${tabsId}-${value}-panel`}
          aria-selected={tab === value}
          class="min-h-11 border-b-2 border-transparent px-2 font-semibold text-muted-foreground hover:text-ring data-[state=active]:border-ring data-[state=active]:text-ring"
          data-state={tab === value ? 'active' : 'inactive'}
          id={`${tabsId}-${value}`}
          onclick={() => (tab = value)}
          onkeydown={navigate}
          role="tab"
          tabindex={tab === value ? 0 : -1}
          type="button"
        >
          {label}
        </button>
      {/each}
    </div>
    <div
      aria-labelledby={`${tabsId}-list`}
      hidden={tab !== 'list'}
      id={`${tabsId}-list-panel`}
      role="tabpanel"
      tabindex="0"
    >
      {@render children()}
    </div>
    {#if tab === 'guide'}<div
        aria-labelledby={`${tabsId}-guide`}
        class="mx-auto max-w-3xl rounded-2xl border bg-card p-4 sm:p-7"
        id={`${tabsId}-guide-panel`}
        role="tabpanel"
        tabindex="0"
      >
        {#if deck.owner}<a
            class="mc-action mb-3"
            href={resolve(`/build?deck=${encodeURIComponent(deck.id)}&strategy=1`)}
          >
            <Pencil aria-hidden="true" class="size-4" /> Edit strategy
          </a>{/if}<StrategyGuide deck={guideDeck} guide={deck} />
      </div>{/if}
  </div>
{/if}
