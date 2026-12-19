import { expect, it } from 'vitest';

import { costBucket } from '@/lib/cardFormatting';
import { deckStats } from '@/lib/deckStats';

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
