import { expect, it } from 'vitest';

import { costBucket } from '@/lib/cardFormatting';
import { deckHighlights, deckStats, groupDeckEntries } from '@/lib/deckStats';

it('fans distinct illustrated cards with unique allies first, then highest costs', () => {
  const cards = Array.from({ length: 9 }, (_, i) => ({
    name: `Card ${i}`,
    type: i === 1 ? 'ally' : 'event',
    isUnique: i <= 1,
    imageUrl: i === 8 ? null : 'art',
    cost: i,
  }));
  const lookup = new Map(cards.map((card) => [card.name, card]));
  lookup.set('reprint', cards[1]);
  const entries = [...lookup.keys(), 'unknown'].map((cardId) => ({ cardId, quantity: 2 }));
  expect(deckHighlights(entries, lookup).map((card) => card.cost)).toEqual([1, 7, 6, 5, 4, 3]);
});

it('groups chosen copies by type without reordering saved entries or losing unknown cards', () => {
  const lookup = new Map([
    ['s1', { name: 'Helicarrier', type: 'support' }],
    ['s2', { name: 'The Bifrost', type: 'support' }],
    ['a', { name: 'Mockingbird', type: 'ally' }],
  ]);
  const deck = [
    { cardId: 's1', quantity: 2 },
    { cardId: 'missing', quantity: 1 },
    { cardId: 'a', quantity: 1 },
    { cardId: 's2', quantity: 1 },
  ];
  const groups = groupDeckEntries(deck, lookup);
  expect(
    groups.map(({ type, count, entries }) => [type, count, entries.map((e) => e.cardId)])
  ).toEqual([
    ['ally', 1, ['a']],
    ['support', 3, ['s2', 's1']],
    ['unknown', 1, ['missing']],
  ]);
  expect(deck.map((e) => e.cardId)).toEqual(['s1', 'missing', 'a', 's2']);
});

it('keeps unpriced cards out of the zero-cost filter and groups high costs under 4+', () => {
  const cards = [
    { cost: null, type: 'resource' },
    { cost: null, type: 'event' },
    { cost: 0, type: 'event' },
    { cost: 5, type: 'ally' },
  ];
  expect(cards.map(costBucket)).toEqual([null, null, 0, 4]);
});

it('weights costs and resource icons by copies, including zero-cost cards but not costless resources in the mean', () => {
  const card = {
    aspect: 'Justice',
    cost: 6,
    resourceEnergy: null,
    resourceMental: 1,
    resourcePhysical: null,
    resourceWild: null,
    type: 'event',
  };
  const resource = { ...card, aspect: 'Basic', cost: null, type: 'resource', resourceMental: 2 };
  const lookup = new Map<string, typeof card | typeof resource>([
    ['a', card],
    ['b', resource],
  ]);
  const stats = deckStats(
    [
      { cardId: 'a', quantity: 2 },
      { cardId: 'b', quantity: 1 },
    ],
    lookup,
    [{ ...card, quantity: 1, cost: 0, aspect: null }]
  );
  expect(stats).toEqual({
    aspects: { Justice: 2, Basic: 1 },
    averageCost: 4,
    costs: { 0: 1, 1: 0, 2: 0, 3: 0, 4: 2 },
    resources: { energy: 0, mental: 5, physical: 0, wild: 0 },
    types: { event: 3, resource: 1 },
  });
});
