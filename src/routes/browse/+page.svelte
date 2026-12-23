<script lang="ts">
  import CardBrowser from '@/components/browse/CardBrowser.svelte';

  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  const { cards, heroPacks, heroTypes, ownedPackNames } = $derived(data);
</script>

<svelte:head><title>Browse cards · MC Deckbuilder</title></svelte:head>
{#key data}
  <CardBrowser {cards} {heroPacks} {heroTypes} {ownedPackNames} />
{/key}
