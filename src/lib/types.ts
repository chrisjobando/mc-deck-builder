import type { Aspect } from '@/lib/db';

export type { Aspect };

/**
 * One row in `Deck.cards` JSON.
 * `cardId` is the MarvelCDB card code (DeckCard.id).
 */
export type DeckCardEntry = { cardId: string; quantity: number };

/**
 * Shape of `Deck.cards` (Prisma `Json` field) and the wire format
 * for /api/builder/save, /api/decks/[id], /api/sessions/[code]/save-deck.
 */
export type DeckJson = DeckCardEntry[];
