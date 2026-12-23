<script lang="ts">
  import Sessions from '@/components/sessions/Sessions.svelte';

  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  const { campaignId, campaigns, initialCode, sessions, sets, userId } = $derived(data);
</script>

<svelte:head><title>Multiplayer · MC Deckbuilder</title></svelte:head>
{#key data}
  <Sessions {campaignId} {campaigns} {initialCode} {sessions} {sets} {userId} />
{/key}
