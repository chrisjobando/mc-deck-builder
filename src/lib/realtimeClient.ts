import { RealtimeClient } from '@supabase/supabase-js';

import { EVENTS, sessionChannel } from '@/lib/realtimeEvents';

export function subscribeSession(
  id: string,
  invalidate: () => void,
  health: (subscribed: boolean) => void
) {
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key = import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return;

  let stopped = false;
  const endpoint = new URL('/realtime/v1', url);
  endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:';
  const client = new RealtimeClient(endpoint.href, { params: { apikey: key } });
  const channel = client.channel(sessionChannel(id), { config: { private: true } });
  for (const event of Object.values(EVENTS)) {
    channel.on('broadcast', { event }, () => {
      if (!stopped) invalidate();
    });
  }
  channel.subscribe((status) => {
    if (stopped) return;
    health(status === 'SUBSCRIBED');
    if (status === 'SUBSCRIBED') invalidate();
  });
  return () => {
    stopped = true;
    void client.removeChannel(channel).finally(() => client.disconnect());
  };
}
