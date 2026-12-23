<script lang="ts">
  import { displayAspect } from '@/lib/cardFormatting';
  import { cn } from '@/lib/utils';

  import type { CardTileCard } from './types';

  let { card, compact }: { card: CardTileCard; compact?: boolean } = $props();
  const aspect = $derived(displayAspect(card));
</script>

{#if card.imageUrl}
  <img
    alt=""
    class={cn(
      'pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-full max-w-64 object-cover',
      compact && 'max-w-28 opacity-15'
    )}
    decoding="async"
    draggable={false}
    fetchpriority="low"
    loading="lazy"
    onerror={(event) => ((event.currentTarget as HTMLImageElement).hidden = true)}
    src={card.imageUrl}
  />
{/if}
<span class="flex min-w-0 flex-auto items-center gap-1.5">
  <span
    aria-hidden="true"
    class={cn('size-2 shrink-0', compact ? 'rounded-full' : 'rounded-sm')}
    style:background-color={`var(--color-aspect-${aspect.toLowerCase()})`}
    title={aspect}
  ></span>
  <span class="sr-only">{aspect}</span>
  <span class={cn('min-w-0', compact ? 'truncate' : '[overflow-wrap:anywhere]')}>
    {#if card.isUnique}<span aria-hidden="true">◆ </span><span class="sr-only">
        Unique
      </span>{/if}{card.name}
  </span>
</span>
