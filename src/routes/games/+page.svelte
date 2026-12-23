<script lang="ts">
  import Games from '@/components/games/Games.svelte';

  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  const { games, campaignId, deckId, sessionCode, viewer } = $derived(data);
</script>

<svelte:head><title>Games · MC Deckbuilder</title></svelte:head>
{#key data}
  <Games {campaignId} data={games} {deckId} {sessionCode} {viewer} />
{/key}
