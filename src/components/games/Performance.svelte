<script lang="ts">
  import { ChevronDown } from '@lucide/svelte';

  import { BREAKDOWNS } from '@/lib/games';

  import type { Breakdown, GameHistory } from '@/lib/games';
  let { groups }: { groups: GameHistory['groups'] } = $props();

  let performance = $state(false);
  let by: Breakdown = $state('Hero');
  let rows = $derived(groups[by].filter((group) => group.wins + group.losses > 0));
</script>

<aside class="min-w-0 space-y-3 lg:col-start-2 lg:row-start-1">
  <h2 class="text-xl font-semibold">
    <span class="hidden lg:inline">Performance</span>
    <button
      aria-controls="performance"
      aria-expanded={performance}
      class="mc-action lg:hidden"
      onclick={() => (performance = !performance)}
      type="button"
    >
      Performance <ChevronDown aria-hidden="true" class="size-4" />
    </button>
  </h2>
  <div
    class={`${performance ? '' : 'hidden lg:block'} space-y-4 rounded-2xl border bg-card p-4`}
    id="performance"
  >
    <label class="ob-field">
      <span>Group by</span>
      <select
        class="ob-control"
        onchange={(e) => {
          const match = BREAKDOWNS.find((key) => key === e.currentTarget.value);
          if (match) by = match;
        }}
        value={by}
      >
        {#each BREAKDOWNS as key (key)}<option>{key}</option>{/each}
      </select>
    </label>
    <div class="max-h-96 divide-y overflow-y-auto text-sm tabular-nums">
      {#each rows as row (row.id)}
        {const { wins, losses } = $derived(row)}
        {const rate = $derived(Math.round((100 * wins) / (wins + losses)))}
        <div class="flex items-center gap-3 py-3">
          <span class="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">
            {row.label}
          </span>
          <span>
            {wins}W · {losses}L
          </span>
          <strong class="w-11 text-right">{rate}%</strong>
        </div>{/each}
      {#if !rows.length}<p>No saved decks in these games.</p>{/if}
    </div>
  </div>
</aside>
