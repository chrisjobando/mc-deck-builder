<script lang="ts">
  import { Accordion } from '@chrisjobando/obando-ui/svelte';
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
  let expanded = $state<string | undefined>(
    untrack(() => (review && swaps.length ? `${swaps[0].from}:${swaps[0].to}:0` : undefined))
  );
</script>

<ul class="divide-y">
  {#each swaps as { conflict, from, reason, to }, index (`${from}:${to}:${index}`)}
    {const key = $derived(`${from}:${to}:${index}`)}

    {const comparing = $derived(expanded === key)}
    {const action = $derived(comparing ? 'Hide' : 'Compare')}
    {#snippet summary()}
      <span class="min-w-0">
        {plan.name(from)} → <strong>{plan.name(to)}</strong>
      </span>
      <span class="font-semibold text-ring">{action}</span>
    {/snippet}
    {#snippet content()}
      {#if comparing}<div class="space-y-2 pb-3">
          <p>{conflict}</p>
          <Comparison {from} {plan} {to}></Comparison>
          <p class="text-muted-foreground">{reason}</p>
        </div>{/if}
    {/snippet}
    <li class="py-1">
      <Accordion
        items={[
          { id: key, label: `${plan.name(from)} → ${plan.name(to)} ${action}`, summary, content },
        ]}
        bind:open={expanded}
      />
    </li>{/each}
</ul>
