<script lang="ts">
  import AspectChip from '@/components/cards/AspectChip.svelte';
  import CardImage from '@/components/cards/CardImage.svelte';
  import CardStats from '@/components/cards/CardStats.svelte';
  import TypeChip from '@/components/cards/TypeChip.svelte';
  import { displayAspect, formatCardText, formatCost, formatTraits } from '@/lib/cardFormatting';
  import { cn } from '@/lib/utils';

  import type { Snippet } from 'svelte';

  import type { CardTileCard } from './types';

  let {
    card,
    children,
    count,
    countLabel = 'deck',
    stacked,
  }: {
    card: CardTileCard;
    children?: Snippet;
    count?: number;
    countLabel?: 'deck' | 'sideboard' | 'extra set';
    stacked?: boolean;
  } = $props();
  const landscape = $derived(card.type === 'player_side_scheme');
  const traits = $derived(formatTraits(card.traits));
</script>

<div class="flex flex-wrap items-center gap-1.5">
  <AspectChip aspect={displayAspect(card)} size="xs" /><TypeChip size="xs" type={card.type} />
  {#if card.cost !== null}<span class="font-mono text-xs text-muted-foreground">
      Cost {formatCost(card.cost)}
    </span>{/if}
  {#if card.isUnique}<span class="mc-badge" data-size="xs">Unique</span>{/if}
  {#if landscape}<CardStats {card} />{/if}
  {#if count}<span class="mc-count">×{count} in {countLabel}</span>{/if}
</div>
<div class={cn('grid gap-4', !landscape && !stacked && 'sm:grid-cols-[1fr_1.4fr]')}>
  <div class={cn('mx-auto w-full space-y-3', !landscape && 'max-w-64')}>
    <CardImage {card} class="w-full" loading="eager" />{@render children?.()}
  </div>
  <div class="space-y-3">
    {#if !landscape}<CardStats {card} />{/if}
    {#if traits.length}<div class="text-sm text-muted-foreground italic">
        {traits.join(' · ')}
      </div>{/if}
    {#if card.text}
      <!-- eslint-disable-next-line svelte/no-at-html-tags -- Card rules markup uses the shared formatter. -->
      <div class="text-sm leading-relaxed text-foreground">{@html formatCardText(card.text)}</div>
    {/if}
  </div>
</div>
