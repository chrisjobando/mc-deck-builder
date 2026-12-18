import { describe, expect, it } from 'vitest';

import { isCardLegalForDeck, isSignatureCard, validateDeck } from '@/lib/deckRules';
import { WARLOCK_ID } from '@/lib/utils';

import type { CardRule, ValidationInput } from '@/lib/deckRules';

function twoAspectDeck(): ValidationInput {
  const cardLookup = new Map<string, CardRule>();
  const deck: ValidationInput['deck'] = [];
  for (const aspect of ['Justice', 'Leadership', 'Basic']) {
    const count = aspect === 'Basic' ? 1 : 4;
    for (let i = 0; i < count; i++) {
      const id = `${aspect}-${i}`;
      cardLookup.set(id, {
        id,
        aspect,
        deckLimit: 3,
        heroId: null,
        isUnique: false,
        name: id,
        setType: null,
        packQuantities: { core: 3 },
      });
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
  it.each([
    ['40001a', 'player_side_scheme', null, 0],
    ['33001a', 'ally', 'Aerial. X-Men.', 0],
    ['50001a', 'support', 'Location. S.H.I.E.L.D.', 0],
    ['18001a', 'event', 'Attack. Giant.', 0],
    ['58001a', 'event', null, 1],
  ] as const)(
    'allows the printed aspect exception for %s but not arbitrary cards',
    (heroId, type, traits, resourceEnergy) => {
      const card = { aspect: 'Protection', heroId: null, type, traits, resourceEnergy };
      expect(isCardLegalForDeck(card, { heroId, aspects: ['Justice'] })).toBe(true);
      expect(
        isCardLegalForDeck({ ...card, type: 'upgrade' }, { heroId, aspects: ['Justice'] })
      ).toBe(false);
    }
  );

  it('counts off-aspect copies rather than titles for Gamora', () => {
    const cards = Array.from(twoAspectDeck().cardLookup.values()).map((card) => ({
      ...card,
      type: 'event',
      traits: 'Thwart.',
    }));
    const input: ValidationInput = {
      ...twoAspectDeck(),
      cardLookup: new Map(cards.map((card) => [card.id, card])),
      hero: { id: '18001a', isMultiAspect: false },
      aspects: ['Justice'],
    };
    const result = validateDeck(input);
    expect(result.errors).toMatchObject([{ code: 'OFF_ASPECT_LIMIT' }]);
  });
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

  it('allows a size-only draft and explains exactly how many cards are missing', () => {
    const input = twoAspectDeck();
    const result = validateDeck({ ...input, deck: [] });
    expect(result).toMatchObject({ canSave: true, valid: false, totalCards: 15 });
    expect(result.errors[0].message).toContain('25 short');
  });

  it('keeps 15 sideboard copies out of deck size and balance but blocks a sixteenth', () => {
    const input = twoAspectDeck();
    const sideboard = input.deck.slice(0, 5);
    expect(validateDeck({ ...input, sideboard })).toMatchObject({ totalCards: 40, valid: true });
    sideboard.push({ cardId: 'Basic-0', quantity: 1 });
    expect(validateDeck({ ...input, sideboard })).toMatchObject({
      canSave: false,
      errors: [{ code: 'SIDEBOARD_FULL' }],
    });
  });

  it('warns about the combined physical copies without invalidating a legal deck', () => {
    const input = twoAspectDeck();
    const result = validateDeck({
      ...input,
      ownedPacks: new Set(),
      sideboard: [{ cardId: 'Justice-0', quantity: 1 }],
    });
    expect(result).toMatchObject({
      valid: true,
      warnings: [{ code: 'OVER_OWNED', message: 'You own 3 of 4 copies of Justice-0.' }],
    });
  });

  it('requires four different aspects and single copies for Adam Warlock even when marked multi-aspect', () => {
    const input = twoAspectDeck();
    const result = validateDeck({ ...input, hero: { id: WARLOCK_ID, isMultiAspect: true } });
    expect(result.errors.map((e) => e.code)).toEqual(
      expect.arrayContaining(['TOO_FEW_ASPECTS', 'OVER_COPY_LIMIT'])
    );
  });

  it('excludes hero special decks, permanent cards and set-aside upgrades', () => {
    const card = { id: '04035', heroId: '04031a', setType: 'hero', isPermanent: false };
    expect(isSignatureCard(card)).toBe(true);
    expect(isSignatureCard({ ...card, setType: 'Weather Deck' })).toBe(false);
    expect(isSignatureCard({ ...card, isPermanent: true })).toBe(false);
    expect(isSignatureCard({ ...card, id: '38002' })).toBe(false);
  });
});
