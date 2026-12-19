import { isSignatureCard } from '@/lib/deckRules';

import type { DeckCard } from '@/lib/db';

export type HeroSet<T> = {
  cards: T[];
  count: number;
  name: string;
};

type SetCard = Pick<
  DeckCard,
  'heroId' | 'id' | 'isPermanent' | 'quantity' | 'setPosition' | 'setType'
>;

export function groupHeroSets<T extends SetCard>(cards: readonly T[], heroId: string) {
  const kit: T[] = [];
  const groups = new Map<string, T[]>();
  for (const card of cards) {
    if (card.heroId !== heroId) continue;
    if (isSignatureCard(card)) {
      kit.push(card);
      continue;
    }
    const name =
      !card.setType || card.setType === 'hero'
        ? 'Permanent and set-aside cards'
        : card.setType === 'Invocation'
          ? 'Invocation Deck'
          : card.setType;
    const group = groups.get(name);
    if (group) group.push(card);
    else groups.set(name, [card]);
  }
  function orderedSet(name: string, entries: T[]): HeroSet<T> {
    return {
      name,
      cards: entries.sort(
        (a, b) => (a.setPosition ?? 0) - (b.setPosition ?? 0) || a.id.localeCompare(b.id)
      ),
      count: entries.reduce((sum, card) => sum + card.quantity, 0),
    };
  }
  return {
    signature: orderedSet('Signature cards', kit),
    extras: Array.from(groups, ([name, group]) => orderedSet(name, group)).sort((a, b) =>
      a.name.localeCompare(b.name)
    ),
  };
}
