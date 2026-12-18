import {
  consolidateCards,
  isAspect,
  isDeckJson,
  isSignatureCard,
  validateDeck,
} from '@/lib/deckRules';

import type { BuilderCard } from '@/lib/builder-data';
import type { HeroCard } from '@/lib/db';

export type DeckCatalog = {
  cardLookup: Map<string, BuilderCard>;
  cards: BuilderCard[];
  heroes: Map<string, Pick<HeroCard, 'id' | 'isMultiAspect' | 'name'>>;
};

export class DeckInputError extends Error {
  constructor(
    message: string,
    readonly details: Record<string, unknown> = {},
    readonly status = 400
  ) {
    super(message);
  }
}

export function createDeckCatalog(
  cards: BuilderCard[],
  heroes: Pick<HeroCard, 'id' | 'isMultiAspect' | 'name'>[]
): DeckCatalog {
  const cardLookup = new Map<string, BuilderCard>();
  for (const card of cards) {
    for (const id of card.allIds) cardLookup.set(id, card);
  }
  return { cardLookup, cards, heroes: new Map(heroes.map((hero) => [hero.id, hero])) };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseDeckMetadata(input: Record<string, unknown>) {
  const { name, description, isPublic } = input;
  if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
    throw new DeckInputError('Name is required.');
  }
  if (isPublic !== undefined && typeof isPublic !== 'boolean') {
    throw new DeckInputError('Invalid deck visibility.');
  }
  if (description !== undefined && description !== null && typeof description !== 'string') {
    throw new DeckInputError('Invalid deck description.');
  }
  return {
    ...(name !== undefined && { name: name.trim() }),
    ...(description !== undefined && { description }),
    ...(isPublic !== undefined && { isPublic }),
  };
}

export function prepareDeck(input: Record<string, unknown>, catalog: DeckCatalog) {
  const { heroCardId, aspects, cards = [], sideboard = [] } = input;
  const { name, description = null, isPublic = false } = parseDeckMetadata(input);
  if (!name) throw new DeckInputError('Name is required.');
  if (typeof heroCardId !== 'string' || !heroCardId) throw new DeckInputError('Choose a hero.');
  const hero = catalog.heroes.get(heroCardId);
  if (!hero) throw new DeckInputError('Hero not found.', {}, 404);
  if (!Array.isArray(aspects) || !aspects.every(isAspect))
    throw new DeckInputError('Choose valid aspects.');
  if (!isDeckJson(cards) || !isDeckJson(sideboard)) {
    throw new DeckInputError(
      'Each deck and sideboard entry needs a card ID and a positive whole quantity.'
    );
  }
  const { cardLookup } = catalog;
  const heroCardCount = catalog.cards.reduce(
    (count, card) =>
      card.heroId === heroCardId && isSignatureCard(card) ? count + card.quantity : count,
    0
  );
  const validation = validateDeck({
    aspects,
    cardLookup,
    deck: cards,
    hero,
    heroCardCount,
    sideboard,
  });
  if (!validation.canSave) {
    throw new DeckInputError('Fix the deck errors before saving.', { errors: validation.errors });
  }
  const data = {
    aspects,
    cards: consolidateCards(cards, cardLookup),
    description,
    heroCardId,
    isPublic,
    name,
    sideboard: consolidateCards(sideboard, cardLookup),
  };
  return { data, validation };
}

export async function prepareDeckUpdate(
  deck: { heroCardId: string },
  patch: Record<string, unknown>,
  loadCatalog: (heroId: string) => Promise<DeckCatalog>
) {
  if (patch.heroCardId !== undefined && patch.heroCardId !== deck.heroCardId) {
    throw new DeckInputError('Cannot change the hero of a saved deck.');
  }
  const metadata = parseDeckMetadata(patch);
  // Owners can unpublish or rename older decks even if their cards are no longer legal.
  if (
    patch.aspects === undefined &&
    patch.cards === undefined &&
    patch.sideboard === undefined &&
    !metadata.isPublic
  ) {
    if (!Object.keys(metadata).length) throw new DeckInputError('No deck changes provided.');
    return metadata;
  }
  const { data } = prepareDeck({ ...deck, ...patch }, await loadCatalog(deck.heroCardId));
  return {
    ...metadata,
    ...(patch.aspects !== undefined && { aspects: data.aspects }),
    ...(patch.cards !== undefined && { cards: data.cards }),
    ...(patch.sideboard !== undefined && { sideboard: data.sideboard }),
  };
}
