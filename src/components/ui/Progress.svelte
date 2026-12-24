<script lang="ts">
  import { cn } from '@/lib/utils';

  import type { HTMLAttributes } from 'svelte/elements';

  let {
    class: className,
    value = 0,
    max = 100,
    ...rest
  }: HTMLAttributes<HTMLDivElement> & {
    max?: number;
    value?: number | null;
  } = $props();
  const current = $derived(value == null ? undefined : Math.max(0, Math.min(max, value)));
</script>

<div
  {...rest}
  class={cn('relative h-1 w-full overflow-hidden rounded-full bg-muted', className)}
  data-slot="progress"
  role="progressbar"
  aria-valuemin={0}
  aria-valuemax={max}
  aria-valuenow={current}
>
  <div
    aria-hidden="true"
    class="ob-meter-fill"
    data-slot="progress-indicator"
    style:--ob-meter-value={max > 0 ? (current ?? 0) / max : 0}
  ></div>
</div>
