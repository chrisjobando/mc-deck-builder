<script lang="ts">
  import HeroGrid from '@/components/heroes/HeroGrid.svelte';

  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  const { heroList } = $derived(data);
</script>

<svelte:head><title>Heroes · MC Deckbuilder</title></svelte:head>
{#key data}
  <div class="space-y-6">
    <header class="space-y-1">
      <h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Heroes</h1>
      <p class="text-sm text-muted-foreground">
        Every playable hero. Pick one to see their identities, signature cards, and start a deck.
      </p>
    </header>
    <HeroGrid heroes={heroList} />
  </div>
{/key}
