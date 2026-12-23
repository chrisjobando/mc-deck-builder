<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    description,
    id,
    title,
    children,
  }: { children?: Snippet; description?: string; id: string; title: string } = $props();
</script>

<section class="space-y-6 border-t border-border py-10 first:border-t-0 first:pt-0" {id}>
  <header class="space-y-2">
    <h2 class="text-2xl font-semibold tracking-tight text-foreground">{title}</h2>
    {#if description}<p class="max-w-2xl text-sm text-muted-foreground">{description}</p>{/if}
  </header>
  <div class="space-y-8">{@render children?.()}</div>
</section>
