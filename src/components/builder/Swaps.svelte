<script lang="ts">
  import { untrack } from 'svelte';

  import Comparison from '@/components/builder/Comparison.svelte';

  import type { SuggestionPlan } from '@/components/builder/suggestionPlan';

  let {
    plan,
    review,
    swaps,
  }: {
    plan: SuggestionPlan;
    review?: boolean;
    swaps: SuggestionPlan['swaps'];
  } = $props();
  let expanded = $state(
    untrack(() => (review && swaps.length ? `${swaps[0].from}:${swaps[0].to}:0` : ''))
  );
</script>

<ul class="divide-y">
  {#each swaps as { conflict, from, reason, to }, index (`${from}:${to}:${index}`)}
    {const key = $derived(`${from}:${to}:${index}`)}

    {const comparing = $derived(expanded === key)}
    <li class="py-1">
      <button
        aria-expanded={comparing}
        class="flex min-h-11 w-full items-center justify-between gap-2 text-left"
        onclick={() => (expanded = comparing ? '' : key)}
        type="button"
      >
        <span class="min-w-0">
          {plan.name(from)} → <strong>{plan.name(to)}</strong>
        </span>
        <span class="font-semibold text-ring">{comparing ? 'Hide' : 'Compare'}</span>
      </button>
      {#if comparing}<div class="space-y-2 pb-3">
          <p>{conflict}</p>
          <Comparison {from} {plan} {to}></Comparison>
          <p class="text-muted-foreground">{reason}</p>
        </div>{/if}
    </li>{/each}
</ul>
