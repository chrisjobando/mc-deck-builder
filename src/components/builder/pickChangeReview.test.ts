import { describe, expect, it } from 'vitest';

import { needsPickConfirmation } from '@/components/builder/pickChangeReview';

const draft = { cards: [{ cardId: 'a', quantity: 2 }], sideboard: [{ cardId: 'b', quantity: 1 }] };
const preview = { ...draft, name: 'Deck', heroCardId: 'hero', aspects: [] };

describe('pick-change consequences', () => {
  it('applies a compatible aspect change without another confirmation', () => {
    expect(needsPickConfirmation(draft, 'hero', preview)).toBe(false);
  });
  it('warns about replacing the hero kit even without chosen cards', () => {
    expect(needsPickConfirmation(draft, 'other', preview)).toBe(true);
  });
  it('warns about a removed main copy', () => {
    expect(
      needsPickConfirmation(draft, 'hero', { ...preview, cards: [{ cardId: 'a', quantity: 1 }] })
    ).toBe(true);
  });
  it('warns about a removed sideboard card', () => {
    expect(needsPickConfirmation(draft, 'hero', { ...preview, sideboard: [] })).toBe(true);
  });
});
