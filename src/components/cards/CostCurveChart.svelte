<script lang="ts">
  import { COST_BUCKETS } from '@/lib/cardFormatting';
  import { cn } from '@/lib/utils';

  let {
    class: className,
    counts,
    heightClass = 'h-24',
  }: {
    class?: string;
    counts: Record<number, number>;
    heightClass?: string;
  } = $props();
  const values = $derived(COST_BUCKETS.map((bucket) => counts[bucket] ?? 0));
  const max = $derived(Math.max(1, ...values));
</script>

<div
  aria-label="Card counts by printed cost"
  class={cn('w-full space-y-2', className)}
  role="group"
>
  <div class={cn('flex w-full items-end gap-1.5', heightClass)}>
    {#each values as n, i (i)}
      <div class="flex h-full flex-1 flex-col items-stretch justify-end rounded-md bg-muted">
        <div
          aria-hidden="true"
          class="rounded-md bg-primary ring-inset motion-safe:transition-[height] motion-safe:duration-(--ob-select)"
          style:height={`${n ? Math.max((n / max) * 100, 6) : 0}%`}
        ></div>
      </div>
    {/each}
  </div>
  <div class="flex w-full gap-1.5 text-center text-xs text-muted-foreground tabular-nums">
    {#each COST_BUCKETS as bucket, i (bucket)}
      <div class="flex-1">
        <div class="text-sm font-semibold text-foreground">
          {values[i]}<span class="sr-only"> cards</span>
        </div>
        <div>Cost {bucket === 4 ? '4+' : bucket}</div>
      </div>
    {/each}
  </div>
</div>
