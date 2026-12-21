import { EventEmitter } from 'node:events';

import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';

import { watchLobby } from '@/components/sessions/lobbyRefresh';
import { EVENTS } from '@/lib/pusherEvents';

import type { readLobby } from '@/components/sessions/requests';
import type { LobbySnapshot } from '@/lib/sessions';

vi.hoisted(() => {
  vi.stubEnv('PUBLIC_PUSHER_CLUSTER', 'fixture');
  vi.stubEnv('PUBLIC_PUSHER_KEY', 'fixture');
});
vi.mock('pusher-js', () => ({
  default: class {
    connection = connection;
    subscribe = () => channel;
    unsubscribe = vi.fn();
  },
}));

const channel = events();
const connection = events();
const initial: LobbySnapshot = {
  collectionMode: 'single',
  collectionOwnerId: null,
  conflicts: [],
  hasResult: false,
  hostId: 'host',
  id: 'room',
  inviteCode: 'ABC123',
  kitVersion: null,
  modularSetCodes: [],
  name: 'Room',
  participants: [
    {
      aspects: [],
      deckId: null,
      deckName: null,
      heroCardId: 'hero',
      heroHealth: 10,
      heroIdentities: [],
      heroImageUrl: null,
      heroName: 'Hero',
      id: 'second',
      isLocked: true,
      isMultiAspect: false,
      joinedAt: '',
      managed: true,
      request: null,
      reserved: [],
      userId: 'seat:second',
      userImage: null,
      userName: 'Sam',
    },
  ],
  productCounts: { core: 1 },
  progress: [],
  scenarioLocked: false,
  signatures: [],
  status: 'building',
  villainSetCode: null,
};
const listeners = { change: vi.fn(), error: vi.fn(), refreshing: vi.fn() };
const read = vi.fn<typeof readLobby>();
let watcher: ReturnType<typeof watchLobby>;

function events() {
  const emitter = new EventEmitter();
  return Object.assign(emitter, { bind: emitter.on, unbind: emitter.off });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal('window', Object.assign(new EventTarget(), { clearInterval, setInterval }));
  read.mockResolvedValue(structuredClone(initial));
  watcher = watchLobby(initial, 'builder', read, listeners);
});

afterEach(() => {
  watcher.stop();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

afterAll(() => vi.unstubAllEnvs());

it('coalesces five invalidations and a manual refresh, discarding the superseded response', async () => {
  const first = Promise.withResolvers<LobbySnapshot>();
  const last = Promise.withResolvers<LobbySnapshot>();
  read.mockReturnValueOnce(first.promise).mockReturnValueOnce(last.promise);
  for (let i = 0; i < 5; i++) channel.emit(EVENTS.LOBBY_UPDATED);
  const finished = watcher.refresh(true);
  await vi.advanceTimersByTimeAsync(4000);
  expect(read).toHaveBeenCalledTimes(1);
  expect(read.mock.calls[0][1].aborted).toBe(false);
  first.resolve({ ...initial, status: 'completed' });
  await vi.advanceTimersByTimeAsync(0);
  expect(read).toHaveBeenCalledTimes(2);
  expect(listeners.change).not.toHaveBeenCalled();
  expect(listeners.refreshing.mock.calls).toEqual([[true]]);
  const updated = {
    ...initial,
    participants: [{ ...initial.participants[0], reserved: ['card', 'other'] }],
  };
  last.resolve(updated);
  await finished;
  expect(listeners.refreshing.mock.calls).toEqual([[true], [false]]);
  expect(listeners.change).toHaveBeenCalledExactlyOnceWith(updated, 'Sam: reservations changed');
  const reordered = structuredClone(updated);
  reordered.participants[0].reserved.reverse();
  read.mockResolvedValue(reordered);
  await watcher.refresh();
  expect(read.mock.lastCall?.[3]).toBe(updated);
  expect(listeners.change).toHaveBeenCalledTimes(1);
});

it('polls until subscribed, skips hidden reads and reconciles after disconnect and return', async () => {
  await vi.advanceTimersByTimeAsync(4000);
  expect(read).toHaveBeenCalledTimes(1);
  channel.emit('pusher:subscription_succeeded');
  await vi.advanceTimersByTimeAsync(29999);
  expect(read).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1);
  expect(read).toHaveBeenCalledTimes(3);
  expect(listeners.change).not.toHaveBeenCalled();
  connection.emit('state_change', { current: 'unavailable' });
  read.mockRejectedValueOnce(new Error('Offline'));
  await vi.advanceTimersByTimeAsync(4000);
  expect(listeners.error).toHaveBeenCalledWith(expect.objectContaining({ message: 'Offline' }));
  Object.assign(document, { hidden: true });
  channel.emit(EVENTS.PARTICIPANT_UPDATED);
  await vi.advanceTimersByTimeAsync(12000);
  expect(read).toHaveBeenCalledTimes(4);
  const next = { ...initial, productCounts: { core: 2 } };
  read.mockResolvedValue(next);
  Object.assign(document, { hidden: false });
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(0);
  expect(listeners.error).toHaveBeenLastCalledWith(null);
  expect(listeners.change).toHaveBeenCalledExactlyOnceWith(next, 'Shared collection changed');
  channel.emit('pusher:subscription_succeeded');
  await vi.advanceTimersByTimeAsync(10000);
  expect(read).toHaveBeenCalledTimes(6);
  expect(listeners.change).toHaveBeenCalledTimes(1);
});

it('adjusts the fallback interval on phase change and ignores late responses after unmount', async () => {
  const completed = { ...initial, status: 'completed' as const };
  read.mockResolvedValueOnce(completed);
  window.dispatchEvent(new Event('pageshow'));
  await vi.advanceTimersByTimeAsync(9999);
  expect(read).toHaveBeenCalledTimes(1);
  expect(listeners.change).toHaveBeenCalledExactlyOnceWith(completed, 'Phase: Completed');
  const delayed = Promise.withResolvers<LobbySnapshot>();
  read.mockReturnValueOnce(delayed.promise);
  await vi.advanceTimersByTimeAsync(1);
  const queued = watcher.refresh();
  watcher.stop();
  expect(read.mock.lastCall?.[1].aborted).toBe(true);
  delayed.resolve(initial);
  await queued;
  window.dispatchEvent(new Event('pageshow'));
  channel.emit(EVENTS.LOBBY_UPDATED);
  await vi.advanceTimersByTimeAsync(30000);
  expect(connection.listenerCount('state_change')).toBe(0);
  expect(read).toHaveBeenCalledTimes(2);
  expect(listeners.change).toHaveBeenCalledTimes(1);
});
