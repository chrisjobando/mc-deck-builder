<script lang="ts">
  import CardRowName from '@/components/cards/CardRowName.svelte';
  import CardTile from '@/components/cards/CardTile.svelte';
  import ResourcePips from '@/components/cards/ResourcePips.svelte';
  import { formatCost } from '@/lib/cardFormatting';

  import type { BuilderCard } from '@/lib/builder-data';
  let {
    card,
    copies,
    count,
    countLabel,
  }: {
    card: BuilderCard;
    copies?: BuilderCard[];
    count: number;
    countLabel?: 'deck' | 'sideboard' | 'extra set';
  } = $props();
</script>

<CardTile
  {card}
  class="flex min-h-12 items-center gap-3 rounded-none px-2 text-sm hover:bg-muted focus-visible:-outline-offset-2 sm:px-3 sm:text-base"
  {copies}
  {count}
  {countLabel}
>
  <span
    class="grid size-6 shrink-0 place-items-center rounded-full border bg-card text-xs font-bold tabular-nums empty:invisible"
  >
    {#if card.cost !== null}<span class="sr-only">Cost </span>{formatCost(card.cost)}{/if}
  </span>
  <span
    class="mc-pool-name relative isolate flex min-w-0 flex-1 items-center self-stretch py-2 font-semibold group-hover:text-ring"
    data-deck-card={card.id}
  >
    <CardRowName {card} />
  </span>
  <span class="flex shrink-0 items-center gap-0.5 text-sm"><ResourcePips {card} /></span><span
    class="min-w-6 text-right font-semibold tabular-nums"
  >
    ×{count}
  </span>
</CardTile>
