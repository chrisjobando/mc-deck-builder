import { describe, expect, it } from 'vitest';

import { applySwaps, optimizeTeam } from '@/lib/teamOptimizer';
import { WARLOCK_ID } from '@/lib/utils';

import type { BuilderCard } from '@/lib/builder-data';
import type { PlanningSeat } from '@/lib/teamOptimizer';

function card(id: string, overrides: Partial<BuilderCard> = {}): BuilderCard {
  return {
    allIds: [id],
    aspect: 'Basic',
    deckLimit: 3,
    heroId: null,
    id,
    isUnique: false,
    name: id,
    packQuantities: { core: 1 },
    quantity: 1,
    setType: null,
    traits: null,
    type: 'event',
    ...overrides,
  } as BuilderCard;
}

function seat(
  id: string,
  cards: Record<string, number>,
  options: Partial<PlanningSeat> = {}
): PlanningSeat {
  return {
    id,
    name: id,
    aspects: ['Justice'],
    cards: Object.entries(cards).map(([cardId, quantity]) => ({ cardId, quantity })),
    hero: { id, isMultiAspect: false },
    reserved: [],
    signatures: [],
    ...options,
  };
}

describe('optimizeTeam', () => {
  it('avoids unique allies matching an identity even before that seat saves a deck', () => {
    const pool = [card('ally', { isUnique: true, name: 'Pilot' }), card('other')];
    const players = [
      seat('one', { ally: 1 }),
      seat(
        'two',
        {},
        {
          hero: { id: 'hero', isMultiAspect: false, identities: [{ name: 'Pilot', traits: null }] },
        }
      ),
    ];
    const plan = optimizeTeam(players, pool, { core: 1 }, () => 1);
    expect(plan.conflicts[0].message).toContain('matching identity');
    expect(plan.swaps).toMatchObject([{ seatId: 'one', from: 'ally', to: 'other' }]);
  });
  it('allocates across printings, protects reservations by canonical ID and never spends the sideboard', () => {
    const pool = [
      card('a', { allIds: ['a', 'b'], packQuantities: { core: 1, expansion: 2 } }),
      card('c', { allIds: ['c', 'd'], packQuantities: { core: 2 } }),
    ];
    const seats = [
      seat('one', { a: 3 }, { reserved: ['b'] }),
      seat('two', { b: 2, d: 1 }, { sideboard: [{ cardId: 'b', quantity: 2 }] }),
    ];
    const before = structuredClone(seats);
    const score = (id: string, candidate: BuilderCard) =>
      id === 'two' && candidate.id === 'a' ? 1 : 0;
    const plan = optimizeTeam(seats, pool, { core: 2, expansion: 1 }, score);
    expect(plan.swaps).toMatchObject([{ seatId: 'two', from: 'b', to: 'd' }]);
    expect(plan.conflicts).toMatchObject([{ cardId: 'a', resolved: true }]);
    expect(applySwaps(seats[1].cards, plan.swaps)).toEqual([
      { cardId: 'b', quantity: 1 },
      { cardId: 'd', quantity: 2 },
    ]);
    expect(optimizeTeam(seats, pool, { core: 1, expansion: 2 }, score)).toEqual({
      conflicts: [],
      swaps: [],
    });
    expect(seats).toEqual(before);
  });

  it('compares keep value against the replacement value for each seat, not just input order', () => {
    const seats = [seat('one', { a: 1 }), seat('two', { a: 1 })];
    const pool = [card('a'), card('b')];
    const plan = optimizeTeam(seats, pool, { core: 1 }, (id, candidate, replacing) => {
      if (!replacing) return id === 'two' ? 0.95 : 0.5;
      expect([candidate.id, replacing.id]).toEqual(['b', 'a']);
      return 0.5;
    });
    expect(plan.swaps).toMatchObject([{ seatId: 'one', from: 'a', to: 'b' }]);
    const second = optimizeTeam(seats, pool, { core: 1 }, (id, _, replacing) =>
      replacing ? (id === 'one' ? 0.1 : 1) : id === 'one' ? 0.5 : 0.95
    );
    expect(second.swaps).toMatchObject([{ seatId: 'two' }]);
  });

  it('keeps a scarce card in the only deck with no legal substitute', () => {
    const plan = optimizeTeam(
      [seat('one', { a: 1 }), seat('two', { a: 1 }, { aspects: ['Protection'] })],
      [card('a'), card('b', { aspect: 'Justice' })],
      { core: 1 },
      (id) => (id === 'one' ? 1 : 0)
    );
    expect(plan.swaps).toMatchObject([{ seatId: 'one', to: 'b' }]);
  });

  it('reroutes the first match so a constrained second deck can use the last copy', () => {
    const seats = [seat('one', { a: 1 }), seat('two', { b: 1 }, { aspects: ['Protection'] })];
    const pool = [
      card('a', { packQuantities: {} }),
      card('b', { packQuantities: {} }),
      card('shared'),
      card('fallback', { aspect: 'Justice' }),
    ];
    const score = (id: string, candidate: BuilderCard) =>
      candidate.id === 'shared' ? (id === 'one' ? 1 : 0.9) : 0.5;
    const result = optimizeTeam(seats, pool, { core: 1 }, score);
    expect(result.swaps).toMatchObject([
      { seatId: 'one', to: 'fallback' },
      { seatId: 'two', to: 'shared' },
    ]);
    expect(result.conflicts.every((item) => item.resolved)).toBe(true);
    expect(optimizeTeam(seats, pool, { core: 1 }, score)).toEqual(result);
  });

  it('ignores unusable ranker output without losing the other matches', () => {
    const pool = [
      card('a', { packQuantities: {} }),
      card('b', { packQuantities: {} }),
      card('x'),
      card('y', { packQuantities: { core: 2 } }),
    ];
    const result = optimizeTeam([seat('one', { a: 1, b: 1 })], pool, { core: 1 }, (_, candidate) =>
      candidate.id === 'x' ? NaN : 0
    );
    expect(result.swaps.map(({ to }) => to)).toEqual(['y', 'y']);
  });

  it('reserves a fixed signature title even without an owned kit, and reports immovable collisions', () => {
    const signature = card('kit', { heroId: 'one', isUnique: true, name: 'Leader' });
    const pool = [
      card('ally', { isUnique: true, name: 'Leader' }),
      card('other', { isUnique: true, name: 'Leader' }),
      card('fallback'),
    ];
    const one = seat('one', {}, { signatures: [signature] });
    const two = seat('two', { ally: 1 });
    const plan = optimizeTeam([one, two], pool, { core: 2 }, () => 1);
    expect(plan.swaps).toMatchObject([{ seatId: 'two', from: 'ally', to: 'fallback' }]);
    expect(plan.conflicts).toMatchObject([{ resolved: true }]);
    expect(plan.conflicts[0].message).toContain('signature');
    two.reserved = ['ally'];
    const blocked = optimizeTeam([one, two], pool, { core: 2 }, () => 1);
    expect(blocked.swaps).toEqual([]);
    expect(blocked.conflicts).toMatchObject([{ resolved: false }]);
    expect(blocked.conflicts[0].message).toContain('reserved');
    const three = seat('three', {}, { signatures: [{ ...signature, id: 'kit3' }] });
    expect(optimizeTeam([one, three], [], {}, () => 0).conflicts).toMatchObject([
      { resolved: false },
    ]);
  });

  it('does not offer an implicit kit card as spare stock even without hero metadata', () => {
    const kit = card('kit');
    const one = seat('one', { missing: 1 }, { signatures: [kit] });
    const pool = [kit, card('missing', { packQuantities: {} })];
    const plan = optimizeTeam([one], pool, { core: 1 }, () => 1);
    expect(plan.swaps).toEqual([]);
    expect(plan.conflicts).toMatchObject([{ cardId: 'missing', resolved: false }]);
  });

  it('removes the unowned version of a duplicate unique even if its keep value is higher', () => {
    const pool = [
      card('a', { isUnique: true, name: 'Ally', packQuantities: {} }),
      card('b', { isUnique: true, name: 'Ally' }),
      card('c'),
    ];
    const result = optimizeTeam(
      [seat('one', { a: 1 }), seat('two', { b: 1 })],
      pool,
      { core: 1 },
      (_, candidate) => (candidate.id === 'a' ? 1 : 0)
    );
    expect(result.swaps).toMatchObject([{ from: 'a', to: 'c' }]);
    expect(result.conflicts).toMatchObject([{ resolved: true }]);
  });

  it('returns partial repairs without double-spending a unique title or overflowing a deck limit', () => {
    const pool = [
      card('a', { packQuantities: {} }),
      card('b', { isUnique: true, name: 'Leader' }),
      card('c', { isUnique: true, name: 'Leader' }),
      card('d', { deckLimit: 2, packQuantities: { core: 3 } }),
    ];
    const one = seat('one', { a: 3, d: 1 });
    const result = optimizeTeam([one], pool, { core: 2 }, () => 1);
    expect(result.swaps).toHaveLength(2);
    expect(result.swaps.filter(({ to }) => to === 'd')).toHaveLength(1);
    expect(result.conflicts).toMatchObject([{ cardId: 'a', resolved: false }]);
    const cards = applySwaps(one.cards, result.swaps);
    expect(cards.find(({ cardId }) => cardId === 'a')?.quantity).toBe(1);
    expect(cards.find(({ cardId }) => cardId === 'd')?.quantity).toBe(2);
  });

  it('preserves aspect balance, Warlock singleton limits, and excludes hero kits and special sets', () => {
    const one = seat(
      'one',
      { a: 1, j: 1, l: 1, p: 1, full: 1 },
      {
        aspects: ['Aggression', 'Justice', 'Leadership', 'Protection'],
        hero: { id: WARLOCK_ID, isMultiAspect: true },
      }
    );
    const pool = [
      card('a', { aspect: 'Aggression', packQuantities: {} }),
      card('j', { aspect: 'Justice' }),
      card('l', { aspect: 'Leadership' }),
      card('p', { aspect: 'Protection' }),
      card('full', { aspect: 'Basic' }),
      card('basic'),
      card('kit', { aspect: 'Aggression', heroId: WARLOCK_ID }),
      card('special', { aspect: 'Aggression', setType: 'Weather Deck' }),
      card('legal', { aspect: 'Aggression' }),
    ];
    const plan = optimizeTeam([one], pool, { core: 3 }, () => 1);
    expect(plan.swaps).toMatchObject([{ from: 'a', to: 'legal' }]);
    const basic = seat('one', { gone: 1, full: 1 }, { hero: one.hero, aspects: one.aspects });
    const options = [...pool, card('gone', { packQuantities: {} })];
    expect(optimizeTeam([basic], options, { core: 3 }, () => 1).swaps).toMatchObject([
      { from: 'gone', to: 'basic' },
    ]);
  });

  it('can replace a balanced pair with Basics but never suggests half the pair', () => {
    const spiderWoman = seat(
      'spider-woman',
      { a: 1, b: 1 },
      {
        hero: { id: 'spider-woman', isMultiAspect: true },
        aspects: ['Justice', 'Aggression'],
      }
    );
    const pool = [
      card('a', { aspect: 'Aggression', packQuantities: {} }),
      card('b', { aspect: 'Justice', packQuantities: {} }),
      card('basic'),
    ];
    const plan = optimizeTeam([spiderWoman], pool, { core: 2 }, () => 1);
    expect(applySwaps(spiderWoman.cards, plan.swaps)).toEqual([{ cardId: 'basic', quantity: 2 }]);
    const short = optimizeTeam([spiderWoman], pool, { core: 1 }, () => 1);
    expect(short.swaps).toEqual([]);
    expect(short.conflicts.map(({ resolved }) => resolved)).toEqual([false, false]);
  });

  it('shares the off-aspect allowance across swaps and retries the remainder in aspect', () => {
    const gamora = seat(
      'gamora',
      { a: 2, b: 3, c: 2 },
      {
        hero: { id: '18001a', isMultiAspect: false },
      }
    );
    const traits = { aspect: 'Aggression', traits: 'Attack.' };
    const pool = [
      card('a', { packQuantities: {} }),
      card('b', traits),
      card('c', traits),
      card('d', traits),
      card('invalid', { aspect: 'Aggression', type: 'upgrade' }),
      card('fallback'),
    ];
    const result = optimizeTeam([gamora], pool, { core: 3 }, (_, candidate) =>
      candidate.id === 'fallback'
        ? 0
        : candidate.id === 'd'
          ? 0.9
          : candidate.id === 'invalid'
            ? 1
            : 0.1
    );
    expect(result.swaps).toMatchObject([
      { from: 'a', to: 'd' },
      { from: 'a', to: 'fallback' },
    ]);
    expect(result.conflicts).toMatchObject([{ resolved: true }]);
  });
});

it('applies one copy at a time, drops empty entries and cannot mint a card from a stale review', () => {
  const original = [{ cardId: 'a', quantity: 2 }];
  const swap = { seatId: 'one', from: 'a', to: 'b', reason: 'shortage' };
  expect(applySwaps(original, [swap, swap, swap])).toEqual([{ cardId: 'b', quantity: 2 }]);
  expect(original).toEqual([{ cardId: 'a', quantity: 2 }]);
});
