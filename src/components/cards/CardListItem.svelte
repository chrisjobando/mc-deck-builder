<script module lang="ts">
  export type { CardListItemCard } from './types';
</script>

<script lang="ts">
  import { ArrowDownToLine, ArrowUpFromLine } from '@lucide/svelte';

  import CardRowName from '@/components/cards/CardRowName.svelte';
  import CardTile from '@/components/cards/CardTile.svelte';
  import QuantityControl from '@/components/cards/QuantityControl.svelte';
  import ResourcePips from '@/components/cards/ResourcePips.svelte';
  import { formatCost } from '@/lib/cardFormatting';
  import { cn } from '@/lib/utils';

  import type { CardListItemCard, PrintedResources } from './types';

  let {
    card,
    class: className,
    count,
    disabled,
    disableInc,
    move,
    onDec,
    onInc,
    resources,
  }: {
    card: CardListItemCard;
    class?: string;
    count: number;
    disabled?: boolean;
    disableInc?: boolean;
    move?: { disabled: boolean; onClick: () => void; to: 'deck' | 'sideboard' };
    onDec: (card: CardListItemCard) => void;
    onInc: (card: CardListItemCard) => void;
    resources?: PrintedResources;
  } = $props();
  const MoveIcon = $derived(move?.to === 'deck' ? ArrowUpFromLine : ArrowDownToLine);
  const moveLabel = $derived(move && `Move one copy of ${card.name} to ${move.to}`);
</script>

<div
  class={cn(
    'grid grid-cols-[minmax(0,1fr)_auto_auto] items-center hover:bg-muted focus-within:bg-muted',
    className
  )}
>
  <CardTile
    {card}
    class="flex min-h-10 items-center gap-1.5 pr-1 text-sm focus-visible:-outline-offset-2 pointer-coarse:min-h-11"
    {count}
    countLabel={move?.to === 'deck' ? 'sideboard' : 'deck'}
  >
    <span class="w-5 shrink-0 text-center text-xs font-semibold text-muted-foreground tabular-nums">
      {#if card.cost !== null}<span class="sr-only">Cost </span>{formatCost(card.cost)}{/if}
    </span>
    <span
      class="mc-pool-name relative isolate flex min-w-0 flex-1 items-center self-stretch font-semibold group-hover:text-ring"
      data-deck-card={card.id}
    >
      <CardRowName {card} compact />
    </span>
    {#if resources}<span
        class="flex shrink-0 items-center gap-0.5 text-xs leading-none text-muted-foreground"
      >
        <ResourcePips card={resources} />
      </span>{/if}
  </CardTile>
  <QuantityControl
    {count}
    {disabled}
    {disableInc}
    layout="deck"
    name={card.name}
    onDec={() => onDec(card)}
    onInc={() => onInc(card)}
  />
  {#if move}
    <button
      aria-label={moveLabel}
      class="grid size-8 place-items-center rounded-md text-muted-foreground enabled:hover:bg-secondary enabled:hover:text-ring disabled:opacity-40 pointer-coarse:size-11"
      disabled={disabled || move.disabled}
      onclick={move.onClick}
      title={moveLabel}
      type="button"
    >
      <MoveIcon aria-hidden="true" class="size-4" />
    </button>
  {/if}
</div>
