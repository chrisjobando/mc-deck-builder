<script lang="ts">
  import AspectBreakdown from '@/components/cards/AspectBreakdown.svelte';
  import CardListItem from '@/components/cards/CardListItem.svelte';
  import CardTile from '@/components/cards/CardTile.svelte';
  import CostCurveChart from '@/components/cards/CostCurveChart.svelte';
  import { costBucket } from '@/lib/cardFormatting';

  import type { CardTileCard } from '@/components/cards/types';
  import type { Aspect } from '@/lib/db';

  type Sample = CardTileCard & { deckLimit: number };
  let { samples }: { samples: Sample[] } = $props();
  let deck = $state<Record<string, number>>({});
  const byId = $derived(new Map(samples.map((sample) => [sample.id, sample])));
  const counts = $derived.by(() => {
    const cost: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
    const aspect: Partial<Record<Aspect, number>> = {};
    for (const [id, n] of Object.entries(deck)) {
      const card = byId.get(id);
      if (!card) continue;
      const bucket = costBucket(card);
      if (bucket !== null) cost[bucket] += n;
      const key = (card.aspect ?? 'Basic') as Aspect;
      aspect[key] = (aspect[key] ?? 0) + n;
    }
    return { aspect, cost };
  });
  const deckEntries = $derived(
    Object.entries(deck)
      .flatMap(([id, count]) => {
        const card = byId.get(id);
        return card ? [{ card, count }] : [];
      })
      .sort(
        (a, b) => (a.card.cost ?? 0) - (b.card.cost ?? 0) || a.card.name.localeCompare(b.card.name)
      )
  );
  function inc(card: { id: string }) {
    const sample = byId.get(card.id);
    if (!sample) return;
    const current = deck[card.id] ?? 0;
    if (current < (sample.isUnique ? 1 : sample.deckLimit))
      deck = { ...deck, [card.id]: current + 1 };
  }
  function dec(card: { id: string }) {
    const current = deck[card.id] ?? 0;
    if (current <= 0) return;
    const next = { ...deck, [card.id]: current - 1 };
    if (!next[card.id]) delete next[card.id];
    deck = next;
  }
</script>

<div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
  <div class="space-y-3">
    <div class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
      Pool — click a tile to open the detail dialog, hover to preview
    </div>
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-2 md:grid-cols-3">
      {#each samples as card (card.id)}
        <CardTile
          {card}
          count={deck[card.id] ?? 0}
          disabled={(deck[card.id] ?? 0) >= (card.isUnique ? 1 : card.deckLimit)}
          onAdd={inc}
        />
      {/each}
    </div>
  </div>
  <aside class="ob-surface min-w-0 space-y-4 p-4">
    <div>
      <div class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Deck preview
      </div>
      <div class="mt-1 font-mono text-2xl font-semibold">
        {Object.values(deck).reduce((sum, n) => sum + n, 0)}
      </div>
    </div>
    <CostCurveChart counts={counts.cost} /><AspectBreakdown counts={counts.aspect} />
    <div class="space-y-1">
      {#if !deckEntries.length}
        <div
          class="rounded-md border border-dashed border-border/60 p-4 text-center text-xs text-muted-foreground"
        >
          No cards yet
        </div>
      {:else}
        {#each deckEntries as { card, count } (card.id)}
          <CardListItem
            {card}
            {count}
            disableInc={count >= (card.isUnique ? 1 : card.deckLimit)}
            onDec={dec}
            onInc={inc}
          />
        {/each}
      {/if}
    </div>
  </aside>
</div>
