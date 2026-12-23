<script lang="ts">
  import CardName from '@/components/builder/CardName.svelte';
  import ResourcePips from '@/components/cards/ResourcePips.svelte';
  import { formatCost, formatType } from '@/lib/cardFormatting';

  import type { SuggestionPlan } from '@/components/builder/suggestionPlan';

  let { from, plan, to }: { from: string; plan: SuggestionPlan; to: string } = $props();
</script>

<div class={from ? 'grid grid-cols-2 gap-3' : undefined}>
  {#each [from, to] as id (id)}
    {const details = $derived(plan.compare(id))}
    {#if details}
      {const { card, roles, supply, uniqueInUse, used } = $derived(details)}
      {#key id}<section class="min-w-0 space-y-1">
          <h4 class="font-semibold">{id === from ? 'Before' : 'After'}</h4>
          <CardName {card}></CardName>
          <p>
            {formatType(card.type)} · Cost {formatCost(card.cost) ?? '—'}
          </p>
          <p class="flex flex-wrap gap-1">
            <ResourcePips {card} showLabels></ResourcePips>
          </p>
          <p>Role: {roles.join(', ') || 'Other'}</p>
          <p class="text-muted-foreground">
            {supply === null ? 'Collection not tracked' : `${used} in use · ${supply} total supply`}
            {#if card.isUnique}{uniqueInUse ? ' · Unique title in use' : ' · Unique'}{/if}
          </p>
        </section>{/key}{/if}{/each}
</div>
