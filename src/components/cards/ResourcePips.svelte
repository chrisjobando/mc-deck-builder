<script module lang="ts">
  export type { PrintedResources } from './types';
  const RESOURCES = [
    ['resourceEnergy', 'e', 'Energy'],
    ['resourceMental', 'm', 'Mental'],
    ['resourcePhysical', 'p', 'Physical'],
    ['resourceWild', 'w', 'Wild'],
  ] as const;
</script>

<script lang="ts">
  import type { PrintedResources } from './types';

  let { card, showLabels = false }: { card: PrintedResources; showLabels?: boolean } = $props();
  const resources = $derived(RESOURCES.filter(([key]) => card[key]));
</script>

{#if !resources.length && showLabels}No printed resources{/if}
{#each resources as [key, glyph, label] (key)}
  <span class="inline-flex items-center gap-1" title={label}>
    <span aria-hidden="true" class="marvel-glyph">{glyph.repeat(card[key] ?? 0)}</span>
    <span class={showLabels ? undefined : 'sr-only'}>
      {card[key] !== 1 ? `${card[key]} ` : ''}{label}
    </span>
  </span>
{/each}
