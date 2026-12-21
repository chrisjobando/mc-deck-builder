import { expect, it, vi } from 'vitest';

import { readInputs } from '@/components/builder/suggestionInputs';
import { createSuggestionPlan } from '@/components/builder/suggestionPlan';
import { EMPTY_RECOMMENDATIONS } from '@/lib/recommendationContext';

import type { BuilderCard } from '@/lib/builder-data';
import type { PlanningSeat } from '@/lib/teamOptimizer';

function card(id: string, fields: Partial<BuilderCard> = {}): BuilderCard {
  return {
    allIds: [id],
    aspect: 'Basic',
    cost: 1,
    deckLimit: 3,
    id,
    isUnique: false,
    name: id,
    packQuantities: { core: 1 },
    quantity: 1,
    type: 'event',
    ...fields,
  } as BuilderCard;
}

function seat(id: string, fields: Partial<PlanningSeat> = {}): PlanningSeat {
  return {
    aspects: ['Justice'],
    cards: [],
    hero: { id, isMultiAspect: false },
    id,
    name: id,
    reserved: [],
    signatures: [],
    ...fields,
  };
}

const solo = {
  data: EMPTY_RECOMMENDATIONS,
  me: 'me',
  modules: [],
  products: null,
  team: false,
  villain: null,
};

it('offers legal additions to a partial Cyclops draft but holds back the last sideboard copy', () => {
  const pool = [
    card('held', { allIds: ['held', 'other'] }),
    card('ally', { type: 'ally', aspect: 'Leadership', traits: 'X-Men.' }),
    card('event', { aspect: 'Leadership', traits: 'X-Men.' }),
    card('kit', { heroId: '33001a', quantity: 15 }),
  ];
  const me = seat('me', {
    hero: { id: '33001a', isMultiAspect: false },
    sideboard: [{ cardId: 'other', quantity: 1 }],
    signatures: [pool[3]],
  });
  const input = { ...solo, seats: [me], pool };
  const plan = createSuggestionPlan({ ...input, products: { core: 1 } });
  expect(plan.options('', {}, [])).toMatchObject([{ next: [{ cardId: 'ally', quantity: 1 }] }]);
  expect(plan.compare('other')).toMatchObject({ supply: 1, used: 1 });
  expect(createSuggestionPlan(input).compare('held')?.supply).toBeNull();
  expect(createSuggestionPlan(input).options('', {}, [])).toHaveLength(2);
  expect(me.cards).toEqual([]);
});

it('checks printed identity requirements in personal and shared recommendations', () => {
  const pool = [
    card('absent', { packQuantities: {} }),
    card('flight', { text: 'Play only if your identity has the [[Aerial]] trait.' }),
    card('magic', { text: 'Play only if you have the [[Mystic]] trait.' }),
    card('smart', { text: 'Play only if your identity has the [[Champion]] or [[Genius]] trait.' }),
    card('heavy', { text: 'Play only if your identity has at least 14 printed hit points.' }),
  ];
  const me = seat('me', {
    hero: {
      id: 'hero',
      health: 10,
      isMultiAspect: false,
      identities: [{ name: 'Alter ego', traits: 'Genius.' }],
    },
    cards: [{ cardId: 'absent', quantity: 1 }],
    signatures: [
      card('kit', { heroId: 'hero', type: 'upgrade', text: 'You gain the [[Aerial]] trait.' }),
    ],
  });
  const plan = createSuggestionPlan({
    ...solo,
    pool,
    seats: [me],
    products: { core: 1 },
    team: true,
  });
  expect(
    plan
      .options('absent', {}, [])
      .map(({ card }) => card.id)
      .sort()
  ).toEqual(['flight', 'smart']);
  expect(['flight', 'smart']).toContain(plan.swaps[0].to);
});

it('keeps multi-aspect replacements balanced and respects protected titles across printings', () => {
  const pool = [
    card('first', { aspect: 'Leadership' }),
    card('second', { aspect: 'Justice', allIds: ['second', 'reprint'] }),
    card('alternative', { aspect: 'Leadership' }),
    card('justice', { aspect: 'Justice' }),
    card('basic'),
  ];
  const me = seat('me', {
    aspects: ['Leadership', 'Justice'],
    cards: [
      { cardId: 'first', quantity: 1 },
      { cardId: 'second', quantity: 1 },
    ],
    hero: { id: 'hero', isMultiAspect: true },
    reserved: ['reprint'],
  });
  const plan = createSuggestionPlan({ ...solo, seats: [me], pool });
  expect(plan.options('first', {}, [])).toMatchObject([{ card: { id: 'alternative' } }]);
  expect(plan.options('second', {}, [])).toEqual([]);
  expect(plan.options('', {}, [])).toMatchObject([{ card: { id: 'basic' } }]);
});

it('plans only my share, excludes a teammate’s unique signature, and separates private feedback', () => {
  const pool = [
    card('mine', { packQuantities: {} }),
    card('theirs', { packQuantities: {} }),
    card('one'),
    card('two'),
    card('ally', { name: 'Kit ally', isUnique: true }),
  ];
  const seats = [
    seat('me', { cards: [{ cardId: 'mine', quantity: 1 }] }),
    seat('other', {
      cards: [{ cardId: 'theirs', quantity: 1 }],
      signatures: [card('kit', { heroId: 'other', isUnique: true, name: 'Kit ally' })],
    }),
  ];
  const input = { ...solo, pool, seats, team: true, products: { core: 1 } };
  const plan = createSuggestionPlan(input);
  expect(plan.compare('ally')).toMatchObject({ uniqueInUse: true, used: 0 });
  expect(plan.swaps).toHaveLength(2);
  expect(plan.proposed).toEqual([{ cardId: plan.own[0].to, quantity: 1 }]);
  expect(plan.options('mine', { one: -2, two: 2 }, []).map(({ card }) => card.id)).toEqual([
    'two',
    'one',
  ]);
  expect(
    createSuggestionPlan({ ...input, data: { ...solo.data, preferences: { two: 1 } } }).swaps
  ).toEqual(plan.swaps);
  expect(createSuggestionPlan({ ...input, products: {} }).options('mine', {}, [])).toEqual([]);
});

it('separates unresolved conflicts from my swaps and compares shared supply across printings', () => {
  const pool = [
    card('shared', { allIds: ['shared', 'old'], text: 'Deal 3 damage.' }),
    card('protected', { packQuantities: {} }),
    card('spare', { text: 'Remove 2 threat.' }),
  ];
  const mine = seat('me', {
    cards: [{ cardId: 'old', quantity: 1 }],
    sideboard: [{ cardId: 'spare', quantity: 1 }],
  });
  const other = seat('peer', {
    cards: [
      { cardId: 'shared', quantity: 2 },
      { cardId: 'protected', quantity: 1 },
    ],
    reserved: ['shared', 'protected'],
  });
  const input = { ...solo, pool, seats: [mine, other], team: true, products: { core: 2 } };
  const plan = createSuggestionPlan(input);
  expect(plan.conflicts).toHaveLength(2);
  expect(plan.discussion).toMatchObject([{ cardId: 'protected' }]);
  expect(plan.own).toMatchObject([{ from: 'shared', to: 'spare', seatId: 'me' }]);
  expect(plan.compare('old')).toMatchObject({ roles: ['damage'], used: 3, supply: 2 });
  expect(plan.compare('spare')).toMatchObject({ roles: ['thwart'], used: 0, supply: 2 });
  const privateDraft = createSuggestionPlan({
    ...input,
    seats: [{ ...mine, sideboard: [{ cardId: 'unknown', quantity: 1 }] }, other],
  });
  expect(privateDraft.swaps).toEqual(plan.swaps);
  expect(privateDraft.proposed).toBeNull();
  const reserved = createSuggestionPlan({
    ...input,
    seats: [{ ...mine, reserved: ['old'] }, other],
  });
  expect(reserved.stamp).not.toBe(plan.stamp);
  expect(reserved.discussion).toHaveLength(2);
  expect(reserved.proposed).toBeNull();
});

it('rejects sign-in redirects and malformed inputs but accepts a fresh private retry', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 302 }))
    .mockResolvedValueOnce(Response.json({ ...EMPTY_RECOMMENDATIONS, sets: { a: null } }))
    .mockResolvedValueOnce(Response.json(EMPTY_RECOMMENDATIONS));
  vi.stubGlobal('fetch', request);
  try {
    const { signal } = new AbortController();
    await expect(readInputs('viewer', signal, 'team')).rejects.toMatchObject({ status: 302 });
    await expect(readInputs('viewer', signal, 'team')).rejects.toThrow('Invalid suggestions');
    await expect(readInputs('viewer', signal, 'team')).resolves.toEqual(EMPTY_RECOMMENDATIONS);
    expect(request).toHaveBeenLastCalledWith('/api/builder/recommendations?view=team', {
      cache: 'no-store',
      headers: { 'X-Builder-Viewer': 'viewer' },
      redirect: 'manual',
      signal,
    });
  } finally {
    vi.unstubAllGlobals();
  }
});
