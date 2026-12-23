<script lang="ts">
  import { substitutionStatus } from '@/lib/deckStrategy';

  import type { GuideDeck } from '@/lib/deckStrategy';
  let {
    deck,
    from,
    status: preview,
    to,
  }: {
    deck: GuideDeck;
    from: string;
    status?: ReturnType<typeof substitutionStatus>;
    to: string;
  } = $props();
  const status = $derived(preview ?? substitutionStatus(deck, from, to));
</script>

<p class="text-sm text-muted-foreground">
  {#if status.error}<span class="text-destructive">{status.error}</span>{:else}Fits deck rules{/if}{status.owned !=
  null
    ? ` · ${status.owned} owned, ${status.needed} needed`
    : ''}
</p>
