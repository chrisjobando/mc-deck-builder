import { WARLOCK_ID } from '@/lib/utils';

import type { Aspect, DeckCard, HeroCard } from '@/lib/db';
import type { DeckJson } from '@/lib/types';

export type DeckValidationCode =
  | 'ILLEGAL_CARD'
  | 'NO_HERO'
  | 'OVER_COPY_LIMIT'
  | 'TOO_FEW_ASPECTS'
  | 'TOO_FEW_CARDS'
  | 'TOO_MANY_ASPECTS'
  | 'TOO_MANY_CARDS'
  | 'UNBALANCED_MULTI_ASPECT';

export type DeckValidationError = {
  cardId?: string;
  code: DeckValidationCode;
  message: string;
};

type LegalityCard = Pick<DeckCard, 'aspect' | 'heroId'>;
type LegalityContext = { aspects: Aspect[]; heroId: string | null };

export const MAX_DECK_SIZE = 50;
export const MIN_DECK_SIZE = 40;

/** Pack code that unlocks the `Pool` aspect for deckbuilding (Deadpool hero pack). */
export const POOL_PACK_CODE = 'deadpool';

/**
 * User-selectable aspects in the deck builder.
 * `Basic` is implicit (always allowed) and is never toggled by the user.
 * `Pool` is the Deadpool aspect — only available when the user owns the
 * Deadpool hero pack (`deadpool`). Use `getAvailableAspects()` to filter.
 */
export const SELECTABLE_ASPECTS: readonly Aspect[] = [
  'Aggression',
  'Justice',
  'Leadership',
  'Pool',
  'Protection',
] as const;

export type ValidationInput = {
  aspects: Aspect[];
  /** Card pool keyed by id; only cards present in the deck need to be in this map. */
  cardLookup: Map<string, Pick<DeckCard, 'aspect' | 'deckLimit' | 'heroId' | 'id' | 'isUnique'>>;
  deck: DeckJson;
  hero: Pick<HeroCard, 'id' | 'isMultiAspect'> | null;
  /**
   * Number of hero-specific cards auto-included for this hero.
   * These count toward MIN/MAX deck size; pass 0 to skip the auto-include adjustment.
   */
  heroCardCount: number;
};

export type ValidationResult = {
  errors: DeckValidationError[];
  totalCards: number;
  valid: boolean;
};

/**
 * Filter SELECTABLE_ASPECTS by what the user owns.
 * Pool is gated behind owning the Deadpool hero pack.
 */
export function getAvailableAspects(ownedPackCodes: ReadonlySet<string>): Aspect[] {
  return SELECTABLE_ASPECTS.filter((a) => a !== 'Pool' || ownedPackCodes.has(POOL_PACK_CODE));
}

/**
 * Max number of aspects this hero can pick.
 * - Adam Warlock: 4 (one of each via Aspect of … cards)
 * - Spider-Woman / other multi-aspect heroes: 2
 * - All other heroes: 1
 */
export function getMaxAspects(hero: Pick<HeroCard, 'id' | 'isMultiAspect'> | null): number {
  if (!hero) return 1;
  if (hero.id === WARLOCK_ID) return 4;
  if (hero.isMultiAspect) return 2;
  return 1;
}

/**
 * Max copies of this card the user can include in one deck.
 * Unique cards are capped at 1 regardless of `deckLimit`.
 */
export function getMaxCopies(card: Pick<DeckCard, 'deckLimit' | 'isUnique'>): number {
  return card.isUnique ? 1 : card.deckLimit;
}

/**
 * Whether a card is *legal* in a deck for the given hero + aspects.
 * - Aspect: Basic always legal; otherwise card.aspect must be in selected aspects.
 * - Hero-specific: card.heroId must be null OR equal to the selected hero.
 *
 * Pack ownership is intentionally NOT checked here — it is a separate concern
 * surfaced by the UI (greyed-out / "Hide unowned" toggle).
 */
export function isCardLegalForDeck(
  card: LegalityCard,
  { aspects, heroId }: LegalityContext
): boolean {
  if (card.heroId && card.heroId !== heroId) return false;
  const cardAspect = card.aspect ?? 'Basic';
  if (cardAspect === 'Basic') return true;
  return aspects.includes(cardAspect as Aspect);
}

/**
 * Validate a deck end-to-end. Used by the builder before save.
 * Returns every error found (does not short-circuit) so the UI can show all problems.
 */
export function validateDeck(input: ValidationInput): ValidationResult {
  const { aspects, cardLookup, deck, hero, heroCardCount } = input;
  const errors: DeckValidationError[] = [];

  if (!hero) {
    errors.push({ code: 'NO_HERO', message: 'Pick a hero before saving the deck.' });
  }

  // Aspect count vs hero allowance
  const maxAspects = getMaxAspects(hero);
  const minAspects = hero?.isMultiAspect ? 2 : hero?.id === WARLOCK_ID ? 4 : 1;
  if (aspects.length < minAspects) {
    errors.push({
      code: 'TOO_FEW_ASPECTS',
      message: `Pick ${minAspects} aspect${minAspects === 1 ? '' : 's'}.`,
    });
  }
  if (aspects.length > maxAspects) {
    errors.push({
      code: 'TOO_MANY_ASPECTS',
      message: `This hero allows up to ${maxAspects} aspect${maxAspects === 1 ? '' : 's'}.`,
    });
  }

  // Deck size: hero-specific cards count toward size
  const totalCards = deck.reduce((s, e) => s + e.quantity, 0) + heroCardCount;
  if (totalCards < MIN_DECK_SIZE) {
    errors.push({
      code: 'TOO_FEW_CARDS',
      message: `Deck has ${totalCards} cards; minimum is ${MIN_DECK_SIZE}.`,
    });
  }
  if (totalCards > MAX_DECK_SIZE) {
    errors.push({
      code: 'TOO_MANY_CARDS',
      message: `Deck has ${totalCards} cards; maximum is ${MAX_DECK_SIZE}.`,
    });
  }

  // Per-card checks: legality + copy limits
  for (const entry of deck) {
    const card = cardLookup.get(entry.cardId);
    if (!card) continue; // unknown card id — surface elsewhere
    if (hero && !isCardLegalForDeck(card, { aspects, heroId: hero.id })) {
      errors.push({
        cardId: entry.cardId,
        code: 'ILLEGAL_CARD',
        message: `${entry.cardId} is not legal for the selected hero/aspects.`,
      });
    }
    const max = getMaxCopies(card);
    if (entry.quantity > max) {
      errors.push({
        cardId: entry.cardId,
        code: 'OVER_COPY_LIMIT',
        message: `${entry.cardId}: ${entry.quantity} copies exceeds the limit of ${max}.`,
      });
    }
  }

  // Multi-aspect balance: equal counts across each chosen aspect (Basic excluded)
  if (hero && (hero.isMultiAspect || hero.id === WARLOCK_ID) && aspects.length > 1) {
    const counts = new Map<Aspect, number>();
    for (const a of aspects) counts.set(a, 0);
    for (const entry of deck) {
      const card = cardLookup.get(entry.cardId);
      if (!card) continue;
      const a = (card.aspect ?? 'Basic') as Aspect;
      if (counts.has(a)) counts.set(a, (counts.get(a) ?? 0) + entry.quantity);
    }
    const values = [...counts.values()];
    const allEqual = values.every((v) => v === values[0]);
    if (!allEqual) {
      errors.push({
        code: 'UNBALANCED_MULTI_ASPECT',
        message: `Multi-aspect heroes need equal cards per aspect: ${[...counts.entries()]
          .map(([a, n]) => `${a} ${n}`)
          .join(', ')}.`,
      });
    }
  }

  return { errors, totalCards, valid: errors.length === 0 };
}
