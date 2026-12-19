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

type StackCard = Pick<
  DeckCard,
  'heroId' | 'id' | 'name' | 'quantity' | 'setType' | 'text' | 'type'
>;

/** Only hero sets combine variants. Keep separate player printings distinct in Browse. */
export function groupHeroCopies<T extends StackCard>(cards: readonly T[]) {
  const stacks = new Map<string, T[]>();
  for (const card of cards) {
    const key = card.heroId
      ? JSON.stringify([card.heroId, card.setType, card.name, card.type, card.text])
      : card.id;
    const copies = stacks.get(key) ?? [];
    for (let i = 0; i < card.quantity; i++) copies.push(card);
    if (copies.length) stacks.set(key, copies);
  }
  return [...stacks.values()];
}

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
