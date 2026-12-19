import { createDeckCatalog } from '@/lib/deckInput';
import { isDeckJson, isSignatureCard, validateDeck } from '@/lib/deckRules';
import { timeAgo } from '@/lib/utils';

import type { loadDeckLibrary } from '@/lib/builder-data';

export type DeckSummary = ReturnType<typeof summarizeDecks>[number];

export function summarizeDecks({
  cards,
  decks,
  heroes,
}: Awaited<ReturnType<typeof loadDeckLibrary>>) {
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
    const result =
      hero && isDeckJson(cards) && isDeckJson(sideboard)
        ? validateDeck({
            aspects,
            cardLookup,
            deck: cards,
            hero,
            heroCardCount: signatures.get(heroCardId) ?? 0,
            sideboard,
          })
        : null;
    return {
      aspects,
      hero: hero?.name ?? 'Unavailable hero',
      id,
      imageUrl: hero?.imageUrl,
      isPublic,
      name,
      status: !result
        ? 'Unavailable'
        : result.valid
          ? 'Legal'
          : result.canSave
            ? 'Draft'
            : 'Needs edits',
      total: result?.totalCards,
      updated: timeAgo(updatedAt),
    };
  });
}
