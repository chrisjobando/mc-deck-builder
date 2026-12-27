<script module lang="ts">
  import type { PrintedResources } from '@/components/cards/types';

  export type { PrintedResources };
</script>

<script lang="ts">
  import { printedResources } from '@/lib/cardFormatting';

  let { card, showLabels = false }: { card: PrintedResources; showLabels?: boolean } = $props();
  const resources = $derived(printedResources(card));
</script>

{#if !resources.length && showLabels}No printed resources{/if}
{#each resources as { glyphs, label, text } (label)}
  <span class="inline-flex items-center gap-1" title={label}>
    <span aria-hidden="true" class="marvel-glyph">{glyphs}</span>
    <span class={showLabels ? undefined : 'sr-only'}>{text}</span>
  </span>
{/each}
