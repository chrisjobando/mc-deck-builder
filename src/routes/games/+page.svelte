<script lang="ts">
  import Games from '@/components/games/Games.svelte';

  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  const { games, campaignId, deckId, hub, sessionCode, viewer } = $derived(data);
  const title = $derived(
    'campaigns' in games ? 'My campaigns' : (games.history.campaign?.name ?? 'Games')
  );
</script>

<svelte:head><title>{title} · MC Deckbuilder</title></svelte:head>
{#key data}
  <Games {campaignId} data={games} {deckId} {hub} {sessionCode} {viewer} />
{/key}
