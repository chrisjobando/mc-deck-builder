import { expect, it } from 'vitest';

import { cardRoles, createRanker, similarity } from '@/lib/cardIntelligence';

import type { BuilderCard } from '@/lib/builder-data';

function card(fields: Partial<BuilderCard>): BuilderCard {
  return {
    allIds: [],
    aspect: 'Basic',
    attack: null,
    attackConsequential: null,
    baseThreat: null,
    baseThreatFixed: false,
    baseThreatStar: false,
    cost: 1,
    deckLimit: 3,
    health: null,
    heroId: null,
    id: 'new',
    imageUrl: null,
    isPermanent: false,
    isUnique: false,
    name: 'New card',
    packCode: null,
    packCodes: [],
    packName: null,
    packQuantities: {},
    packs: [],
    quantity: 1,
    resourceEnergy: null,
    resourceMental: null,
    resourcePhysical: null,
    resourceWild: null,
    setPosition: null,
    setType: null,
    text: null,
    thwart: null,
    thwartConsequential: null,
    traits: null,
    type: 'event',
    ...fields,
  };
}

it('distinguishes incoming damage from attacks and combines independent effects', () => {
  const response = card({ text: 'When a minion attacks you, prevent 2 damage. Draw a card.' });
  expect(cardRoles(response)).toMatchObject({ damage: 0, defense: 1, minions: 1, draw: 1 });
  const support = card({
    type: 'support',
    text: '<b>Resource</b>: Generate a [physical] resource.',
  });
  expect(cardRoles(support)).toMatchObject({ economy: 1, support: 1 });
  expect(cardRoles(card({ text: 'Remove 3 threat from a scheme.' })).thwart).toBe(1);
  expect(cardRoles(card({ type: 'ally', attack: 2, thwart: 1 }))).toMatchObject({
    damage: 1,
    thwart: 0.5,
  });
});

it('matches mechanics across aspects more closely than cost and type alone', () => {
  const hit = card({ text: 'Deal 2 damage to an enemy.' });
  const attack = card({ traits: 'Attack.', aspect: 'Aggression', cost: 2 });
  const draw = card({ text: 'Draw 2 cards.' });
  expect(similarity(hit, hit)).toBe(1);
  expect(similarity(hit, attack)).toBe(similarity(attack, hit));
  expect(similarity(hit, attack)).toBeGreaterThan(similarity(hit, draw));
  expect(similarity(hit, draw)).toBeGreaterThanOrEqual(0);
  expect(similarity(hit, attack)).toBeLessThanOrEqual(1);
});

it('ranks unseen cards by deck and kit evidence rather than identity or product', () => {
  const kit = card({ heroId: 'hero', traits: 'Ranger.', text: 'Ready a [[Ranger]] ally.' });
  const candidate = card({ type: 'ally', traits: 'Ranger.' });
  const rank = createRanker([kit], 'hero');
  const result = rank(candidate);
  expect(result.score).toBeGreaterThan(rank({ ...candidate, traits: 'Scientist.' }).score);
  expect(result.reasons.join(' ')).toContain('Ranger');
  expect(rank({ ...candidate, id: 'reprint', name: 'Other', packCode: 'future' })).toEqual(result);
  const empty = createRanker([], 'hero')(candidate);
  expect(empty.score).toBeLessThan(result.score);
  expect(empty.score).toBeGreaterThanOrEqual(0);
  expect(result.score).toBeLessThanOrEqual(1);
  expect(empty.reasons.join(' ')).not.toContain('Ranger');
});

it('counts repeated copies and keeps separately built rankers independent', () => {
  const match = card({ traits: 'Pilot.', type: 'ally' });
  const candidate = card({ traits: 'Pilot.', text: 'Ready a [[Pilot]] ally.' });
  const deck = [match];
  const single = createRanker(deck, 'hero');
  const before = single(candidate);
  deck.push(match, match);
  const multiple = createRanker(deck, 'hero');
  expect(multiple(candidate).score).toBeGreaterThan(before.score);
  expect(single(candidate)).toEqual(before);
});
