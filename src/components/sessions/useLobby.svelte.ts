import { watchLobby } from '@/components/sessions/lobbyRefresh';
import { readLobby } from '@/components/sessions/requests';

import type { LobbyView } from '@/components/sessions/requests';
import type { LobbySnapshot } from '@/lib/sessions';

export function useLobby(initial: LobbySnapshot, onRead = readLobby, view: LobbyView = 'lobby') {
  let session = $state.raw(initial);
  let recap = $state<string | null>(null);
  let error = $state<Error | null>(null);
  let refreshing = $state(false);
  let current: ReturnType<typeof watchLobby> | null = null;
  $effect(() => {
    const watcher = watchLobby(initial, view, onRead, {
      change(next, summary) {
        session = next;
        recap = summary;
      },
      error(cause) {
        if (cause) recap = null;
        error = cause;
      },
      refreshing(value) {
        refreshing = value;
      },
    });
    current = watcher;
    return () => {
      current = null;
      watcher.stop();
    };
  });
  return {
    get error() {
      return error;
    },
    get recap() {
      return recap;
    },
    refresh(manual = false) {
      return current?.refresh(manual) ?? Promise.resolve();
    },
    get refreshing() {
      return refreshing;
    },
    get session() {
      return session;
    },
  };
}
