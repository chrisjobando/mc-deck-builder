import { afterEach, expect, it, vi } from 'vitest';

import { createGameDeletion } from '@/components/games/gameDeletion';
import { consumeResult, rememberResult } from '@/components/games/preferences';
import { gameActions } from '@/components/games/requests';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (cause: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

function setup() {
  const response = deferred<Response>();
  const fetch = vi.fn(() => response.promise);
  vi.stubGlobal('fetch', fetch);
  const values = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    removeItem: (key: string) => values.delete(key),
    setItem: (key: string, value: string) => values.set(key, value),
  });
  let pending = false;
  const transitions: boolean[] = [];
  const deletion = createGameDeletion((value) => {
    pending = value;
    transitions.push(value);
  });
  const navigate = vi.fn(() => {
    expect(pending).toBe(false);
  });
  const game = Object.freeze({ id: 'played game', notes: 'Keep this result', won: true });
  const snapshot = Object.freeze({
    hero: 'Beacon',
    cards: Object.freeze([Object.freeze({ cardId: 'saved', quantity: 1 })]),
  });
  async function submit() {
    if (await deletion.run(() => gameActions.remove(game.id))) {
      rememberResult('viewer', { kind: 'removed' });
      navigate();
    }
  }
  return {
    response,
    fetch,
    game,
    snapshot,
    submit,
    navigate,
    transitions,
    get pending() {
      return pending;
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it('waits for DELETE acknowledgment, retains played data, and allows only one in-flight submission', async () => {
  const state = setup();
  expect(state.pending).toBe(false);
  expect(state.fetch).not.toHaveBeenCalled();
  const submitted = state.submit();
  expect(state.pending).toBe(true);
  expect(state.fetch).toHaveBeenCalledExactlyOnceWith('/api/games/played%20game', {
    method: 'DELETE',
    redirect: 'manual',
  });
  await state.submit();
  expect(state.fetch).toHaveBeenCalledTimes(1);
  expect(state.transitions).toEqual([true]);
  expect(state.navigate).not.toHaveBeenCalled();
  expect(consumeResult('viewer')).toBeUndefined();
  expect(state.game).toEqual({ id: 'played game', notes: 'Keep this result', won: true });
  expect(state.snapshot).toEqual({
    hero: 'Beacon',
    cards: [{ cardId: 'saved', quantity: 1 }],
  });
  state.response.resolve(new Response(null, { status: 204 }));
  await submitted;
  expect(state.pending).toBe(false);
  expect(state.transitions).toEqual([true, false]);
  expect(state.navigate).toHaveBeenCalledTimes(1);
  expect(consumeResult('viewer')).toEqual({ kind: 'removed' });
  expect(consumeResult('viewer')).toBeUndefined();
});

it.each([
  {
    name: 'rejected fetch',
    settle: (response: ReturnType<typeof deferred<Response>>) =>
      response.reject(new Error('Connection lost')),
    message: 'Connection lost',
  },
  {
    name: 'failed DELETE',
    settle: (response: ReturnType<typeof deferred<Response>>) =>
      response.resolve(
        new Response(JSON.stringify({ error: 'Unable to delete' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        })
      ),
    message: 'Unable to delete',
  },
  {
    name: 'nonconfirmed result',
    settle: (response: ReturnType<typeof deferred<Response>>) =>
      response.resolve(
        new Response('{}', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      ),
    message: 'Removal was not confirmed. Refresh your games.',
  },
])('clears pending without navigation or data removal after $name', async ({ settle, message }) => {
  const state = setup();
  const submitted = state.submit();
  const failed = expect(submitted).rejects.toThrow(message);
  expect(state.pending).toBe(true);
  expect(state.navigate).not.toHaveBeenCalled();
  expect(consumeResult('viewer')).toBeUndefined();
  settle(state.response);
  await failed;
  expect(state.pending).toBe(false);
  expect(state.transitions).toEqual([true, false]);
  expect(state.navigate).not.toHaveBeenCalled();
  expect(state.game).toEqual({ id: 'played game', notes: 'Keep this result', won: true });
  expect(state.snapshot).toEqual({
    hero: 'Beacon',
    cards: [{ cardId: 'saved', quantity: 1 }],
  });
  state.fetch.mockResolvedValueOnce(new Response(null, { status: 204 }));
  await state.submit();
  expect(state.fetch).toHaveBeenCalledTimes(2);
  expect(state.transitions).toEqual([true, false, true, false]);
  expect(state.navigate).toHaveBeenCalledTimes(1);
  expect(consumeResult('viewer')).toEqual({ kind: 'removed' });
});

it('still navigates once after acknowledged deletion when optional storage is blocked', async () => {
  const state = setup();
  vi.stubGlobal('sessionStorage', {
    setItem: () => {
      throw new Error('Blocked storage');
    },
  });
  const submitted = state.submit();
  state.response.resolve(new Response(null, { status: 204 }));
  await submitted;
  expect(state.fetch).toHaveBeenCalledTimes(1);
  expect(state.navigate).toHaveBeenCalledTimes(1);
  expect(state.pending).toBe(false);
});

it('does not mark an unrelated saved-card request as deletion pending', async () => {
  const state = setup();
  const cards = gameActions.cards(state.game.id, 'beacon');
  expect(state.pending).toBe(false);
  expect(state.transitions).toEqual([]);
  expect(state.fetch).toHaveBeenCalledExactlyOnceWith('/api/games/played%20game?hero=beacon', {
    cache: 'no-store',
    redirect: 'manual',
  });
  state.response.resolve(
    new Response('{"cards":[]}', {
      headers: { 'Content-Type': 'application/json' },
    })
  );
  await expect(cards).resolves.toEqual([]);
  expect(state.pending).toBe(false);
  expect(state.navigate).not.toHaveBeenCalled();
});
