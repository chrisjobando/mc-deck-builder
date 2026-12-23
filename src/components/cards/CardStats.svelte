<script lang="ts">
  import StatPill from '@/components/cards/StatPill.svelte';
  import { printedStats } from '@/lib/cardFormatting';
  import { cn } from '@/lib/utils';

  import type { PrintedStats } from '@/lib/cardFormatting';

  let { card, compact }: { card: PrintedStats & { type: string }; compact?: boolean } = $props();
  const stats = $derived(printedStats(card));
</script>

{#if stats.length}
  <span class={cn('flex flex-wrap items-center', compact ? 'gap-1' : 'gap-1.5')}>
    {#each stats as { damage, label, value } (label)}
      <StatPill {compact} {damage} {label} {value} />
    {/each}
  </span>
{/if}
