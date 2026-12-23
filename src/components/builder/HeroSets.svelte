<script lang="ts">
  import { ChevronDown, Layers } from '@lucide/svelte';

  import CardGrid from '@/components/cards/CardGrid.svelte';

  import type { BuilderCard } from '@/lib/builder-data';
  import type { HeroSet } from '@/lib/heroSets';

  type Props = {
    extras: HeroSet<BuilderCard>[];
    signature: HeroSet<BuilderCard>;
  };
  let { extras, signature }: Props = $props();
</script>

<div class="divide-y divide-border border-y">
  <details class="mc-disclosure">
    <summary>
      <Layers aria-hidden="true" class="size-4 text-muted-foreground"></Layers>
      <span class="flex-1">{signature.name}</span>
      <span class="text-sm font-normal text-muted-foreground tabular-nums">
        {signature.count}
      </span>
      <ChevronDown aria-hidden="true" class="size-4"></ChevronDown>
    </summary>
    <div class="pb-3 text-sm">
      {#each signature.cards as card (card.id)}<div class="flex justify-between gap-2 py-1">
          {card.name}
          <span class="tabular-nums">×{card.quantity}</span>
        </div>{/each}
    </div>
  </details>
  {#each extras as { name, count, cards } (name)}<details class="mc-disclosure">
      <summary>
        <Layers aria-hidden="true" class="size-4 text-ring"></Layers>
        <span class="flex-1">{name}</span>
        <span class="text-sm font-normal text-muted-foreground tabular-nums">{count}</span>
        <ChevronDown aria-hidden="true" class="size-4"></ChevronDown>
      </summary>
      <p class="mb-3 text-sm text-muted-foreground">
        Separate from your deck and sideboard. Not counted toward deck size.
      </p>
      <CardGrid
        {cards}
        class="grid-cols-2 pb-4 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-2"
        showSetQuantity
      ></CardGrid>
    </details>{/each}
</div>
