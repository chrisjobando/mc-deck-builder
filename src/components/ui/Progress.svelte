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
</script>

<div
  {...rest}
  class={cn(
    'relative flex h-1 w-full items-center overflow-x-hidden rounded-full bg-muted',
    className
  )}
  data-slot="progress"
  role="progressbar"
  aria-valuemin={0}
  aria-valuemax={max}
  aria-valuenow={value ?? undefined}
>
  <div
    class="size-full flex-1 bg-primary motion-safe:transition-transform motion-safe:duration-(--ob-select)"
    data-slot="progress-indicator"
    style:transform={`translateX(-${100 - Math.max(0, Math.min(100, ((value ?? 0) / max) * 100))}%)`}
  ></div>
</div>
