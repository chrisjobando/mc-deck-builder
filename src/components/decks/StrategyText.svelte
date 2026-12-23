<script lang="ts">
  import CardReference from '@/components/decks/CardReference.svelte';
  import { strategyParts } from '@/components/decks/strategyText';

  import type { StrategyMention } from '@/components/decks/strategyText';
  import type { GuideDeck } from '@/lib/deckStrategy';
  let { deck, text }: { deck: GuideDeck; text: string } = $props();
  const parts = $derived(strategyParts(text));
</script>

{#snippet mentions(items: StrategyMention[])}
  {#each items as item, index (index)}{#if typeof item === 'string'}{item}{:else}<CardReference
        {deck}
        id={item.id}
        label={item.label}
      />{/if}{/each}
{/snippet}
{#if text.trim()}<p class="whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]">
    {#each parts as part, index (index)}{#if part.emphasis === 'strong'}<strong>
          {@render mentions(part.mentions)}
        </strong>{:else if part.emphasis === 'em'}<em>
          {@render mentions(part.mentions)}
        </em>{:else}{@render mentions(part.mentions)}{/if}{/each}
  </p>{/if}
