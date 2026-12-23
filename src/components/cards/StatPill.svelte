<script lang="ts">
  import { Star } from '@lucide/svelte';

  import { cn } from '@/lib/utils';

  let {
    compact,
    damage,
    label,
    value,
  }: {
    compact?: boolean;
    damage?: number;
    label: string;
    value: number | string | null | undefined;
  } = $props();
</script>

<span class={cn('mc-stat', compact ? 'mc-stat-compact' : 'min-w-16')} data-stat={label}>
  <span class="grid justify-items-center">
    {label}
    {#if damage}
      <span
        aria-label={`${damage} consequential damage`}
        class="flex"
        role="img"
        title={`${damage} consequential damage`}
      >
        {#each Array(damage) as _, i (i)}
          <Star aria-hidden="true" class={compact ? 'size-2' : 'size-3'} strokeWidth={2.5} />
        {/each}
      </span>
    {/if}
  </span>
  <span>{value ?? ''}</span>
</span>
