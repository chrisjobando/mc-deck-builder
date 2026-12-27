<script lang="ts">
  import { Notice } from '@chrisjobando/obando-ui/svelte';
  import { ChartColumn, ChevronDown } from '@lucide/svelte';

  import { getDeckStats } from '@/components/builder/deckAnalysis';
  import OpeningHand from '@/components/builder/OpeningHand.svelte';
  import AspectBreakdown from '@/components/cards/AspectBreakdown.svelte';
  import CostCurveChart from '@/components/cards/CostCurveChart.svelte';
  import ResourceChart from '@/components/cards/ResourceChart.svelte';
  import { formatType } from '@/lib/cardFormatting';

  function openOnDesktop(element: HTMLDetailsElement | null) {
    if (element) element.open = window.matchMedia('(min-width: 64rem)').matches;
  }
  let {
    expandOnDesktop,
    handSize,
    stats,
  }: {
    expandOnDesktop?: boolean;
    handSize: number | null;
    stats: ReturnType<typeof getDeckStats>;
  } = $props();
  let mounted = $state(false);
  function setMounted(value: typeof mounted | ((current: typeof mounted) => typeof mounted)) {
    mounted =
      typeof value === 'function'
        ? (value as (current: typeof mounted) => typeof mounted)(mounted)
        : value;
  }
</script>

<details
  class="mc-disclosure"
  ontoggle={(event) => {
    if (event.currentTarget.open) setMounted(true);
  }}
  {@attach expandOnDesktop ? openOnDesktop : undefined}
>
  <summary>
    <ChartColumn aria-hidden="true" class="size-4 text-muted-foreground"></ChartColumn>
    <span class="flex-1">Deck statistics</span>
    {#if stats && stats.averageCost !== null}<span
        class="text-sm font-normal text-muted-foreground tabular-nums"
      >
        Avg. {stats.averageCost.toFixed(1)}
      </span>{/if}
    <ChevronDown aria-hidden="true" class="size-4"></ChevronDown>
  </summary>
  {#if !mounted}{:else}{#if !stats}<Notice kind="error">
        Statistics unavailable because the deck contains unknown cards.
      </Notice>{:else}<div class="space-y-4 pb-3 text-sm">
        <OpeningHand pile={stats.pile} size={handSize}></OpeningHand>
        <div class="space-y-2">
          <h4 class="font-semibold">Card types including signatures</h4>
          <div class="flex flex-wrap gap-1.5">
            {#each Object.entries(stats.types).sort( ([a], [b]) => a.localeCompare(b, 'en') ) as [type, count] (type)}<span
                class="mc-badge"
              >
                {formatType(type)} <strong class="tabular-nums">{count}</strong>
              </span>{/each}
          </div>
        </div>
        <h4 class="font-semibold">Cost curve</h4>
        <CostCurveChart counts={stats.costs} heightClass="h-16"></CostCurveChart>
        <ResourceChart counts={stats.resources}></ResourceChart>
        {#if Object.keys(stats.aspects).length > 0}<div class="space-y-2">
            <h4 class="font-semibold">Chosen cards by aspect</h4>
            <AspectBreakdown counts={stats.aspects}></AspectBreakdown>
          </div>{/if}
      </div>{/if}{/if}
</details>
