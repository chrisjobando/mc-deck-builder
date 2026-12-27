<script lang="ts">
  import Lobby from '@/components/sessions/Lobby.svelte';

  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  const { campaignId, initial, sets, heroes, userId, sessionName } = $derived(data);
</script>

<svelte:head><title>{`${sessionName} · Games · MC Deckbuilder`}</title></svelte:head>
{#key data}
  <Lobby {campaignId} {heroes} {initial} {sets} {userId} />
{/key}
