import type { Aspect } from '@/lib/db';

export type { Aspect };

/**
 * One row in `Deck.cards`, `Deck.sideboard` or `Precon.cards`.
 * `cardId` is the MarvelCDB card code (DeckCard.id).
 */
export type DeckCardEntry = { cardId: string; quantity: number };

/**
 * Chosen cards only. Signature cards are implicit and never stored here.
 */
export type DeckJson = DeckCardEntry[];
