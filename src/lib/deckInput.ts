import {
  consolidateCards,
  isAspect,
  isDeckJson,
  isSignatureCard,
  validateDeck,
} from '@/lib/deckRules';
import { ARCHETYPES, strategyIds } from '@/lib/deckStrategy';

import type { BuilderCard } from '@/lib/builder-data';
import type { HeroCard } from '@/lib/db';
import type { Strategy } from '@/lib/deckStrategy';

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

function parseDeckMetadata(
  input: Record<string, unknown>,
  existing?: { description?: string | null; strategy?: unknown }
) {
  const { name, description, isPublic, strategy } = input;
  if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
    throw new DeckInputError('Name is required.');
  }
  if (isPublic !== undefined && typeof isPublic !== 'boolean') {
    throw new DeckInputError('Invalid deck visibility.');
  }
  if (description !== undefined && description !== null && typeof description !== 'string') {
    throw new DeckInputError('Invalid deck description.');
  }
  const guide = strategy === undefined ? undefined : parseStrategy(strategy);
  if (
    (guide || description !== undefined) &&
    strategyIds(
      description === undefined ? (existing?.description ?? null) : description,
      guide ?? parseStrategy(existing?.strategy)
    ).length > 150
  ) {
    throw new DeckInputError('Use at most 150 different strategy cards.');
  }
  return {
    ...(name !== undefined && { name: name.trim() }),
    ...(description !== undefined && { description }),
    ...(isPublic !== undefined && { isPublic }),
    ...(guide && { strategy: guide }),
  };
}

export function parseStrategy(value: unknown = {}): Strategy {
  if (!isRecord(value)) throw new DeckInputError('Invalid deck strategy.');
  const {
    archetypes = [],
    combos = [],
    early = '',
    late = '',
    mid = '',
    mulligan = '',
    multiplayer = '',
    priorities = [],
    substitutions = [],
  } = value;
  const text = (v: unknown): v is string => typeof v === 'string' && v.length <= 4000;
  const id = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,64}$/.test(v);
  const ids = (v: unknown): v is string[] =>
    Array.isArray(v) && v.length <= 50 && v.every(id) && new Set(v).size === v.length;
  if (
    !text(early) ||
    !text(mid) ||
    !text(late) ||
    !text(mulligan) ||
    !text(multiplayer) ||
    !Array.isArray(archetypes) ||
    !archetypes.every((tag) => ARCHETYPES.includes(tag)) ||
    !ids(priorities) ||
    !Array.isArray(combos) ||
    combos.length > 50 ||
    !Array.isArray(substitutions) ||
    substitutions.length > 50
  )
    throw new DeckInputError('Invalid strategy sections or card selections.');
  const strategy = {
    archetypes: [...new Set<string>(archetypes)],
    combos: combos.map((combo) => {
      if (!isRecord(combo) || !ids(combo.cards) || combo.cards.length < 2 || !text(combo.note))
        throw new DeckInputError('Each combo needs at least two different cards and a note field.');
      return { cards: combo.cards, note: combo.note };
    }),
    early,
    late,
    mid,
    mulligan,
    multiplayer,
    priorities,
    substitutions: substitutions.map((swap) => {
      if (
        !isRecord(swap) ||
        !id(swap.from) ||
        !id(swap.to) ||
        swap.from === swap.to ||
        !text(swap.note)
      )
        throw new DeckInputError('Choose two different cards for each substitution.');
      return { from: swap.from, note: swap.note, to: swap.to };
    }),
  };
  return strategy;
}

export function prepareDeck(input: Record<string, unknown>, catalog: DeckCatalog) {
  const { heroCardId, aspects, cards = [], sideboard = [] } = input;
  const { name, description = null, isPublic = false, strategy } = parseDeckMetadata(input);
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
    ...(strategy && { strategy }),
  };
  return { data, validation };
}

export async function prepareDeckUpdate(
  deck: { description?: string | null; heroCardId: string; strategy?: unknown },
  patch: Record<string, unknown>,
  loadCatalog: (heroId: string) => Promise<DeckCatalog>
): Promise<Partial<Omit<ReturnType<typeof prepareDeck>['data'], 'heroCardId'>>> {
  if (patch.heroCardId !== undefined && patch.heroCardId !== deck.heroCardId) {
    throw new DeckInputError('Cannot change the hero of a saved deck.');
  }
  const metadata = parseDeckMetadata(patch, deck);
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
