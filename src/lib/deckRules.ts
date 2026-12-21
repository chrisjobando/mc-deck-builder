import { formatTraits } from '@/lib/cardFormatting';
import { countOwned } from '@/lib/cardPool';
import { WARLOCK_ID } from '@/lib/utils';

import type { Aspect, DeckCard, HeroCard } from '@/lib/db';
import type { DeckJson } from '@/lib/types';

const CABLE_ID = '40001a';
const CYCLOPS_ID = '33001a';
export type CardRule = LegalityCard &
  Pick<DeckCard, 'deckLimit' | 'id' | 'isUnique' | 'name' | 'setType'> & {
    packQuantities: Record<string, number>;
  };

export type DeckValidationCode =
  | 'ILLEGAL_CARD'
  | 'INVALID_ASPECT'
  | 'INVALID_QUANTITY'
  | 'NO_HERO'
  | 'OFF_ASPECT_LIMIT'
  | 'OVER_COPY_LIMIT'
  | 'OVER_OWNED'
  | 'SIDEBOARD_FULL'
  | 'TOO_FEW_ASPECTS'
  | 'TOO_FEW_CARDS'
  | 'TOO_MANY_ASPECTS'
  | 'TOO_MANY_CARDS'
  | 'TEAM_UNIQUE'
  | 'UNBALANCED_MULTI_ASPECT'
  | 'UNKNOWN_CARD';

export type DeckValidationError = {
  cardId?: string;
  code: DeckValidationCode;
  message: string;
};

const GAMORA_ID = '18001a';
type LegalityCard = Pick<DeckCard, 'aspect' | 'heroId'> &
  Partial<Pick<DeckCard, 'resourceEnergy' | 'traits' | 'type'>>;
type LegalityContext = { aspects: Aspect[]; heroId: string | null };

const MARIA_HILL_ID = '50001a';
export const MAX_DECK_SIZE = 50;
export const MAX_SIDEBOARD = 15;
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
  cardLookup: ReadonlyMap<string, CardRule>;
  deck: DeckJson;
  hero: Pick<HeroCard, 'id' | 'isMultiAspect'> | null;
  /**
   * Number of hero-specific cards auto-included for this hero.
   * These count toward MIN/MAX deck size; pass 0 to skip the auto-include adjustment.
   */
  heroCardCount: number;
  ownedPacks?: ReadonlySet<string>;
  sideboard?: DeckJson;
};

export type ValidationResult = {
  canSave: boolean;
  errors: DeckValidationError[];
  totalCards: number;
  valid: boolean;
  warnings: DeckValidationError[];
};

const WONDER_MAN_ID = '58001a';

export function collectionShortfalls(
  entries: DeckJson,
  lookup: ValidationInput['cardLookup'],
  packs: ReadonlySet<string>
) {
  return consolidateCards(entries, lookup).flatMap(({ cardId, quantity }) => {
    const card = lookup.get(cardId);
    if (!card) return [];
    const owned = countOwned(card, packs);
    return owned < quantity ? [{ card, owned, quantity }] : [];
  });
}

export function consolidateCards(deck: DeckJson, lookup: ValidationInput['cardLookup']): DeckJson {
  const counts = new Map<string, number>();
  for (const { cardId, quantity } of deck) {
    const id = lookup.get(cardId)?.id ?? cardId;
    counts.set(id, (counts.get(id) ?? 0) + quantity);
  }
  return Array.from(counts, ([cardId, quantity]) => ({ cardId, quantity }));
}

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
export function getMaxCopies(
  card: Pick<DeckCard, 'deckLimit' | 'isUnique'>,
  heroId?: string
): number {
  return card.isUnique || heroId === WARLOCK_ID ? 1 : card.deckLimit;
}

export function getOffAspectLimits(heroId?: string) {
  return {
    copies: heroId === GAMORA_ID ? 6 : Infinity,
    titles: heroId === MARIA_HILL_ID ? 3 : Infinity,
  };
}

export function isAspect(value: unknown): value is Exclude<Aspect, 'Basic'> {
  return SELECTABLE_ASPECTS.some((aspect) => aspect === value);
}

/**
 * Whether a card is *legal* in a deck for the given hero + aspects.
 * - Basic and selected aspects are allowed, plus the hero's printed exceptions.
 * - Hero-specific: card.heroId must be null OR equal to the selected hero.
 *
 * Pack ownership is intentionally NOT checked here — it is a separate concern
 * surfaced by the UI (greyed-out / "Hide unowned" toggle).
 */
export function isCardLegalForDeck(
  card: LegalityCard,
  { aspects, heroId }: LegalityContext
): boolean {
  if (card.heroId) return card.heroId === heroId;
  const cardAspect = card.aspect ?? 'Basic';
  if (cardAspect === 'Basic' || (isAspect(cardAspect) && aspects.includes(cardAspect))) return true;
  switch (heroId) {
    case CABLE_ID:
      return card.type === 'player_side_scheme';
    case CYCLOPS_ID:
      return card.type === 'ally' && formatTraits(card.traits).includes('X-Men');
    case GAMORA_ID:
      return (
        card.type === 'event' &&
        formatTraits(card.traits).some((t) => t === 'Attack' || t === 'Thwart')
      );
    case MARIA_HILL_ID:
      return card.type === 'support' && formatTraits(card.traits).includes('S.H.I.E.L.D');
    case WONDER_MAN_ID:
      return card.type === 'event' && (card.resourceEnergy ?? 0) > 0;
    default:
      return false;
  }
}

export function isDeckJson(value: unknown): value is DeckJson {
  return (
    Array.isArray(value) &&
    value.every(
      (entry) =>
        entry &&
        typeof entry.cardId === 'string' &&
        entry.cardId.trim() &&
        Number.isSafeInteger(entry.quantity) &&
        entry.quantity > 0
    )
  );
}

export function isSignatureCard(card: Pick<DeckCard, 'heroId' | 'id' | 'isPermanent' | 'setType'>) {
  // Death-Glow and Touched start set aside, but aren't marked permanent in MarvelCDB.
  return (
    !!card.heroId &&
    (!card.setType || card.setType === 'hero') &&
    !card.isPermanent &&
    card.id !== '25002' &&
    card.id !== '38002'
  );
}

export function validateDeck(input: ValidationInput): ValidationResult {
  const { aspects, cardLookup, hero, heroCardCount, ownedPacks } = input;
  const errors: DeckValidationError[] = [];
  const warnings: DeckValidationError[] = [];
  const deck = consolidateCards(input.deck, cardLookup);
  const sideboard = consolidateCards(input.sideboard ?? [], cardLookup);
  if (!isDeckJson(input.deck) || !isDeckJson(input.sideboard ?? [])) {
    errors.push({
      code: 'INVALID_QUANTITY',
      message: 'Use a positive whole number for each card.',
    });
  }
  if (!aspects.every(isAspect) || new Set(aspects).size !== aspects.length) {
    errors.push({
      code: 'INVALID_ASPECT',
      message: 'Choose distinct aspects. Basic is always included.',
    });
  }

  if (!hero) {
    errors.push({ code: 'NO_HERO', message: 'Pick a hero before saving the deck.' });
  }

  // Aspect count vs hero allowance
  const requiredAspects = getMaxAspects(hero);
  if (aspects.length < requiredAspects) {
    errors.push({
      code: 'TOO_FEW_ASPECTS',
      message: `Pick ${requiredAspects} aspect${requiredAspects === 1 ? '' : 's'}.`,
    });
  }
  if (aspects.length > requiredAspects) {
    errors.push({
      code: 'TOO_MANY_ASPECTS',
      message: `This hero allows up to ${requiredAspects} aspect${requiredAspects === 1 ? '' : 's'}.`,
    });
  }

  // Deck size: hero-specific cards count toward size
  const totalCards = deck.reduce((s, e) => s + e.quantity, 0) + heroCardCount;
  if (totalCards < MIN_DECK_SIZE) {
    errors.push({
      code: 'TOO_FEW_CARDS',
      message: `${totalCards} cards, ${MIN_DECK_SIZE - totalCards} short of the ${MIN_DECK_SIZE} minimum.`,
    });
  }
  if (totalCards > MAX_DECK_SIZE) {
    errors.push({
      code: 'TOO_MANY_CARDS',
      message: `${totalCards} cards, ${totalCards - MAX_DECK_SIZE} over the ${MAX_DECK_SIZE} maximum.`,
    });
  }

  const sideboardSize = sideboard.reduce((sum, entry) => sum + entry.quantity, 0);
  if (sideboardSize > MAX_SIDEBOARD) {
    errors.push({
      code: 'SIDEBOARD_FULL',
      message: `The sideboard holds up to ${MAX_SIDEBOARD} cards.`,
    });
  }
  for (const [label, entries] of [
    ['Deck', deck],
    ['Sideboard', sideboard],
  ] as const) {
    let offAspectCopies = 0;
    const offAspectNames = new Set<string>();
    for (const { cardId, quantity } of entries) {
      const card = cardLookup.get(cardId);
      if (!card) {
        errors.push({ cardId, code: 'UNKNOWN_CARD', message: `${label}: unknown card ${cardId}.` });
        continue;
      }
      if (
        card.heroId ||
        card.setType ||
        !isCardLegalForDeck(card, { aspects, heroId: hero?.id ?? null })
      ) {
        errors.push({
          cardId,
          code: 'ILLEGAL_CARD',
          message: `${label}: ${card.name} cannot be added for this hero and aspect selection.`,
        });
      } else if (isAspect(card.aspect) && !aspects.includes(card.aspect)) {
        offAspectCopies += quantity;
        offAspectNames.add(card.name);
      }
      const max = getMaxCopies(card, hero?.id);
      if (quantity > max) {
        errors.push({
          cardId,
          code: 'OVER_COPY_LIMIT',
          message: `${label}: ${card.name} has ${quantity} copies; the limit is ${max}.`,
        });
      }
    }
    const limits = getOffAspectLimits(hero?.id);
    if (offAspectCopies > limits.copies) {
      errors.push({
        code: 'OFF_ASPECT_LIMIT',
        message: `${label}: Gamora can include at most ${limits.copies} off-aspect Attack or Thwart events.`,
      });
    }
    if (offAspectNames.size > limits.titles) {
      errors.push({
        code: 'OFF_ASPECT_LIMIT',
        message: `${label}: Maria Hill can include up to ${limits.titles} different off-aspect S.H.I.E.L.D. supports.`,
      });
    }
  }
  if (ownedPacks) {
    for (const { card, owned, quantity } of collectionShortfalls(
      [...deck, ...sideboard],
      cardLookup,
      ownedPacks
    )) {
      warnings.push({
        cardId: card.id,
        code: 'OVER_OWNED',
        message: `You own ${owned} of ${quantity} copies of ${card.name}.`,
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
      const a = card.aspect;
      if (isAspect(a) && counts.has(a)) counts.set(a, (counts.get(a) ?? 0) + entry.quantity);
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

  const canSave = errors.every(({ code }) => code === 'TOO_FEW_CARDS' || code === 'TOO_MANY_CARDS');
  return { canSave, errors, totalCards, valid: errors.length === 0, warnings };
}
