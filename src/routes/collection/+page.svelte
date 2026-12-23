<script lang="ts">
  import Collection from '@/components/account/Collection.svelte';

  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  const { initial, heroes, cards } = $derived(data);
</script>

<svelte:head><title>My collection · MC Deckbuilder</title></svelte:head>
{#key data}
  <Collection {cards} {heroes} {initial} />
{/key}
