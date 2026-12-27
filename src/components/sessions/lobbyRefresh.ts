import { subscribeSession } from '@/lib/realtimeClient';
import { STATUS_LABEL } from '@/lib/sessionConstants';

import type { LobbyView, readLobby } from '@/components/sessions/requests';
import type { LobbySnapshot } from '@/lib/sessions';

type Listeners = {
  change: (session: LobbySnapshot, recap: string | null) => void;
  error: (cause: Error | null) => void;
  refreshing: (manual: boolean) => void;
};

function collectionKey(products: LobbySnapshot['productCounts']) {
  return JSON.stringify(
    Object.keys(products)
      .sort()
      .map((code) => [code, products[code]])
  );
}

function recap(previous: LobbySnapshot, next: LobbySnapshot) {
  const changes: string[] = [];
  if (previous.status !== next.status) changes.push(`Phase: ${STATUS_LABEL[next.status]}`);
  if (previous.hasResult !== next.hasResult && next.status === 'completed')
    changes.push(next.hasResult ? 'Result recorded' : 'Result removed');
  if (previous.participants.some((p) => !next.participants.some((s) => s.id === p.id)))
    changes.push('Seat removed');
  for (const p of next.participants) {
    const before = previous.participants.find((s) => s.id === p.id);
    const name = p.userName || 'Player';
    if (!before) changes.push(p.managed ? `${name}: seat added` : `${name} joined`);
    else if (p.userId !== before.userId) changes.push(`${name} took over a seat`);
    else if (p.request?.id !== before.request?.id) changes.push(`${name}: seat request changed`);
    else if (p.isLocked !== before.isLocked)
      changes.push(`${name}: ${p.isLocked ? 'ready' : 'choosing a hero'}`);
    else if (p.heroCardId !== before.heroCardId || String(p.aspects) !== String(before.aspects))
      changes.push(`${name}: pick changed`);
    else if (previous.status === next.status) {
      const progress = (s: LobbySnapshot) => s.progress.find((row) => row.userId === p.userId);
      if (JSON.stringify([...p.reserved].sort()) !== JSON.stringify([...before.reserved].sort()))
        changes.push(`${name}: protected cards changed`);
      else if (
        p.deckId !== before.deckId ||
        p.deckName !== before.deckName ||
        JSON.stringify(progress(previous)) !== JSON.stringify(progress(next))
      )
        changes.push(`${name}: deck updated`);
    }
  }
  if (collectionKey(previous.productCounts) !== collectionKey(next.productCounts))
    changes.push(
      next.soloTracking === undefined ? 'Shared collection changed' : 'Collection changed'
    );
  if (
    previous.status === next.status &&
    JSON.stringify(previous.conflicts) !== JSON.stringify(next.conflicts)
  )
    changes.push('Team warnings changed');
  if (
    previous.name !== next.name ||
    previous.collectionMode !== next.collectionMode ||
    previous.collectionOwnerId !== next.collectionOwnerId ||
    previous.villainSetCode !== next.villainSetCode ||
    JSON.stringify(previous.modularSetCodes) !== JSON.stringify(next.modularSetCodes)
  )
    changes.push('Lobby setup changed');
  return changes.slice(0, 2).join(' · ') || null;
}

function snapshotKey({
  signatures,
  kitVersion,
  hasResult,
  productCounts,
  participants,
  ...room
}: LobbySnapshot) {
  // Child records can change without touching the session timestamp.
  return JSON.stringify([
    room,
    hasResult,
    kitVersion ?? signatures,
    collectionKey(productCounts),
    participants.map(({ reserved, ...seat }) => [seat, [...reserved].sort()]),
  ]);
}

export function watchLobby(
  initial: LobbySnapshot,
  view: LobbyView,
  read: typeof readLobby,
  listeners: Listeners
) {
  const controller = new AbortController();
  const { signal } = controller;
  let current = initial;
  let key = snapshotKey(current);
  let subscribed = false;
  let timer: number;
  let pending: Promise<void> | undefined;
  let trailing = false;
  let manual = false;
  let failed = false;

  function schedule() {
    window.clearInterval(timer);
    const active = current.status === 'drafting' || current.status === 'building';
    timer = window.setInterval(
      () => {
        if (!pending) update();
      },
      subscribed ? 30000 : active ? 4000 : 10000
    );
  }

  async function drain() {
    do {
      trailing = false;
      try {
        const next = await read(current.inviteCode, signal, view, current);
        // An invalidation during this read may refer to a newer seat or deck.
        if (signal.aborted || trailing) continue;
        const nextKey = snapshotKey(next);
        if (key !== nextKey) {
          const previous = current;
          current = next;
          key = nextKey;
          if (current.status !== previous.status) schedule();
          listeners.change(current, recap(previous, current));
        }
        if (failed) listeners.error(null);
        failed = false;
      } catch (cause) {
        if (signal.aborted || trailing) continue;
        failed = true;
        listeners.error(cause instanceof Error ? cause : new Error('Could not refresh the lobby.'));
      }
    } while (trailing && !signal.aborted);
    pending = undefined;
    if (manual && !signal.aborted) listeners.refreshing(false);
    manual = false;
  }

  function refresh(showProgress = false) {
    if (signal.aborted) return Promise.resolve();
    if (showProgress && !manual) {
      manual = true;
      listeners.refreshing(true);
    }
    if (pending) trailing = true;
    else pending = drain();
    return pending;
  }

  function update() {
    if (!document.hidden) void refresh();
  }

  schedule();
  const unsubscribe = subscribeSession(initial.id, update, (healthy) => {
    if (signal.aborted || healthy === subscribed) return;
    subscribed = healthy;
    schedule();
  });
  window.addEventListener('pageshow', update);
  document.addEventListener('visibilitychange', update);
  return {
    refresh,
    stop() {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('pageshow', update);
      document.removeEventListener('visibilitychange', update);
      unsubscribe?.();
    },
  };
}
