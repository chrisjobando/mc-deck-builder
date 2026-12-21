import { createDeckCatalog } from '@/lib/deckInput';
import { collectionShortfalls, isDeckJson, isSignatureCard, validateDeck } from '@/lib/deckRules';
import { ALL_PACKS, ALWAYS_OWNED_CODES } from '@/lib/packs';
import { timeAgo } from '@/lib/utils';

import type { loadDeckLibrary } from '@/lib/builder-data';
import type { HeroCard } from '@/lib/db';
import type { ValidationInput } from '@/lib/deckRules';
import type { DeckJson } from '@/lib/types';

export type DeckFilters = { hero: string; query: string; status: string };
export type DeckOwnership = ReturnType<typeof deckOwnership>;
export type DeckSummary = ReturnType<typeof summarizeDecks>[number];

// Import accepts one pile at a time. Codes also disambiguate cards with the same title.
export function deckCardList(entries: DeckJson) {
  return entries.map(({ cardId, quantity }) => `${quantity}x ${cardId}`).join('\n');
}

export function deckOwnership(
  hero: Pick<HeroCard, 'name' | 'packCode' | 'packName'>,
  entries: DeckJson,
  lookup: ValidationInput['cardLookup'],
  packs: ReadonlySet<string>
) {
  if (!packs.size) return null;
  if (!hero.packCode || entries.some(({ cardId }) => !lookup.has(cardId))) {
    return { unavailable: true } as const;
  }
  const missingHero =
    ALWAYS_OWNED_CODES.has(hero.packCode) || packs.has(hero.packCode)
      ? null
      : { name: hero.name, pack: hero.packName ?? hero.packCode };
  const missing = collectionShortfalls(entries, lookup, packs).map(({ card, owned, quantity }) => ({
    id: card.id,
    name: card.name,
    owned,
    quantity,
    products: Object.entries(card.packQuantities).map(([code, copies]) => ({
      copies,
      name: ALL_PACKS.find((pack) => pack.code === code)?.name ?? code,
      owned: ALWAYS_OWNED_CODES.has(code) || packs.has(code),
    })),
  }));
  return { missing, missingHero, unavailable: false } as const;
}

export function filterDecks<T extends Pick<DeckSummary, 'hero' | 'name' | 'status'>>(
  decks: T[],
  { hero, query, status }: DeckFilters
) {
  const name = query.trim().toLowerCase();
  return decks.filter(
    (deck) =>
      (!hero || deck.hero === hero) &&
      (!status || deck.status === status) &&
      (!name || deck.name.toLowerCase().includes(name))
  );
}

export function summarizeDecks(
  { cards, decks, heroes }: Awaited<ReturnType<typeof loadDeckLibrary>>,
  packs: ReadonlySet<string> = new Set()
) {
  const { cardLookup } = createDeckCatalog(cards, heroes);
  const byId = new Map(heroes.map((hero) => [hero.id, hero]));
  const signatures = new Map<string, number>();
  for (const card of cards) {
    if (card.heroId && isSignatureCard(card)) {
      signatures.set(card.heroId, (signatures.get(card.heroId) ?? 0) + card.quantity);
    }
  }
  return decks.map(({ aspects, cards, heroCardId, id, isPublic, name, sideboard, updatedAt }) => {
    const hero = byId.get(heroCardId);
    const contents =
      hero && isDeckJson(cards) && isDeckJson(sideboard) ? { hero, cards, sideboard } : null;
    const result = contents
      ? validateDeck({
          aspects,
          cardLookup,
          deck: contents.cards,
          hero: contents.hero,
          heroCardCount: signatures.get(heroCardId) ?? 0,
          sideboard: contents.sideboard,
        })
      : null;
    return {
      aspects,
      hero: hero?.name ?? 'Unavailable hero',
      id,
      imageUrl: hero?.imageUrl,
      isPublic,
      name,
      ownership: contents
        ? deckOwnership(
            contents.hero,
            [...contents.cards, ...contents.sideboard],
            cardLookup,
            packs
          )
        : null,
      status: !result
        ? 'Unavailable'
        : result.valid
          ? 'Legal'
          : result.canSave
            ? 'Draft'
            : 'Needs edits',
      total: result?.totalCards,
      updated: timeAgo(new Date(updatedAt)),
    };
  });
}
