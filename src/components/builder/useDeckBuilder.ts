import { builderImports } from '@/components/decks/deckActions';
import { ApiError, needsSignIn } from '@/lib/clientFetch';
import { DeckInputError, isRecord, parseStrategy } from '@/lib/deckInput';
import { isAspect, isDeckJson, MAX_SIDEBOARD } from '@/lib/deckRules';
import { ROOM_CHANGED } from '@/lib/sessionConstants';

import type { PickChange } from '@/lib/changePick';
import type { Guide } from '@/lib/deckStrategy';
import type { Aspect, DeckJson } from '@/lib/types';

type Action =
  | { snapshot: Draft; type: 'trim-name' }
  | { cards: DeckJson; type: 'suggestion' }
  | { pick: PickChange; type: 'switch' }
  | { guide: Guide; type: 'strategy' }
  | { name: string; type: 'name' }
  | { aspect: Aspect; limit: number; type: 'aspect' }
  | { precon: Pick<Draft, 'aspects' | 'cards'>; type: 'precon' }
  | { cardId: string; from: Target; max: number; type: 'move' }
  | { cardId: string; delta: 1 | -1; max: number; target: Target; type: 'quantity' };

type CopyLimit = {
  available?: number;
  cardId: string;
  max: number;
  shared?: boolean;
  target: Target;
  transfer?: boolean;
};

type Destination = { url: string } | 'view' | null;

export type Draft = Guide & {
  aspects: Aspect[];
  cards: DeckJson;
  name: string;
  sideboard: DeckJson;
};

export type ReadDeck = (id: string) => Promise<{
  deckId: string;
  draft: Draft & { heroCardId: string };
  version: string;
}>;

export type SaveDeck = (
  draft: Draft & { heroCardId: string },
  id?: string,
  version?: string,
  switchHero?: boolean
) => Promise<{ deckId: string; version: string }>;
export type Target = 'cards' | 'sideboard';

export function canMoveCopy(draft: Draft, cardId: string, from: Target, max: number) {
  const destination = from === 'cards' ? draft.sideboard : draft.cards;
  if (
    from === 'cards' &&
    destination.reduce((sum, entry) => sum + entry.quantity, 0) >= MAX_SIDEBOARD
  )
    return false;
  return (
    draft[from].some((entry) => entry.cardId === cardId && entry.quantity > 0) &&
    (destination.find((entry) => entry.cardId === cardId)?.quantity ?? 0) < max
  );
}

export function deckNavigation(
  destination: Destination,
  { dirty, error, id, pending }: { dirty: boolean; error?: Error; id?: string; pending: boolean }
) {
  // A moved room (409 + ROOM_CHANGED) leaves this deck untouched; only a conflict on the
  // deck itself must lock the editor.
  const conflict =
    error instanceof ApiError && [409, 412].includes(error.status) && error.code !== ROOM_CHANGED;
  const confirmed = !!id && !pending && !error;
  const url =
    destination === 'view'
      ? confirmed
        ? `/decks/${encodeURIComponent(id)}`
        : null
      : (destination?.url ?? null);
  return confirmed && !dirty
    ? { conflict, followUrl: url, leaveUrl: null }
    : { conflict, followUrl: null, leaveUrl: url };
}

export function editDeck(draft: Draft, action: Action): Draft {
  switch (action.type) {
    case 'trim-name':
      return draft === action.snapshot && draft.name !== draft.name.trim()
        ? { ...draft, name: draft.name.trim() }
        : draft;
    case 'suggestion':
      return { ...draft, cards: action.cards };
    case 'switch': {
      const { name, aspects, cards, sideboard } = action.pick;
      return { ...draft, name, aspects, cards, sideboard };
    }
    case 'strategy':
      return { ...draft, description: action.guide.description, strategy: action.guide.strategy };
    case 'name':
      return { ...draft, name: action.name };
    case 'precon':
      return draft.cards.length ? draft : { ...draft, ...action.precon };
    case 'aspect': {
      const { aspect, limit } = action;
      if (draft.aspects.includes(aspect)) {
        return { ...draft, aspects: draft.aspects.filter((value) => value !== aspect) };
      }
      if (limit === 1) return { ...draft, aspects: [aspect] };
      if (draft.aspects.length >= limit) return draft;
      return { ...draft, aspects: [...draft.aspects, aspect] };
    }
    case 'move': {
      const { cardId, from, max } = action;
      if (!canMoveCopy(draft, cardId, from, max)) return draft;
      const target = from === 'cards' ? 'sideboard' : 'cards';
      const change = { type: 'quantity', cardId, max } as const;
      const removed = editDeck(draft, { ...change, target: from, delta: -1 });
      return editDeck(removed, { ...change, target, delta: 1 });
    }
    case 'quantity': {
      const { cardId, delta, max, target } = action;
      const entries = draft[target];
      if (
        target === 'sideboard' &&
        delta > 0 &&
        entries.reduce((sum, entry) => sum + entry.quantity, 0) >= MAX_SIDEBOARD
      )
        return draft;
      const previous = entries.find((entry) => entry.cardId === cardId);
      const quantity = (previous?.quantity ?? 0) + delta;
      if (quantity < 0 || (delta > 0 && quantity > max)) return draft;
      const next = previous
        ? entries
            .map((entry) => (entry === previous ? { cardId, quantity } : entry))
            .filter((entry) => entry.quantity > 0)
        : [...entries, { cardId, quantity }];
      return { ...draft, [target]: next };
    }
  }
}

export function getCopyLimit(
  draft: Pick<Draft, 'cards' | 'sideboard'>,
  { available, cardId, max, shared = false, target, transfer = false }: CopyLimit
) {
  if (target === 'sideboard') {
    const otherCards = draft.sideboard.reduce(
      (total, entry) => total + (entry.cardId === cardId ? 0 : entry.quantity),
      0
    );
    max = Math.min(max, Math.max(0, MAX_SIDEBOARD - otherCards));
  }
  // Solo transfers conserve copies; team sideboards do not reserve shared stock.
  if (available === undefined || (shared && target === 'sideboard') || (!shared && transfer)) {
    return max;
  }
  const other = shared
    ? 0
    : (draft[target === 'cards' ? 'sideboard' : 'cards'].find((entry) => entry.cardId === cardId)
        ?.quantity ?? 0);
  return Math.min(max, Math.max(0, available - other));
}

export const readDeck: ReadDeck = async (id) => {
  const response = await fetch(`/api/decks/${encodeURIComponent(id)}`, {
    cache: 'no-store',
    redirect: 'manual',
  });
  if (needsSignIn(response)) {
    throw new ApiError(401, 'Your session expired. Sign in in another tab, then retry here.');
  }
  const json: unknown = response.headers.get('content-type')?.includes('application/json')
    ? await response.json()
    : null;
  if (!response.ok) {
    throw new ApiError(
      response.status,
      isRecord(json) && typeof json.error === 'string'
        ? json.error
        : 'Could not check the stored deck. Your changes are still here.'
    );
  }
  if (
    !isRecord(json) ||
    json.deckId !== id ||
    typeof json.version !== 'string' ||
    !json.version ||
    !isRecord(json.draft)
  ) {
    throw new Error('The server did not confirm the stored deck. Your changes are still here.');
  }
  const { aspects, cards, description, heroCardId, name, sideboard, strategy } = json.draft;
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    typeof heroCardId !== 'string' ||
    !heroCardId ||
    (description !== null && typeof description !== 'string') ||
    !Array.isArray(aspects) ||
    !aspects.every(isAspect) ||
    !isDeckJson(cards) ||
    !isDeckJson(sideboard) ||
    !isRecord(strategy)
  ) {
    throw new Error('The server did not confirm the stored deck. Your changes are still here.');
  }
  return {
    deckId: id,
    draft: {
      aspects,
      cards,
      description,
      heroCardId,
      name,
      sideboard,
      strategy: parseStrategy(strategy),
    },
    version: json.version,
  };
};

export function sameDeck(a: Draft, b: Draft) {
  function sameEntries(left: DeckJson, right: DeckJson) {
    if (left === right) return true;
    if (left.length !== right.length) return false;
    const quantities = new Map(left.map((entry) => [entry.cardId, entry.quantity]));
    return right.every((entry) => quantities.get(entry.cardId) === entry.quantity);
  }
  return (
    a.name === b.name &&
    a.description === b.description &&
    (a.strategy === b.strategy || JSON.stringify(a.strategy) === JSON.stringify(b.strategy)) &&
    a.aspects.length === b.aspects.length &&
    a.aspects.every((aspect) => b.aspects.includes(aspect)) &&
    sameEntries(a.cards, b.cards) &&
    sameEntries(a.sideboard, b.sideboard)
  );
}

export const saveDeck: SaveDeck = async (draft, id, version, switchHero) => {
  if (id && !version) throw new Error('Reload this deck before saving. Its version is missing.');
  if (id && switchHero) {
    const { description, strategy, ...deck } = draft;
    try {
      return await builderImports.apply({
        currentId: id,
        deck,
        guide: { description, strategy },
        mode: 'switch',
        version,
      });
    } catch (error) {
      if (error instanceof DeckInputError) throw new ApiError(error.status, error.message);
      throw error;
    }
  }
  const response = await fetch(id ? `/api/decks/${encodeURIComponent(id)}` : '/api/builder/save', {
    method: id ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...draft, version }),
    redirect: 'manual',
  });
  if (needsSignIn(response)) {
    throw new ApiError(401, 'Your session expired. Sign in in another tab, then retry here.');
  }
  const updated = response.headers.get('X-Deck-Version');
  if (id && response.status === 204 && updated) return { deckId: id, version: updated };
  const json: unknown = response.headers.get('content-type')?.includes('application/json')
    ? await response.json()
    : null;
  if (
    !id &&
    response.status === 201 &&
    isRecord(json) &&
    typeof json.deckId === 'string' &&
    json.deckId &&
    typeof json.version === 'string' &&
    json.version
  ) {
    return { deckId: json.deckId, version: json.version };
  }
  throw new ApiError(
    response.status,
    isRecord(json) && typeof json.error === 'string'
      ? json.error
      : 'The server did not confirm the save. Your changes are still here.'
  );
};

export function writeOutcome(
  stored: Awaited<ReturnType<ReadDeck>>,
  attempted: { draft: Draft & { heroCardId: string }; id?: string; version?: string }
) {
  if (stored.deckId !== attempted.id || !stored.version) return 'other';
  if (stored.version === attempted.version) return 'unchanged';
  // Compare with the canonical strategy shape returned by the server.
  const sent = { ...attempted.draft, strategy: parseStrategy(attempted.draft.strategy) };
  return stored.draft.heroCardId === sent.heroCardId && sameDeck(stored.draft, sent)
    ? 'committed'
    : 'other';
}
