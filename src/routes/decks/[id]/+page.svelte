<script lang="ts">
  import DeckView from '@/components/decks/DeckView.svelte';

  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  const { deck, collection } = $derived(data);
</script>

<svelte:head><title>{`${deck.name} · MC Deckbuilder`}</title></svelte:head>
{#key data}
  <DeckView {collection} {deck} />
{/key}
