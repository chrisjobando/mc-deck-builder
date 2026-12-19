import { expect, it } from 'vitest';

import { matchesPoolFilters } from '@/lib/cardPool';

const card = {
  aspect: 'Justice',
  cost: 4,
  name: 'Clear the Area',
  text: 'Remove threat.',
  traits: 'Thwart.',
  type: 'event',
};
const filters = { costs: [], origin: '', query: '', types: [] };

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
