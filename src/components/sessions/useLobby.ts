import { useCallback, useEffect, useRef, useState } from 'react';

import { watchLobby } from '@/components/sessions/lobbyRefresh';
import { readLobby } from '@/components/sessions/requests';

import type { LobbyView } from '@/components/sessions/requests';
import type { LobbySnapshot } from '@/lib/sessions';

export function useLobby(initial: LobbySnapshot, onRead = readLobby, view: LobbyView = 'lobby') {
  const [session, setSession] = useState(initial);
  const [recap, setRecap] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const current = useRef<ReturnType<typeof watchLobby> | null>(null);
  const refresh = useCallback(
    (manual = false) => current.current?.refresh(manual) ?? Promise.resolve(),
    []
  );
  useEffect(() => {
    const watcher = watchLobby(initial, view, onRead, {
      change: (next, summary) => {
        setSession(next);
        setRecap(summary);
      },
      error: (cause) => {
        if (cause) setRecap(null);
        setError(cause);
      },
      refreshing: setRefreshing,
    });
    current.current = watcher;
    return () => {
      current.current = null;
      watcher.stop();
    };
  }, [initial, onRead, view]);
  return { error, recap, refresh, refreshing, session };
}
