import { createDeckCatalog } from '@/lib/deckInput';
import { consolidateCards, isDeckJson, validateDeck } from '@/lib/deckRules';
import { groupHeroSets } from '@/lib/heroSets';
import { seatKey } from '@/lib/sessionConstants';

import type { BuilderCard } from '@/lib/builder-data';
import type { Aspect } from '@/lib/db';
import type { DeckValidationError } from '@/lib/deckRules';
import type { LobbySession, SessionWithParticipants } from '@/lib/sessions';
import type { PlanningSeat } from '@/lib/teamOptimizer';
import type { DeckJson } from '@/lib/types';

export type BuildProgress = {
  cards: DeckJson;
  legal: boolean;
  totalCards: number;
  uniqueNames: string[];
  userId: string;
};

export type TeamCard = {
  copies: number;
  remaining: number;
  uniqueWith: string[];
  usedBy: string[];
};

export function buildProgress(
  players: SessionWithParticipants['participants'],
  pool: BuilderCard[]
): BuildProgress[] {
  const { cardLookup } = createDeckCatalog(pool, []);
  return players.flatMap((player) => {
    const { userId, heroCard, aspects, deck, isLocked } = player;
    if (
      !isLocked ||
      !heroCard ||
      !deck ||
      deck.userId !== userId ||
      deck.heroCardId !== heroCard.id ||
      !isDeckJson(deck.cards) ||
      !isDeckJson(deck.sideboard)
    )
      return [];
    const signature = groupHeroSets(pool, heroCard.id).signature;
    const { totalCards, valid } = validateDeck({
      aspects: deck.aspects,
      cardLookup,
      deck: deck.cards,
      hero: heroCard,
      heroCardCount: signature.count,
      sideboard: deck.sideboard,
    });
    const uniqueNames = new Set(
      signature.cards.filter((card) => card.isUnique).map((card) => card.name)
    );
    for (const { cardId } of deck.cards) {
      const card = cardLookup.get(cardId);
      if (card?.isUnique) uniqueNames.add(card.name);
    }
    return [
      {
        userId: seatKey(player),
        totalCards,
        uniqueNames: [...uniqueNames],
        legal: valid && sameAspects(aspects, deck.aspects),
        // Never forward metadata or extra fields from the stored JSON.
        cards: consolidateCards(deck.cards, cardLookup),
      },
    ];
  });
}

export function kitHeroes(
  participants: Pick<LobbySession['participants'][number], 'heroCardId'>[]
) {
  return JSON.stringify(participants.flatMap((p) => (p.heroCardId ? [p.heroCardId] : [])).sort());
}

export function planningSeats(
  participants: LobbySession['participants'],
  progress: BuildProgress[],
  signatures: BuilderCard[],
  current?: PlanningSeat
): PlanningSeat[] {
  return participants.flatMap((p) => {
    if (p.userId === current?.id) return [current];
    if (!p.heroCardId) return [];
    return [
      {
        id: p.userId,
        name: p.userName || p.heroName || 'Teammate',
        hero: {
          id: p.heroCardId,
          isMultiAspect: p.isMultiAspect,
          identities: p.heroIdentities,
          health: p.heroHealth,
        },
        aspects: p.aspects,
        cards: progress.find((row) => row.userId === p.userId)?.cards ?? [],
        signatures: signatures.filter((c) => c.heroId === p.heroCardId),
        reserved: p.reserved,
      },
    ];
  });
}

export function sameAspects(locked: Aspect[], selected: unknown) {
  return (
    Array.isArray(selected) &&
    locked.length === selected.length &&
    locked.every((aspect) => selected.includes(aspect))
  );
}

export function sharedCopies(
  card: { packQuantities: Record<string, number> },
  products: Record<string, number>
) {
  return Object.entries(card.packQuantities).reduce(
    (total, [code, quantity]) => total + quantity * (products[code] ?? 0),
    0
  );
}

export function teamAvailability(
  pool: Pick<BuilderCard, 'allIds' | 'id' | 'isUnique' | 'name' | 'packQuantities'>[],
  products: Record<string, number>,
  teammates: { cards: DeckJson; name: string; uniqueNames: string[] }[]
) {
  const byId = new Map(pool.flatMap((card) => card.allIds.map((id) => [id, card] as const)));
  const usage = new Map<string, TeamCard>();
  const uniques = new Map<string, string[]>();
  for (const { name, uniqueNames } of teammates) {
    for (const title of uniqueNames) {
      const users = uniques.get(title) ?? [];
      users.push(name);
      uniques.set(title, users);
    }
  }
  for (const card of pool) {
    const copies = sharedCopies(card, products);
    usage.set(card.id, {
      copies,
      remaining: copies,
      uniqueWith: card.isUnique ? (uniques.get(card.name) ?? []) : [],
      usedBy: [],
    });
  }
  for (const { cards, name } of teammates) {
    for (const { cardId, quantity } of cards) {
      const card = byId.get(cardId);
      const entry = card && usage.get(card.id);
      if (!entry) continue;
      entry.remaining -= quantity;
      entry.usedBy.push(`${name} ×${quantity}`);
    }
  }
  return usage;
}

export function teamWarnings(
  cards: DeckJson,
  lookup: ReadonlyMap<string, { name: string }>,
  availability: ReadonlyMap<string, TeamCard>,
  signatures: Pick<BuilderCard, 'id' | 'name' | 'isUnique'>[] = []
): DeckValidationError[] {
  const warnings: DeckValidationError[] = [];
  for (const { cardId, quantity } of cards) {
    const card = lookup.get(cardId);
    const supply = availability.get(cardId);
    if (!card || !supply) continue;
    const unique = supply.uniqueWith.length > 0;
    const shortage = quantity > supply.remaining;
    if (!unique && !shortage) continue;
    const details = [];
    if (unique) details.push(`unique, also used by ${supply.uniqueWith.join(', ')}`);
    if (shortage)
      details.push(
        `${supply.copies - supply.remaining + quantity} needed, ${supply.copies} available`
      );
    if (!unique && supply.usedBy.length) details.push(supply.usedBy.join(', '));
    warnings.push({
      code: unique ? 'TEAM_UNIQUE' : 'OVER_OWNED',
      cardId,
      message: `${card.name}: ${details.join(' · ')}.`,
    });
  }
  // Signature cards are implicit: check uniqueness without spending shared copies.
  for (const card of signatures) {
    const users = availability.get(card.id)?.uniqueWith;
    if (!card.isUnique || !users?.length) continue;
    warnings.push({
      code: 'TEAM_UNIQUE',
      cardId: card.id,
      message: `${card.name}: unique signature card, also used by ${users.join(', ')}.`,
    });
  }
  return warnings;
}
