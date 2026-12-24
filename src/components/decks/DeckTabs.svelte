<script lang="ts">
  import { TabGroup } from '@chrisjobando/obando-ui/svelte';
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
</script>

{#snippet strategy()}
  {#if tab === 'guide'}
    <div class="mx-auto max-w-3xl rounded-2xl border bg-card p-4 sm:p-7">
      {#if deck.owner}
        <a
          class="mc-action mb-3"
          href={resolve(`/build?deck=${encodeURIComponent(deck.id)}&strategy=1`)}
        >
          <Pencil aria-hidden="true" class="size-4" /> Edit strategy
        </a>
      {/if}
      <StrategyGuide deck={guideDeck} guide={deck} />
    </div>
  {/if}
{/snippet}

{#if !hasStrategy(deck)}
  {@render children()}
{:else}
  <div class="space-y-4 [&>[role=tablist]]:max-w-xs">
    <TabGroup
      label="Deck view"
      tabs={[
        { value: 'list', label: 'Deck list', content: children },
        { value: 'guide', label: 'Strategy', content: strategy },
      ]}
      bind:value={tab}
    />
  </div>
{/if}
