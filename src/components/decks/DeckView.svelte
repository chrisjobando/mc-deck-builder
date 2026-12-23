<script lang="ts">
  import ErrorAlert from '@/components/app/ErrorAlert.svelte';
  import DeckContents from '@/components/decks/DeckContents.svelte';
  import DeckToolbar from '@/components/decks/DeckToolbar.svelte';

  import type { ComponentProps } from 'svelte';

  import type { loadDeckView } from '@/lib/builder-data';
  let {
    collection,
    deck,
    onVisibility,
  }: {
    collection: string[];
    deck: NonNullable<Awaited<ReturnType<typeof loadDeckView>>>;
    onVisibility?: ComponentProps<typeof DeckToolbar>['onVisibility'];
  } = $props();
</script>

<div class="space-y-5">
  {#key deck.id}
    <DeckToolbar
      editable={!!deck.contents}
      id={deck.id}
      isPublic={deck.isPublic}
      lists={deck.contents
        ? {
            aspects: deck.aspects,
            cards: deck.contents.cards,
            hero: deck.contents.hero.name,
            sideboard: deck.contents.sideboard,
          }
        : undefined}
      {onVisibility}
      owner={deck.owner}
    />
    {#if deck.contents}<DeckContents
        {collection}
        contents={deck.contents}
        {deck}
      />{:else}<ErrorAlert title="This deck’s identity or card list is unavailable." />{/if}
  {/key}
</div>
