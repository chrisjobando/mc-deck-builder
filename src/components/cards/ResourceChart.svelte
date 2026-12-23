<script lang="ts">
  import type { deckStats } from '@/lib/deckStats';

  const PERCENT = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });
  const RESOURCES = [
    ['energy', 'e', 'var(--color-aspect-justice)'],
    ['mental', 'm', 'var(--color-aspect-leadership)'],
    ['physical', 'p', 'var(--color-aspect-aggression)'],
    ['wild', 'w', 'var(--color-aspect-protection)'],
  ] as const;
  let { counts }: { counts: ReturnType<typeof deckStats>['resources'] } = $props();
  const total = $derived(Object.values(counts).reduce((sum, count) => sum + count, 0));
  const segments = $derived.by(() => {
    let offset = 0;
    return RESOURCES.map(([key, glyph, base]) => {
      const count = counts[key];
      const share = total ? count / total : 0;
      const color = `color-mix(in oklab, ${base} var(--resource-mix), var(--muted-foreground))`;
      const segment = { key, glyph, color, count, share, offset };
      offset += share;
      return segment;
    });
  });
</script>

<div class="space-y-2 [--resource-mix:82%] dark:[--resource-mix:62%]">
  <h4 class="font-semibold">Printed resources</h4>
  <div class="flex flex-wrap items-center justify-center gap-4 tabular-nums">
    <div class="relative grid size-28 shrink-0 place-items-center">
      <svg
        aria-hidden="true"
        class="absolute inset-0 size-full -rotate-90"
        fill="none"
        stroke-width="15"
        viewBox="0 0 100 100"
      >
        <circle cx="50" cy="50" r="42" stroke="var(--muted)" />
        {#each segments as { key, color, offset, share } (key)}
          <circle
            class="motion-safe:transition-[stroke-dasharray,stroke-dashoffset] motion-safe:duration-(--ob-menu) motion-safe:ease-(--ob-ease)"
            cx="50"
            cy="50"
            pathLength="100"
            r="42"
            stroke={color}
            stroke-dasharray={`${share * 100} 100`}
            stroke-dashoffset={-offset * 100}
          />
        {/each}
      </svg>
      <span class="grid text-center">
        <strong class="text-2xl leading-tight">{total}</strong>
        <span class="text-xs text-muted-foreground">{total === 1 ? 'icon' : 'icons'}</span>
      </span>
    </div>
    <dl class="min-w-0 flex-[1_1_10rem] space-y-1.5">
      {#each segments as { key, glyph, color, count, share } (key)}
        <div class="flex items-center justify-between gap-1">
          <dt class="flex items-center gap-1.5 capitalize">
            <span
              aria-hidden="true"
              class="grid size-5 place-items-center rounded-full border text-xs"
              style:background-color={`color-mix(in srgb, ${color} 24%, var(--card))`}
              style:border-color={color}
            >
              <span class="marvel-glyph">{glyph}</span>
            </span>{key}
          </dt>
          <dd class="flex items-baseline gap-1">
            <strong>{count}</strong><span class="w-12 text-right text-xs text-muted-foreground">
              {PERCENT.format(share)}
            </span>
          </dd>
        </div>
      {/each}
    </dl>
  </div>
</div>
