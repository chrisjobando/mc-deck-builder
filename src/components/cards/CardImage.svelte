<script lang="ts">
  import CardTextOnly from '@/components/cards/CardTextOnly.svelte';
  import { cn } from '@/lib/utils';

  import type { CardTextOnlyCard } from './types';

  let {
    card,
    class: className,
    compact,
    loading = 'lazy',
    selected,
  }: {
    card: CardTextOnlyCard & { imageUrl?: string | null };
    class?: string;
    compact?: boolean;
    loading?: 'eager' | 'lazy';
    selected?: boolean;
  } = $props();
  let failedUrl = $state<string>();
  let loadedUrl = $state<string>();
  const imageUrl = $derived(card.imageUrl);
  const scheme = $derived(card.type === 'player_side_scheme');
  const landscape = $derived(scheme && !compact);
  function inspect(image: HTMLImageElement) {
    if (image.complete) {
      if (image.naturalWidth) loadedUrl = imageUrl ?? undefined;
      else failedUrl = imageUrl ?? undefined;
    }
  }
</script>

{#if !imageUrl || failedUrl === imageUrl}
  <CardTextOnly
    {card}
    class={cn(
      'mc-art',
      landscape && 'aspect-[7/5]',
      selected && 'ring-2 ring-ring ring-offset-2 ring-offset-background',
      className
    )}
    {compact}
  />
{:else}
  <div class={cn('mc-tilt rounded-lg', landscape ? 'aspect-[7/5]' : 'aspect-[5/7]', className)}>
    <div
      class="mc-art relative size-full overflow-hidden"
      data-loading={loadedUrl !== imageUrl || undefined}
      data-selected={selected || undefined}
    >
      {#key imageUrl}
        <img
          alt={card.name}
          class={scheme && compact ? 'mc-scheme-portrait' : 'size-full object-contain'}
          {loading}
          onerror={() => (failedUrl = imageUrl ?? undefined)}
          onload={() => (loadedUrl = imageUrl ?? undefined)}
          {@attach inspect}
          src={imageUrl}
        />
      {/key}
    </div>
  </div>
{/if}
