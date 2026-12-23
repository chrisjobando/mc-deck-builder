<script lang="ts">
  import { cn } from '@/lib/utils';

  import type { Aspect } from '@/lib/db';

  const ORDER: Aspect[] = ['Aggression', 'Justice', 'Leadership', 'Protection', 'Pool', 'Basic'];
  let { class: className, counts }: { class?: string; counts: Partial<Record<Aspect, number>> } =
    $props();
  const total = $derived(ORDER.reduce((sum, aspect) => sum + (counts[aspect] ?? 0), 0));
  const segments = $derived(
    ORDER.map((aspect) => ({ aspect, count: counts[aspect] ?? 0 })).filter(({ count }) => count > 0)
  );
</script>

{#if total > 0}
  <div class={cn('space-y-2', className)}>
    <div aria-hidden="true" class="flex h-3 w-full gap-0.5 overflow-hidden rounded-md bg-muted">
      {#each segments as { aspect, count } (aspect)}
        <div
          class="h-full"
          style:background-color={`var(--color-aspect-${aspect.toLowerCase()}, var(--color-aspect-basic))`}
          style:width={`${(count / total) * 100}%`}
        ></div>
      {/each}
    </div>
    <div class="flex flex-wrap gap-x-3 gap-y-2 text-sm text-muted-foreground tabular-nums">
      {#each segments as { aspect, count } (aspect)}
        <div class="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            class="size-2.5 rounded-sm"
            style:background-color={`var(--color-aspect-${aspect.toLowerCase()}, var(--color-aspect-basic))`}
          ></span>
          <span>{aspect} <span class="font-semibold text-foreground">{count}</span></span>
        </div>
      {/each}
    </div>
  </div>
{/if}
