<script lang="ts">
  import CardTile from '@/components/cards/CardTile.svelte';
  import { groupHeroCopies } from '@/lib/heroSets';
  import { cn } from '@/lib/utils';

  import type { DeckCard } from '@/lib/db';

  import type { CardTileCard, PrintedResources } from './types';

  let {
    cards,
    class: className,
    showSetQuantity,
  }: {
    cards: (CardTileCard & PrintedResources & Pick<DeckCard, 'setType'>)[];
    class?: string;
    showSetQuantity?: boolean;
  } = $props();
  const stacks = $derived(showSetQuantity ? groupHeroCopies(cards) : cards.map((card) => [card]));
</script>

<div
  class={cn(
    'grid grid-cols-2 gap-5 pt-3 pr-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5',
    className
  )}
>
  {#each stacks as copies (copies[0].id)}
    <CardTile
      card={copies[0]}
      copies={showSetQuantity ? copies : undefined}
      showCaption
      {showSetQuantity}
    />
  {/each}
</div>
