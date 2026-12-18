import { describe, expect, it } from 'vitest';

import { validateDeck } from '@/lib/deckRules';

import type { ValidationInput } from '@/lib/deckRules';

function twoAspectDeck(): ValidationInput {
  const cardLookup: ValidationInput['cardLookup'] = new Map();
  const deck: ValidationInput['deck'] = [];
  for (const aspect of ['Justice', 'Leadership', 'Basic']) {
    const count = aspect === 'Basic' ? 1 : 4;
    for (let i = 0; i < count; i++) {
      const id = `${aspect}-${i}`;
      cardLookup.set(id, { id, aspect, deckLimit: 3, heroId: null, isUnique: false });
      deck.push({ cardId: id, quantity: aspect === 'Basic' ? 1 : 3 });
    }
  }
  return {
    aspects: ['Justice', 'Leadership'],
    cardLookup,
    deck,
    hero: { id: 'spider-woman', isMultiAspect: true },
    heroCardCount: 15,
  };
}

describe('validateDeck', () => {
  it('counts the signature kit toward the minimum but ignores Basic cards for aspect balance', () => {
    expect(validateDeck(twoAspectDeck())).toMatchObject({ totalCards: 40, valid: true });
  });

  it('reports both the size shortfall and the imbalance when one aspect loses a copy', () => {
    const input = twoAspectDeck();
    input.deck[0].quantity--;

    const result = validateDeck(input);
    expect(result.totalCards).toBe(39);
    expect(result.errors.map(({ code }) => code)).toEqual(
      expect.arrayContaining(['TOO_FEW_CARDS', 'UNBALANCED_MULTI_ASPECT'])
    );
  });
});
