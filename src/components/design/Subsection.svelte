<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    description,
    title,
    children,
  }: { children?: Snippet; description?: string; title: string } = $props();
</script>

<div class="space-y-4">
  <div class="space-y-1">
    <h3 class="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h3>
    {#if description}<p class="text-xs text-muted-foreground/80">{description}</p>{/if}
  </div>
  <div>{@render children?.()}</div>
</div>
