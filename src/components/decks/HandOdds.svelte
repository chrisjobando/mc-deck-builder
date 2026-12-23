<script lang="ts">
  import { strategyOdds } from '@/lib/deckStrategy';
  import { percentage } from '@/lib/openingHand';

  import type { GuideDeck } from '@/lib/deckStrategy';
  let { deck, ids, mode }: { deck: GuideDeck; ids: string[]; mode: 'all' | 'any' } = $props();
  const chance = $derived(strategyOdds(deck, ids, mode));
</script>

<span class="block text-sm text-muted-foreground">
  {#if chance === null}Opening odds unavailable{:else}<strong class="text-foreground tabular-nums">
      {percentage(chance)}
    </strong>{mode === 'any'
      ? ' to open with at least one priority'
      : ' to open with all combo cards'}{/if}
</span>
