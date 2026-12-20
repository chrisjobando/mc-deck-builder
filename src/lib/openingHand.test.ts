import { expect, it } from 'vitest';

import {
  drawOdds,
  drawPile,
  handResources,
  mulligan,
  openingHandSize,
  shuffle,
} from '@/lib/openingHand';

it('uses the starting alter-ego form rather than hero or later versions', () => {
  const hero = { id: 'a', identityType: 'hero', handSize: 4 };
  const first = { id: 'b', identityType: 'alter_ego', handSize: 5 };
  expect(openingHandSize([hero, { ...first, id: 'd', handSize: 6 }, first])).toBe(5);
  expect(openingHandSize([hero])).toBeNull();
});

it('deals only chosen copies and the signature kit, not entire pack quantities or permanents', () => {
  const card = { heroId: null, isPermanent: false, quantity: 3, setType: null };
  const kit = { ...card, heroId: 'hero', quantity: 2, setType: 'hero' };
  const permanent = { ...card, isPermanent: true };
  const lookup = new Map<string, typeof card | typeof kit>([
    ['a', card],
    ['b', permanent],
    ['hero', kit],
  ]);
  const deck = [
    { cardId: 'a', quantity: 1 },
    { cardId: 'b', quantity: 1 },
  ];
  expect(drawPile(deck, lookup, [kit])).toEqual([kit, kit, card]);
  expect(drawPile([{ cardId: 'hero', quantity: 1 }], lookup, [kit])).toBeNull();
  expect(drawPile([{ cardId: 'a', quantity: Number.MAX_SAFE_INTEGER }], lookup, [kit])).toBeNull();
});

it('keeps unselected physical copies in place and draws only from the remaining cards', () => {
  const order = ['a1', 'a2', 'b', 'c', 'd'];
  expect(mulligan(order, 3, new Set([0, 2]))).toEqual(['c', 'a2', 'd']);
  expect(() => mulligan(order, 3, new Set([0, 1, 2]))).toThrow(RangeError);
  expect(shuffle(order).sort()).toEqual(['a1', 'a2', 'b', 'c', 'd']);
  expect(order).toEqual(['a1', 'a2', 'b', 'c', 'd']);
});

it('counts hands containing every selected title without treating draws as independent', () => {
  expect(drawOdds(40, 6, [1])).toBeCloseTo(0.15);
  expect(drawOdds(40, 6, [2])).toBeCloseTo(1 - (34 * 33) / (40 * 39));
  expect(drawOdds(5, 3, [2, 2])).toBeCloseTo(8 / 10);
  expect(drawOdds(40, 6, [1, 1])).toBeCloseTo((6 * 5) / (40 * 39));
  expect(drawOdds(40, 1, [3, 1])).toBe(0);
  expect(drawOdds(40, 40, [3, 1, 2])).toBe(1);
  expect(drawOdds(40, 6, [0])).toBe(0);
});

it('cannot pay a card with itself and ignores variable or absent costs', () => {
  const card = {
    type: 'event',
    cost: 3,
    resourcePhysical: 1,
    resourceEnergy: null,
    resourceMental: null,
    resourceWild: null,
  };
  const resource = { ...card, type: 'resource', cost: null, resourcePhysical: 2 };
  expect(handResources([card, resource])).toEqual({ covered: 0, icons: 3, priced: 1 });
  expect(handResources([card, resource, { ...card, cost: -1 }, { ...card, cost: 0 }])).toEqual({
    covered: 2,
    icons: 5,
    priced: 2,
  });
});
