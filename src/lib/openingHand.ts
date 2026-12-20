import { costBucket } from '@/lib/cardFormatting';
import { MAX_DECK_SIZE } from '@/lib/deckRules';

import type { DeckCard, HeroIdentity } from '@/lib/db';
import type { DeckJson } from '@/lib/types';

type HandCard = Pick<
  DeckCard,
  'cost' | 'resourceEnergy' | 'resourceMental' | 'resourcePhysical' | 'resourceWild' | 'type'
>;

function combinations(n: number, k: number) {
  if (k > n) return 0;
  let count = 1;
  for (let i = 1; i <= Math.min(k, n - k); i++) count = (count * (n - i + 1)) / i;
  return count;
}

/** Probability of at least one copy from each disjoint group in a fresh draw. */
export function drawOdds(size: number, draws: number, groups: number[]) {
  const other = size - groups.reduce((sum, copies) => sum + copies, 0);
  if (draws > size || draws < 0 || other < 0 || groups.some((copies) => copies < 0)) {
    throw new RangeError('Draws and card groups must fit the deck.');
  }
  if (groups.length > draws) return 0;

  // ways[n] counts n-card subsets that already contain every group processed so far.
  let ways = Array.from({ length: draws + 1 }, (_, n) => combinations(other, n));
  for (const copies of groups) {
    ways = ways.map((_, n) => {
      let count = 0;
      for (let k = 1; k <= Math.min(n, copies); k++) {
        count += combinations(copies, k) * ways[n - k];
      }
      return count;
    });
  }
  return ways[draws] / combinations(size, draws);
}

export function drawPile<
  T extends Pick<DeckCard, 'heroId' | 'isPermanent' | 'quantity' | 'setType'>,
>(entries: DeckJson, lookup: ReadonlyMap<string, T>, signatures: T[]) {
  const pile: T[] = [];
  function add(card: T, quantity: number) {
    if (card.isPermanent) return true;
    if (pile.length + quantity > MAX_DECK_SIZE) return false;
    for (let i = 0; i < quantity; i++) pile.push(card);
    return true;
  }
  for (const card of signatures) {
    if (!add(card, card.quantity)) return null;
  }
  for (const { cardId, quantity } of entries) {
    const card = lookup.get(cardId);
    if (!card || card.heroId || card.setType || !add(card, quantity)) return null;
  }
  return pile;
}

export function handResources(hand: HandCard[]) {
  const icons = hand.reduce((sum, card) => sum + printedIcons(card), 0);
  const priced = hand.filter((card) => costBucket(card) !== null);
  const covered = priced.filter(
    (card) => card.cost !== null && card.cost <= icons - printedIcons(card)
  ).length;
  return { covered, icons, priced: priced.length };
}

export function mulligan<T>(shuffled: T[], size: number, selected: ReadonlySet<number>) {
  if (size + selected.size > shuffled.length) throw new RangeError('Not enough cards to redraw.');
  let next = size;
  return shuffled
    .slice(0, size)
    .map((card, index) => (selected.has(index) ? shuffled[next++] : card));
}

export function openingHandSize(
  identities: Pick<HeroIdentity, 'handSize' | 'id' | 'identityType'>[]
) {
  const alter = identities
    .filter(({ identityType }) => identityType.startsWith('alter_ego'))
    .sort((a, b) => a.id.localeCompare(b.id))[0];
  return alter?.handSize && alter.handSize > 0 ? alter.handSize : null;
}

export function percentage(value: number) {
  if (value === 0 || value === 1) return `${value * 100}%`;
  if (value < 0.001) return '<0.1%';
  if (value > 0.999) return '>99.9%';
  return `${(value * 100).toFixed(1)}%`;
}

export function printedIcons(card: HandCard) {
  return (
    (card.resourceEnergy ?? 0) +
    (card.resourceMental ?? 0) +
    (card.resourcePhysical ?? 0) +
    (card.resourceWild ?? 0)
  );
}

export function shuffle<T>(pile: T[]) {
  const cards = [...pile];
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}
