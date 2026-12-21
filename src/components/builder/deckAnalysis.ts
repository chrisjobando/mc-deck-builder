import { deckStats } from '@/lib/deckStats';
import { drawPile } from '@/lib/openingHand';

import type { BuilderCard } from '@/lib/builder-data';
import type { DeckJson } from '@/lib/types';

export function deckSwap(before: DeckJson, after: DeckJson) {
  const changes = new Map(before.map(({ cardId, quantity }) => [cardId, -quantity]));
  for (const { cardId, quantity } of after) {
    changes.set(cardId, (changes.get(cardId) ?? 0) + quantity);
  }
  const changed = [...changes].filter(([, delta]) => delta !== 0);
  if (changed.length !== 2) return null;
  const from = changed.find(([, delta]) => delta === -1);
  const to = changed.find(([, delta]) => delta === 1);
  return from && to ? { from: from[0], to: to[0] } : null;
}

export function getDeckStats(
  cards: DeckJson,
  lookup: ReadonlyMap<string, BuilderCard>,
  kit: BuilderCard[],
  pile?: BuilderCard[] | null
) {
  if (!cards.every(({ cardId }) => lookup.has(cardId))) return null;
  return {
    ...deckStats(cards, lookup, kit),
    pile: pile === undefined ? drawPile(cards, lookup, kit) : pile,
  };
}

export function highlightChanges(elements: Element[]) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches || !Element.prototype.animate || !elements.length) return;
  const cues = elements.map((element) =>
    element.animate(
      [{ backgroundColor: 'color-mix(in srgb, var(--ring) 35%, var(--secondary))', offset: 0 }],
      450
    )
  );
  const stop = () => cues.forEach((cue) => cue.cancel());
  reduced.addEventListener('change', stop);
  return () => {
    reduced.removeEventListener('change', stop);
    stop();
  };
}
