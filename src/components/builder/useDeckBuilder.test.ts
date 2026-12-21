import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  canMoveCopy,
  deckNavigation,
  editDeck,
  sameDeck,
  saveDeck,
} from '@/components/builder/useDeckBuilder';
import { ApiError } from '@/lib/clientFetch';
import { parseStrategy } from '@/lib/deckInput';

import type { Draft } from '@/components/builder/useDeckBuilder';

const draft: Draft = {
  description: null,
  strategy: parseStrategy(),
  name: 'Test deck',
  aspects: ['Justice'],
  cards: [{ cardId: 'a', quantity: 1 }],
  sideboard: [],
};

afterEach(() => vi.unstubAllGlobals());

describe('builder edits', () => {
  it('tracks strategy-only edits and keeps them when loading a starter', () => {
    const guide = {
      description: 'Play patiently.',
      strategy: parseStrategy({ priorities: ['a'] }),
    };
    const initial = { ...draft, cards: [] };
    const edited = editDeck(initial, { type: 'strategy', guide });
    expect(sameDeck(initial, edited)).toBe(false);
    expect(sameDeck(edited, { ...edited, strategy: parseStrategy() })).toBe(false);
    expect(sameDeck(edited, { ...edited, strategy: parseStrategy(guide.strategy) })).toBe(true);
    const started = editDeck(edited, {
      type: 'precon',
      precon: { aspects: draft.aspects, cards: draft.cards },
    });
    expect(started).toMatchObject(guide);
    expect(sameDeck(editDeck(started, { type: 'strategy', guide: draft }), draft)).toBe(true);
  });

  it('keeps the main deck independent from the sideboard and enforces both caps', () => {
    const add = { type: 'quantity', target: 'sideboard', cardId: 'a', delta: 1, max: 1 } as const;
    const next = editDeck(draft, add);
    expect(next.cards).toEqual(draft.cards);
    expect(next.sideboard).toEqual([{ cardId: 'a', quantity: 1 }]);
    expect(editDeck(next, add)).toEqual(next);
    const full = {
      ...draft,
      sideboard: Array.from({ length: 5 }, (_, i) => ({ cardId: `slot${i}`, quantity: 3 })),
    };
    expect(editDeck(full, add)).toEqual(full);
    expect(sameDeck(editDeck(next, { ...add, delta: -1 }), draft)).toBe(true);
  });

  it('moves one copy in either direction without losing cards when a transfer is blocked', () => {
    const move = { type: 'move', cardId: 'a', from: 'cards', max: 2 } as const;
    const source = { ...draft, cards: [{ cardId: 'a', quantity: 2 }] };
    const split = editDeck(source, move);
    expect(split).toEqual({ ...draft, sideboard: draft.cards });
    expect(editDeck(split, { ...move, from: 'sideboard' })).toEqual(source);
    expect(editDeck(split, { ...move, max: 1 })).toEqual(split);
    expect(editDeck(draft, { ...move, from: 'sideboard' })).toEqual(draft);
    const full = { ...draft, sideboard: [{ cardId: 'b', quantity: 15 }] };
    expect(editDeck(full, move)).toEqual(full);
  });

  it('allows moving out of a full sideboard but not into a full pile or past the copy limit', () => {
    const full = {
      ...draft,
      sideboard: ['a', 'b', 'c', 'd', 'e'].map((cardId) => ({ cardId, quantity: 3 })),
    };
    expect(canMoveCopy(full, 'a', 'sideboard', 1)).toBe(false);
    expect(canMoveCopy(full, 'a', 'sideboard', 3)).toBe(true);
    expect(canMoveCopy(full, 'a', 'cards', 4)).toBe(false);
    const moved = editDeck(full, { type: 'move', cardId: 'a', from: 'sideboard', max: 3 });
    expect(moved.cards).toEqual([{ cardId: 'a', quantity: 2 }]);
    expect(canMoveCopy(moved, 'a', 'cards', 3)).toBe(true);
    expect(editDeck(moved, { type: 'move', cardId: 'a', from: 'cards', max: 3 })).toEqual(full);
  });

  it('switches a single aspect without discarding cards and limits multiple picks', () => {
    const select = { type: 'aspect', aspect: 'Leadership', limit: 1 } as const;
    expect(editDeck(draft, select)).toEqual({ ...draft, aspects: ['Leadership'] });
    const dual = editDeck(draft, { ...select, limit: 2 });
    expect(editDeck(dual, { ...select, aspect: 'Protection', limit: 2 })).toEqual(dual);
    expect(sameDeck(dual, { ...dual, aspects: ['Leadership', 'Justice'] })).toBe(true);
  });

  it('applies a starter only to an empty deck, retaining the name and sideboard', () => {
    const empty = { ...draft, cards: [], sideboard: draft.cards };
    const precon = { aspects: draft.aspects, cards: [{ cardId: 'b', quantity: 2 }] };
    expect(editDeck(empty, { type: 'precon', precon })).toEqual({ ...empty, ...precon });
    expect(editDeck(draft, { type: 'precon', precon })).toEqual(draft);
  });
});

describe('builder saves', () => {
  const body = { ...draft, heroCardId: '01001a' };

  it('keeps the switch destination during a save, expiry, and newer edits until confirmed', () => {
    const target = { url: '/build?session=ABC123&seat=2' };
    const confirmed = { dirty: false, id: 'saved', pending: false };
    for (const state of [
      { ...confirmed, pending: true },
      { ...confirmed, error: new ApiError(401, 'Sign in') },
      { ...confirmed, dirty: true },
      { ...confirmed, id: undefined },
    ]) {
      expect(deckNavigation(target, state)).toEqual({
        conflict: false,
        followUrl: null,
        leaveUrl: target.url,
      });
    }
    expect(deckNavigation(target, confirmed).followUrl).toBe(target.url);
    expect(deckNavigation(null, confirmed).followUrl).toBeNull();
    expect(deckNavigation('view', confirmed).followUrl).toBe('/decks/saved');
  });

  it.each([false, true])('halts stale revisions (hero switch: %s)', async (switchHero) => {
    const request = vi
      .fn()
      .mockResolvedValue(Response.json({ error: 'Stale deck' }, { status: 409 }));
    vi.stubGlobal('fetch', request);
    const error = await saveDeck(body, 'saved', 'old', switchHero).catch((cause: Error) => cause);
    if (!(error instanceof ApiError)) throw new Error('Expected a revision conflict');
    expect(
      deckNavigation({ url: '/sessions' }, { dirty: true, error, id: 'saved', pending: false })
    ).toEqual({ conflict: true, followUrl: null, leaveUrl: '/sessions' });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('trims only a confirmed name without overwriting a newer edit', () => {
    const editing = { ...draft, name: 'More edits ' };
    expect(editDeck(editing, { type: 'trim-name', snapshot: draft })).toBe(editing);
    expect(editDeck(editing, { type: 'trim-name', snapshot: editing }).name).toBe('More edits');
  });

  it('saves an explicitly switched solo draft to its existing deck ID and revision', async () => {
    const version = new Date().toISOString();
    const request = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ deckId: 'saved', version: 'new' }));
    vi.stubGlobal('fetch', request);
    const pick = {
      ...body,
      heroCardId: '01010a',
      aspects: ['Leadership'] satisfies Draft['aspects'],
    };
    const switched = editDeck(draft, { type: 'switch', pick });
    expect(switched).toMatchObject({ aspects: ['Leadership'], strategy: draft.strategy });
    expect(request).not.toHaveBeenCalled();
    expect(
      await saveDeck({ ...switched, heroCardId: pick.heroCardId }, 'saved', version, true)
    ).toEqual({ deckId: 'saved', version: 'new' });
    expect(request).toHaveBeenCalledTimes(1);
    expect(JSON.parse(request.mock.calls[0][1].body)).toMatchObject({
      currentId: 'saved',
      version,
      mode: 'switch',
      deck: { heroCardId: pick.heroCardId },
    });
  });

  it('creates once and updates the saved ID, including the sideboard', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ deckId: 'saved', version: 'first' }, { status: 201 }))
      .mockResolvedValueOnce(
        new Response(null, { status: 204, headers: { 'X-Deck-Version': 'second' } })
      );
    vi.stubGlobal('fetch', request);
    const { deckId, version } = await saveDeck(body);
    expect(deckId).toBe('saved');
    const updated = { ...body, sideboard: draft.cards };
    expect(await saveDeck(updated, deckId, version)).toEqual({ deckId, version: 'second' });
    expect(request).toHaveBeenLastCalledWith(
      '/api/decks/saved',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ ...updated, version: 'first' }),
      })
    );
  });

  it('does not treat a sign-in page, redirect or missing ID as a save', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 302 }))
      .mockResolvedValueOnce(new Response('<html>Sign in</html>'))
      .mockResolvedValueOnce(Response.json({}, { status: 201 }));
    vi.stubGlobal('fetch', request);
    await expect(saveDeck(body)).rejects.toMatchObject({ status: 401 });
    await expect(saveDeck(body, 'saved', 'first')).rejects.toThrow(/not confirm/);
    await expect(saveDeck(body)).rejects.toThrow(/not confirm/);
  });
});
