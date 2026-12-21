import { useEffect, useReducer, useRef, useState } from 'react';

import { builderImports } from '@/components/decks/deckActions';
import { ApiError, needsSignIn } from '@/lib/clientFetch';
import { DeckInputError, isRecord } from '@/lib/deckInput';
import { MAX_SIDEBOARD } from '@/lib/deckRules';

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

type Destination = { url: string } | 'view' | null;

export type Draft = Guide & {
  aspects: Aspect[];
  cards: DeckJson;
  name: string;
  sideboard: DeckJson;
};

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
  const conflict = error instanceof ApiError && [409, 412].includes(error.status);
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

export function useDeckBuilder(
  initial: Draft,
  heroId: string,
  deckId: string | undefined,
  onSave: SaveDeck,
  sessionMode = false,
  initialVersion?: string
) {
  const [draft, dispatch] = useReducer(editDeck, initial);
  const [saved, setSaved] = useState(initial);
  const [savedHeroId, setSavedHeroId] = useState(heroId);
  const [version, setVersion] = useState(initialVersion);
  const [id, setId] = useState(deckId);
  const [target, setTarget] = useState<Target>('cards');
  const [pending, setPending] = useState<'manual' | 'auto' | null>(null);
  const [failure, setFailure] = useState<{ draft: Draft; error: Error } | null>(null);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const [destination, setDestination] = useState<Destination>(null);
  const leaving = useRef(false);
  const dirty = heroId !== savedHeroId || !sameDeck(draft, saved);
  const { conflict, followUrl, leaveUrl } = deckNavigation(destination, {
    dirty,
    error: failure?.error,
    id,
    pending: !!pending,
  });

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
      setDestination({ url: link.href });
    }
    function restore() {
      leaving.current = false;
      setDestination(null);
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

  // A link clicked mid-save joins that write. Check the latest committed draft,
  // not the one captured when the request started, before following it.
  useEffect(() => {
    if (!followUrl || leaving.current) return;
    leaving.current = true;
    setDestination(null);
    window.location.assign(followUrl);
  }, [followUrl]);

  function leave(url = leaveUrl) {
    if (!url || inFlight.current) return;
    leaving.current = true;
    window.location.assign(url);
  }

  function save(afterSave?: 'view' | 'auto') {
    if (inFlight.current) return inFlight.current;
    if (conflict) return Promise.resolve(false);
    if (afterSave === 'view') setDestination('view');
    inFlight.current = persist(afterSave).finally(() => {
      inFlight.current = null;
      setPending(null);
    });
    return inFlight.current;
  }

  async function persist(afterSave?: 'view' | 'auto') {
    setPending(afterSave === 'auto' ? 'auto' : 'manual');
    setFailure(null);
    const snapshot = { ...draft, name: draft.name.trim() };
    try {
      const { deckId: nextId, version: nextVersion } = await onSave(
        { ...snapshot, heroCardId: heroId },
        id,
        version,
        heroId !== savedHeroId
      );
      setId(nextId);
      setSavedHeroId(heroId);
      setVersion(nextVersion);
      setSaved(afterSave === 'auto' ? draft : snapshot);
      if (afterSave !== 'auto') dispatch({ type: 'trim-name', snapshot: draft });
      if (!id && !sessionMode)
        history.replaceState(history.state, '', `/build?deck=${encodeURIComponent(nextId)}`);
      return true;
    } catch (cause) {
      setDestination((current) => (current === 'view' ? null : current));
      setFailure({
        draft,
        error: cause instanceof Error ? cause : new Error('Save not confirmed.'),
      });
      return false;
    }
  }

  function switchPick(pick: PickChange) {
    dispatch({ type: 'switch', pick });
    if (!conflict) setFailure(null);
    setTarget('cards');
  }

  return {
    cancelLeave: () => setDestination(null),
    conflict,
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
    setTarget,
    switchPick,
    target,
    version,
  };
}
