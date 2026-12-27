<script lang="ts">
  import { List } from '@chrisjobando/obando-ui/svelte';

  import type { Draft } from '@/components/builder/useDeckBuilder';
  import type { PickChange, PickSetup } from '@/lib/changePick';
  import type { ImportPreview } from '@/lib/deckImport';

  type Change = {
    cardLookup: ReadonlyMap<string, { name: string }>;
    draft: Draft;
    heroName: string;
    onSwitch: (pick: PickChange, setup?: PickSetup) => void;
  };

  let {
    change,
    preview,
    switchHero,
  }: {
    change: Change;
    preview: ImportPreview;
    switchHero: boolean;
  } = $props();
  let removed = $derived(
    (['cards', 'sideboard'] as const).flatMap((pile) => {
      const kept = new Map(preview[pile].map((entry) => [entry.cardId, entry.quantity]));
      return change.draft[pile].flatMap(({ cardId, quantity }) => {
        const count = quantity - (kept.get(cardId) ?? 0);
        return count > 0
          ? [{ pile, cardId, count, name: change.cardLookup.get(cardId)?.name ?? cardId }]
          : [];
      });
    })
  );
</script>

<div class="space-y-2 text-sm">
  {#if switchHero}<p>The new hero’s signature cards replace the current set.</p>{/if}
  {#if removed.length}
    <strong class="block">
      Cards to remove ({removed.reduce((sum, c) => sum + c.count, 0)})
    </strong>
    <List
      embedded
      items={removed.map(({ cardId, count, name, pile }) => ({
        id: `${pile}:${cardId}`,
        label: `${count}× ${name}`,
        meta: pile === 'cards' ? 'Deck' : 'Sideboard',
      }))}
      label="Cards to remove"
    />
    <p class="text-muted-foreground">
      Cards are kept in deck order up to the new aspect and copy limits.
    </p>
  {:else}<p>All chosen cards and sideboard cards carry over.</p>{/if}
</div>
