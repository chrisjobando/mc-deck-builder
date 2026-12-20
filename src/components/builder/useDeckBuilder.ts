import { useEffect, useReducer, useRef, useState } from 'react';

import { ApiError } from '@/lib/clientFetch';
import { isRecord } from '@/lib/deckInput';
import { MAX_SIDEBOARD } from '@/lib/deckRules';

import type { Guide } from '@/lib/deckStrategy';
import type { Aspect, DeckJson } from '@/lib/types';

type Action =
  | { guide: Guide; type: 'strategy' }
  | { name: string; type: 'name' }
  | { aspect: Aspect; limit: number; type: 'aspect' }
  | { precon: Pick<Draft, 'aspects' | 'cards'>; type: 'precon' }
  | { cardId: string; from: Target; max: number; type: 'move' }
  | { cardId: string; delta: 1 | -1; max: number; target: Target; type: 'quantity' };

export type Draft = Guide & {
  aspects: Aspect[];
  cards: DeckJson;
  name: string;
  sideboard: DeckJson;
};

export type SaveDeck = (draft: Draft & { heroCardId: string }, id?: string) => Promise<string>;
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

export function editDeck(draft: Draft, action: Action): Draft {
  switch (action.type) {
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

export const saveDeck: SaveDeck = async (draft, id) => {
  const response = await fetch(id ? `/api/decks/${encodeURIComponent(id)}` : '/api/builder/save', {
    method: id ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(draft),
    redirect: 'manual',
  });
  if (
    response.type === 'opaqueredirect' ||
    response.redirected ||
    response.status === 401 ||
    response.status === 302
  ) {
    throw new ApiError(401, 'Your session expired. Sign in in another tab, then retry here.');
  }
  if (id && response.status === 204) return id;
  const json: unknown = response.headers.get('content-type')?.includes('application/json')
    ? await response.json()
    : null;
  if (
    !id &&
    response.status === 201 &&
    isRecord(json) &&
    typeof json.deckId === 'string' &&
    json.deckId
  ) {
    return json.deckId;
  }
  throw new ApiError(
    response.status,
    isRecord(json) && typeof json.error === 'string'
      ? json.error
      : 'The server did not confirm the save. Your changes are still here.'
  );
};

export function useDeckBuilder(
  initial: Draft,
  heroId: string,
  deckId: string | undefined,
  onSave: SaveDeck,
  sessionMode = false
) {
  const [draft, dispatch] = useReducer(editDeck, initial);
  const [saved, setSaved] = useState(initial);
  const [id, setId] = useState(deckId);
  const [target, setTarget] = useState<Target>('cards');
  const [pending, setPending] = useState<'manual' | 'auto' | null>(null);
  const [failure, setFailure] = useState<{ draft: Draft; error: Error } | null>(null);
  const inFlight = useRef(false);
  const [leaveUrl, setLeaveUrl] = useState<string | null>(null);
  const leaving = useRef(false);
  const dirty = !sameDeck(draft, saved);

  useEffect(() => {
    if (!dirty && !pending) {
      leaving.current = false;
      return;
    }
    function beforeUnload(event: BeforeUnloadEvent) {
      if (leaving.current) return;
      event.preventDefault();
      event.returnValue = true;
    }
    function followLink(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = event.target instanceof Element && event.target.closest('a[href]');
      if (
        !(link instanceof HTMLAnchorElement) ||
        link.hasAttribute('download') ||
        (link.target && link.target !== '_self') ||
        link.origin !== location.origin ||
        link.getAttribute('href')?.startsWith('#')
      )
        return;
      event.preventDefault();
      if (pending !== 'manual') setLeaveUrl(link.href);
    }
    function restore() {
      leaving.current = false;
      setLeaveUrl(null);
    }
    window.addEventListener('pageshow', restore);
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('click', followLink);
    return () => {
      window.removeEventListener('pageshow', restore);
      window.removeEventListener('beforeunload', beforeUnload);
      document.removeEventListener('click', followLink);
    };
  }, [dirty, pending]);

  function leave() {
    if (!leaveUrl) return;
    leaving.current = true;
    window.location.assign(leaveUrl);
  }

  async function save(afterSave?: 'view' | 'auto') {
    if (inFlight.current) return false;
    inFlight.current = true;
    setPending(afterSave === 'auto' ? 'auto' : 'manual');
    setFailure(null);
    const snapshot = { ...draft, name: draft.name.trim() };
    try {
      const nextId = await onSave({ ...snapshot, heroCardId: heroId }, id);
      setId(nextId);
      setSaved(afterSave === 'auto' ? draft : snapshot);
      if (afterSave !== 'auto') dispatch({ type: 'name', name: snapshot.name });
      if (!id && !sessionMode)
        history.replaceState(history.state, '', `/build?deck=${encodeURIComponent(nextId)}`);
      if (afterSave === 'view') {
        leaving.current = true;
        window.location.assign(`/decks/${encodeURIComponent(nextId)}`);
      }
      return true;
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      setFailure({ draft, error: cause });
      return false;
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  return {
    dirty,
    dispatch,
    draft,
    error: failure?.error ?? null,
    failedCurrent: failure?.draft === draft,
    id,
    leave,
    leaveUrl,
    save,
    pending,
    saving: pending === 'manual',
    setLeaveUrl,
    setTarget,
    target,
  };
}
