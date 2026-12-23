<script lang="ts">
  import { cn } from '@/lib/utils';

  let {
    class: className,
    label,
    textClassName = 'text-foreground',
    token,
  }: {
    class: string;
    label: string;
    textClassName?: string;
    token?: string;
  } = $props();
</script>

<div class="space-y-2">
  <div class={cn('h-20 w-full rounded-lg border border-border/60 shadow-sm', className)}></div>
  <div class="space-y-0.5">
    <div class={cn('text-sm font-medium', textClassName)}>{label}</div>
    {#if token}<code class="block break-all font-mono text-xs text-muted-foreground">
        {token}
      </code>{/if}
  </div>
</div>
