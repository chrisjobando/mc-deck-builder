<script lang="ts">
  import DeckLibrary from '@/components/decks/DeckLibrary.svelte';

  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  const { available, decks, heroes } = $derived(data);
</script>

<svelte:head><title>My decks · MC Deckbuilder</title></svelte:head>
{#key data}
  <DeckLibrary {available} {decks} {heroes} />
{/key}
