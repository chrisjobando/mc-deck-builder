<script lang="ts">
  import { ChevronDown } from '@lucide/svelte';

  import type { Snippet } from 'svelte';

  let {
    children,
    filled,
    title,
  }: {
    children: Snippet;
    filled: boolean;
    title: string;
  } = $props();
  let visited = $state(false);
  function setVisited(value: typeof visited | ((current: typeof visited) => typeof visited)) {
    visited =
      typeof value === 'function'
        ? (value as (current: typeof visited) => typeof visited)(visited)
        : value;
  }
</script>

<details
  class="mc-disclosure border-t"
  ontoggle={({ currentTarget }) => {
    if (!currentTarget.open) return;
    setVisited(true);
    currentTarget.scrollIntoView({ block: 'start' });
  }}
>
  <summary>
    <span class="flex-1">{title}</span>
    {#if filled}<span class="text-xs font-normal text-muted-foreground">Included</span>{/if}
    <ChevronDown aria-hidden="true" class="size-4"></ChevronDown>
  </summary>
  {#if visited}<div class="space-y-3 pb-5">{@render children()}</div>{/if}
</details>
