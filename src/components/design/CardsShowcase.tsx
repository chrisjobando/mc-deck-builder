'use client';

import { useMemo, useState } from 'react';

import AspectBreakdown from '@/components/cards/AspectBreakdown';
import CardListItem from '@/components/cards/CardListItem';
import CardTile from '@/components/cards/CardTile';
import CostCurveChart from '@/components/cards/CostCurveChart';
import { costBucket } from '@/lib/cardFormatting';

import type { CardTileCard } from '@/components/cards/CardTile';
import type { Aspect } from '@/lib/db';

// Minimal shape sample cards need to satisfy. Real DeckCards have many more
// fields, but TypeScript narrows via Pick on each consumer.
type Sample = CardTileCard & { deckLimit: number };

type Props = {
  samples: Sample[];
};

/**
 * Interactive showcase for the card-pane + deck-pane primitives. Holds a tiny
 * in-memory "deck" so the user can click `Add to deck` on a tile and watch the
 * deck list, cost curve, and aspect breakdown update live.
 */
export default function CardsShowcase({ samples }: Props) {
  const [deck, setDeck] = useState<Record<string, number>>({});

  const byId = useMemo(() => new Map(samples.map((s) => [s.id, s])), [samples]);

  // Handlers accept the minimum shape (just `id`) so they work for both
  // CardTile (CardTileCard) and CardListItem (CardListItemCard) callers.
  const inc = (card: { id: string }) => {
    const sample = byId.get(card.id);
    if (!sample) return;
    setDeck((prev) => {
      const current = prev[card.id] ?? 0;
      const max = sample.isUnique ? 1 : sample.deckLimit;
      if (current >= max) return prev;
      return { ...prev, [card.id]: current + 1 };
    });
  };
  const dec = (card: { id: string }) => {
    setDeck((prev) => {
      const current = prev[card.id] ?? 0;
      if (current <= 0) return prev;
      const next = { ...prev, [card.id]: current - 1 };
      if (next[card.id] === 0) delete next[card.id];
      return next;
    });
  };

  // Counts derived from the deck state
  const costCounts: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
  const aspectCounts: Partial<Record<Aspect, number>> = {};
  for (const [id, n] of Object.entries(deck)) {
    const card = byId.get(id);
    if (!card) continue;
    const bucket = costBucket(card);
    if (bucket !== null) costCounts[bucket] += n;
    const aspect = (card.aspect ?? 'Basic') as Aspect;
    aspectCounts[aspect] = (aspectCounts[aspect] ?? 0) + n;
  }

  const deckEntries = Object.entries(deck)
    .map(([id, count]) => ({ card: byId.get(id), count }))
    .filter((e): e is { card: Sample; count: number } => !!e.card)
    .sort(
      (a, b) => (a.card.cost ?? 0) - (b.card.cost ?? 0) || a.card.name.localeCompare(b.card.name)
    );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      {/* Pool */}
      <div className="space-y-3">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Pool — click a tile to open the detail dialog, hover to preview
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 md:grid-cols-3">
          {samples.map((card) => {
            const current = deck[card.id] ?? 0;
            const max = card.isUnique ? 1 : card.deckLimit;
            return (
              <CardTile
                card={card}
                count={current}
                disabled={current >= max}
                key={card.id}
                onAdd={inc}
              />
            );
          })}
        </div>
      </div>

      {/* Deck */}
      <aside className="ob-surface min-w-0 space-y-4 p-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Deck preview
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold">
            {Object.values(deck).reduce((s, n) => s + n, 0)}
          </div>
        </div>

        <CostCurveChart counts={costCounts} />
        <AspectBreakdown counts={aspectCounts} />

        <div className="space-y-1">
          {deckEntries.length === 0 ? (
            <div className="rounded-md border border-dashed border-border/60 p-4 text-center text-xs text-muted-foreground">
              No cards yet
            </div>
          ) : (
            deckEntries.map(({ card, count }) => (
              <CardListItem
                card={card}
                count={count}
                disableInc={count >= (card.isUnique ? 1 : card.deckLimit)}
                key={card.id}
                onDec={dec}
                onInc={inc}
              />
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
