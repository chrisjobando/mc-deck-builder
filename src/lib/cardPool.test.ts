import { expect, it } from 'vitest';

import { browseQuantities, filterBrowsePacks, matchesPoolFilters } from '@/lib/cardPool';

const card = {
  aspect: 'Justice',
  cost: 4,
  name: 'Clear the Area',
  text: 'Remove threat.',
  traits: 'Thwart.',
  type: 'event',
};
const filters = { costs: [], origin: '', query: '', types: [] };

it('counts each printing within its product without duplicating the representative stack', () => {
  const names = new Map([
    ['core', 'Core Set'],
    ['qsv', 'Quicksilver'],
    ['mts', 'The Mad Titan’s Shadow'],
  ]);
  expect(
    browseQuantities({ quantity: 3, packQuantities: { core: 3, qsv: 2, mts: 1 } }, names)
  ).toEqual({
    quantity: 3,
    quantitiesByPack: { 'Core Set': 3, Quicksilver: 2, 'The Mad Titan’s Shadow': 1 },
  });
  expect(browseQuantities({ quantity: 1, packQuantities: { core: 2 } }, names)).toEqual({
    quantity: 2,
  });
  expect(browseQuantities({ quantity: 4, packQuantities: {} }, names)).toEqual({ quantity: 4 });
});

it('matches any selected pack once and uses the matching printing for a single product', () => {
  const reprint = {
    name: 'Armored Vest',
    packs: ['Core Set', 'Quicksilver', 'The Mad Titan’s Shadow'],
    quantitiesByPack: { 'Core Set': 3, Quicksilver: 2, 'The Mad Titan’s Shadow': 1 },
    quantity: 3,
  };
  const cards = [
    reprint,
    { name: 'Warlock', packs: ['Quicksilver'], quantity: 1 },
    { name: 'Mockingbird', packs: ['Core Set'], quantity: 1 },
  ];
  const both = filterBrowsePacks(cards, new Set(['Core Set', 'Quicksilver']));
  expect(both.map((card) => card.name)).toEqual(['Armored Vest', 'Warlock', 'Mockingbird']);
  const one = filterBrowsePacks(cards, new Set(['Quicksilver', 'Drax']));
  expect(one.map((card) => card.quantity)).toEqual([2, 1]);
  expect(filterBrowsePacks(cards, new Set())).toEqual(cards);
  expect(reprint.quantity).toBe(3);
});

it('combines origin, type and cost while matching any selected value within a row', () => {
  const choices = { ...filters, origin: 'Justice', types: ['ally', 'event'], costs: [0, 4] };
  for (const query of [' clear ', 'THWART', 'remove threat']) {
    expect(matchesPoolFilters(card, { ...choices, query })).toBe(true);
  }
  expect(matchesPoolFilters(card, { ...choices, query: 'defense' })).toBe(false);
  expect(matchesPoolFilters({ ...card, aspect: 'Basic' }, choices)).toBe(false);
  expect(matchesPoolFilters({ ...card, type: 'support' }, choices)).toBe(false);
  expect(matchesPoolFilters({ ...card, cost: 5 }, choices)).toBe(false);
});

it('separates 4 from 5+ and never counts costless or variable-cost cards as free', () => {
  const cards = [null, -1, 0, 4, 5, 6].map((cost) => ({ ...card, cost }));
  const matching = (costs: number[]) =>
    cards
      .filter((item) => matchesPoolFilters(item, { ...filters, costs }))
      .map((item) => item.cost);
  expect(matching([5])).toEqual([5, 6]);
  expect(matching([0, 4])).toEqual([0, 4]);
  expect(matching([])).toEqual([null, -1, 0, 4, 5, 6]);
});
