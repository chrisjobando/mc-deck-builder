import { countOwned } from '@/lib/cardPool';
import { consolidateCards, isSignatureCard, validateDeck } from '@/lib/deckRules';
import { drawOdds } from '@/lib/openingHand';

import type { BuilderCard } from '@/lib/builder-data';
import type { ValidationInput } from '@/lib/deckRules';

export const ARCHETYPES = [
  'Aggro',
  'Ally swarm',
  'Combo',
  'Control',
  'Defense',
  'Economy',
  'Rush',
  'Support',
  'Voltron',
];

export const CARD_MENTION = /@\[([^\]\r\n]{1,200})\]\(([\w-]{1,64})\)/g;

export type Guide = {
  description: string | null;
  strategy: Strategy;
};

export type GuideDeck = Omit<ValidationInput, 'cardLookup'> & {
  cardLookup: ReadonlyMap<string, BuilderCard>;
  handSize: number | null;
  pile: BuilderCard[] | null;
};

export const PLAN_STAGES = [
  ['early', 'Early game'],
  ['mid', 'Mid game'],
  ['late', 'Late game'],
] as const;

export type Strategy = {
  archetypes: string[];
  combos: { cards: string[]; note: string }[];
  early: string;
  late: string;
  mid: string;
  mulligan: string;
  multiplayer: string;
  priorities: string[];
  substitutions: { from: string; note: string; to: string }[];
};

export function hasStrategy({ description, strategy }: Guide) {
  return (
    !!description?.trim() ||
    Object.values(strategy).some((value) =>
      typeof value === 'string' ? !!value.trim() : value.length > 0
    )
  );
}

export function strategyCards({ cardLookup, deck, hero, pile }: GuideDeck) {
  if (pile) return [...new Set(pile)];
  // Oversized drafts still have a card list even when a practice draw is unavailable.
  const cards = new Set<BuilderCard>();
  for (const card of cardLookup.values()) {
    if (card.heroId === hero?.id && isSignatureCard(card)) cards.add(card);
  }
  for (const { cardId } of deck) {
    const card = cardLookup.get(cardId);
    if (card && !card.heroId && !card.setType) cards.add(card);
  }
  return [...cards];
}

export function strategyIds(description: string | null, strategy: Strategy) {
  const ids = new Set(strategy.priorities);
  const notes = [
    description ?? '',
    strategy.mulligan,
    strategy.multiplayer,
    ...PLAN_STAGES.map(([stage]) => strategy[stage]),
  ];
  for (const combo of strategy.combos) {
    combo.cards.forEach((id) => ids.add(id));
    notes.push(combo.note);
  }
  for (const swap of strategy.substitutions) {
    ids.add(swap.from);
    ids.add(swap.to);
    notes.push(swap.note);
  }
  for (const note of notes) {
    for (const match of note.matchAll(CARD_MENTION)) ids.add(match[2]);
  }
  return [...ids];
}

export function strategyOdds(
  { cardLookup, handSize, pile }: GuideDeck,
  ids: string[],
  mode: 'any' | 'all'
) {
  if (!pile || !handSize || pile.length < handSize || !ids.length) return null;
  const names = new Set<string>();
  for (const id of ids) {
    const card = cardLookup.get(id);
    if (!card || !pile.includes(card) || names.has(card.name)) return null;
    names.add(card.name);
  }
  const groups = [...names].map((name) => pile.filter((card) => card.name === name).length);
  return drawOdds(
    pile.length,
    handSize,
    mode === 'any' ? [groups.reduce((a, b) => a + b, 0)] : groups
  );
}

/** Test one proposed swap without changing the deck or treating ownership as legality. */
export function substitutionStatus(input: GuideDeck, from: string, to: string) {
  const { cardLookup, deck, ownedPacks } = input;
  const source = cardLookup.get(from);
  const target = cardLookup.get(to);
  if (!source || !target) return { error: 'Card unavailable.' };
  if (source.id === target.id) return { error: 'Choose a different replacement.' };
  const entries = consolidateCards(deck, cardLookup);
  const entry = entries.find((item) => item.cardId === source.id);
  if (!entry || source.heroId)
    return { error: 'The card to replace is no longer in the chosen cards.' };
  entry.quantity--;
  const replacement = [
    ...entries.filter((item) => item.quantity),
    { cardId: target.id, quantity: 1 },
  ];
  const result = validateDeck({ ...input, deck: replacement });
  const error = result.errors.find(
    (issue) => issue.code !== 'TOO_FEW_CARDS' && issue.code !== 'TOO_MANY_CARDS'
  );
  const needed = consolidateCards([...replacement, ...(input.sideboard ?? [])], cardLookup).find(
    (item) => item.cardId === target.id
  );
  return {
    error: error?.message,
    needed: needed?.quantity,
    owned: ownedPacks?.size ? countOwned(target, ownedPacks) : null,
  };
}
