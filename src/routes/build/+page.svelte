<script lang="ts">
  import DeckBuilder from '@/components/builder/DeckBuilder.svelte';
  import { saveDeck } from '@/components/builder/useDeckBuilder';
  import HeroGrid from '@/components/heroes/HeroGrid.svelte';
  import SessionBuilder from '@/components/sessions/SessionBuilder.svelte';

  import type { SaveDeck } from '@/components/builder/useDeckBuilder';

  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  const { builder, collection, heroes, session, seat, seatId, heroName } = $derived(data);
  // Keep the live editor (including pending navigation and filters) only for its own first save.
  let created = $state.raw<{ deckId: string; key: PageProps['data']; version: string }>();
  const editorKey = $derived(
    created &&
      !session &&
      builder?.deckId === created.deckId &&
      builder.version === created.version &&
      !builder.openStrategy
      ? created.key
      : data
  );
  const save: SaveDeck = async (draft, id, version, switchHero) => {
    const result = await saveDeck(draft, id, version, switchHero);
    if (!id) created = { ...result, key: data };
    return result;
  };
</script>

<svelte:head>
  <title>{`${heroName ? `${heroName} · ` : ''}Build a deck · MC Deckbuilder`}</title>
</svelte:head>
{#key editorKey}
  {#if !heroName}
    <div class="space-y-6">
      <header class="space-y-1">
        <h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Choose a hero</h1>
        <p class="text-muted-foreground">Your deck starts with the hero’s signature cards.</p>
      </header>
      <HeroGrid {heroes} pickForDeck />
    </div>
  {:else if builder && session && seat && seatId}
    <SessionBuilder
      {...builder}
      room={session}
      seatId={seat.managedName ? seat.id : undefined}
      userId={seatId}
    />
  {:else if builder}
    <DeckBuilder {...builder} {collection} onSave={save} />
  {/if}
{/key}
