import { useCallback, useEffect, useRef, useState } from 'react';

import { readLobby } from '@/components/sessions/requests';
import { EVENTS, getPusherClient, sessionChannel } from '@/lib/pusherClient';

import type { LobbySnapshot } from '@/lib/sessions';

export function useLobby(initial: LobbySnapshot, onRead = readLobby) {
  const [session, setSession] = useState(initial);
  const [error, setError] = useState<Error | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const current = useRef<AbortController | null>(null);
  const code = initial.inviteCode;
  const refresh = useCallback(
    async (manual = false) => {
      current.current?.abort();
      const controller = new AbortController();
      current.current = controller;
      if (manual) setRefreshing(true);
      try {
        const next = await onRead(code, controller.signal);
        if (!controller.signal.aborted) {
          setSession(next);
          setError(null);
        }
      } catch (cause) {
        if (controller.signal.aborted) return;
        if (!(cause instanceof Error)) throw cause;
        setError(cause);
      } finally {
        if (!controller.signal.aborted) {
          current.current = null;
          setRefreshing(false);
        }
      }
    },
    [code, onRead]
  );
  useEffect(() => {
    const client = getPusherClient();
    const channel = client?.subscribe(sessionChannel(code));
    const update = () => {
      if (!document.hidden) void refresh();
    };
    for (const event of Object.values(EVENTS)) channel?.bind(event, update);
    channel?.bind('pusher:subscription_succeeded', update);
    const active = session.status === 'drafting' || session.status === 'building';
    const timer = window.setInterval(
      () => {
        if (!current.current) update();
      },
      client ? 30000 : active ? 4000 : 10000
    );
    window.addEventListener('pageshow', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      current.current?.abort();
      current.current = null;
      window.clearInterval(timer);
      window.removeEventListener('pageshow', update);
      document.removeEventListener('visibilitychange', update);
      channel?.unbind_all();
      client?.unsubscribe(sessionChannel(code));
    };
  }, [code, refresh, session.status]);
  return { error, refresh, refreshing, session };
}
