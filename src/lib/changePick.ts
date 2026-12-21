import { importPreview } from '@/lib/deckImport';
import { DeckInputError, isRecord, prepareDeck } from '@/lib/deckInput';
import {
  consolidateCards,
  getMaxAspects,
  getMaxCopies,
  getOffAspectLimits,
  isAspect,
  isCardLegalForDeck,
  isDeckJson,
} from '@/lib/deckRules';

import type { BuilderCard, loadBuilderHero } from '@/lib/builder-data';
import type { DeckCatalog } from '@/lib/deckInput';
import type { Aspect, DeckJson } from '@/lib/types';

export type PickChange = {
  aspects: Aspect[];
  cards: DeckJson;
  heroCardId: string;
  name: string;
  sideboard: DeckJson;
};

export type PickSetup = NonNullable<Awaited<ReturnType<typeof loadBuilderHero>>> & {
  kit: BuilderCard[];
};

export function previewPickChange(input: unknown, catalog: DeckCatalog) {
  if (!isRecord(input) || !isDeckJson(input.cards) || !isDeckJson(input.sideboard))
    throw new DeckInputError('Invalid deck or sideboard.');
  const { heroCardId, aspects } = input;
  const hero = typeof heroCardId === 'string' && catalog.heroes.get(heroCardId);
  if (
    !hero ||
    !Array.isArray(aspects) ||
    !aspects.every(isAspect) ||
    aspects.length !== getMaxAspects(hero) ||
    new Set(aspects).size !== aspects.length
  )
    throw new DeckInputError('Choose a hero and the required aspects.');

  const { cardLookup } = catalog;
  const limits = getOffAspectLimits(hero.id);
  const context = { heroId: hero.id, aspects };
  function carry(entries: DeckJson, main: boolean) {
    const kept: DeckJson = [];
    const offAspectTitles = new Set<string>();
    let copiesLeft = limits.copies;
    for (const { cardId, quantity } of consolidateCards(entries, cardLookup)) {
      const card = cardLookup.get(cardId);
      if (!card || card.heroId || card.setType || !isCardLegalForDeck(card, context)) continue;
      const entry = { cardId, quantity: Math.min(quantity, getMaxCopies(card, context.heroId)) };
      if (isAspect(card.aspect) && !context.aspects.includes(card.aspect)) {
        if (!offAspectTitles.has(card.name) && offAspectTitles.size >= limits.titles) continue;
        offAspectTitles.add(card.name);
        entry.quantity = Math.min(entry.quantity, copiesLeft);
        copiesLeft -= entry.quantity;
      }
      if (entry.quantity > 0) kept.push(entry);
    }
    if (!main || context.aspects.length === 1) return kept;
    // Preserve the largest balanced subset, keeping earlier choices first.
    const counts = context.aspects.map((aspect) =>
      kept.reduce(
        (sum, entry) =>
          sum + (cardLookup.get(entry.cardId)?.aspect === aspect ? entry.quantity : 0),
        0
      )
    );
    const balanced = Math.min(...counts);
    const remaining = new Map(context.aspects.map((aspect) => [aspect, balanced]));
    for (const entry of kept) {
      const aspect = cardLookup.get(entry.cardId)?.aspect;
      if (!isAspect(aspect)) continue;
      const available = remaining.get(aspect);
      if (available === undefined) continue;
      entry.quantity = Math.min(entry.quantity, available);
      remaining.set(aspect, available - entry.quantity);
    }
    return kept.filter((entry) => entry.quantity > 0);
  }
  return importPreview(
    prepareDeck(
      {
        name: input.name,
        heroCardId,
        aspects,
        cards: carry(input.cards, true),
        sideboard: carry(input.sideboard, false),
      },
      catalog
    )
  );
}
