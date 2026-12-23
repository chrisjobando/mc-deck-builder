<script module lang="ts">
  export type { CardTextOnlyCard } from './types';
</script>

<script lang="ts">
  import AspectChip from '@/components/cards/AspectChip.svelte';
  import CardStats from '@/components/cards/CardStats.svelte';
  import TypeChip from '@/components/cards/TypeChip.svelte';
  import { displayAspect, formatCardText, formatCost, formatTraits } from '@/lib/cardFormatting';
  import { cn } from '@/lib/utils';

  import type { CardTextOnlyCard } from './types';

  let {
    card,
    class: className,
    compact = false,
  }: {
    card: CardTextOnlyCard;
    class?: string;
    compact?: boolean;
  } = $props();
  const aspect = $derived(displayAspect(card));
  const traits = $derived(formatTraits(card.traits));
  const formattedText = $derived(card.text ? formatCardText(card.text) : '');
</script>

<div
  class={cn(
    'relative flex aspect-[5/7] flex-col gap-2 overflow-hidden rounded-lg border-2 bg-card text-card-foreground',
    compact ? 'p-2.5' : 'p-3',
    className
  )}
  style:border-color={`var(--color-aspect-${aspect.toLowerCase()}, var(--color-aspect-basic))`}
>
  {#if !compact}
    <div class="flex flex-wrap items-center gap-1.5">
      <AspectChip {aspect} size="xs" /><TypeChip size="xs" type={card.type} />
    </div>
  {/if}
  <div class="flex items-start gap-2">
    {#if card.cost != null}
      <div
        class={cn(
          'flex flex-shrink-0 items-center justify-center rounded-full bg-background font-mono font-bold',
          compact ? 'size-8 text-base' : 'size-7 text-sm'
        )}
      >
        {formatCost(card.cost)}
      </div>
    {/if}
    <div class="min-w-0 flex-1">
      <div
        class={cn(
          'break-words font-heading font-semibold leading-tight',
          compact ? 'text-base' : 'text-sm'
        )}
      >
        {#if card.isUnique}<span aria-label="Unique">◇ </span>{/if}{card.name}
      </div>
      {#if !compact && traits.length}
        <div class="mt-0.5 italic text-[11px] text-muted-foreground">{traits.join(' · ')}</div>
      {/if}
    </div>
  </div>
  {#if compact}
    <div class="flex flex-wrap gap-1.5 border-t pt-2">
      <AspectChip {aspect} size="xs" /><TypeChip size="xs" type={card.type} /><CardStats
        {card}
        compact
      />
    </div>
  {/if}
  {#if formattedText}
    <!-- eslint-disable-next-line svelte/no-at-html-tags -- Card rules markup uses formatCardText. -->
    <div class="line-clamp-6 text-xs leading-relaxed text-foreground">{@html formattedText}</div>
  {/if}
</div>
