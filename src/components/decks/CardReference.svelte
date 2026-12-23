<script lang="ts">
  import CardTile from '@/components/cards/CardTile.svelte';

  import type { GuideDeck } from '@/lib/deckStrategy';
  let {
    deck,
    id,
    label,
    replacement = false,
  }: { deck: GuideDeck; id: string; label?: string; replacement?: boolean } = $props();
  const card = $derived(deck.cardLookup.get(id));
  const missing = $derived(
    card &&
      !replacement &&
      card.heroId !== deck.hero?.id &&
      !deck.deck.some((entry) => card.allIds.includes(entry.cardId))
  );
</script>

{#if card}<CardTile
    {card}
    class="inline w-auto rounded-sm font-semibold text-ring underline decoration-ring/40 underline-offset-2 hover:decoration-ring"
    inline
  >
    {card.name}{#if missing}<span class="text-sm text-destructive"> (not in deck)</span>{/if}
  </CardTile>{:else}<span class="text-destructive">{label ?? id} (unavailable)</span>{/if}
