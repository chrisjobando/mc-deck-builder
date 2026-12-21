import { serviceConfig } from '@/lib/db';
import { sessionChannel } from '@/lib/realtimeEvents';

import type { SessionEvent } from '@/lib/realtimeEvents';

export { EVENTS } from '@/lib/realtimeEvents';

// Notify only after the write commits. Never put player or deck data on the wire.
export async function notifySession(id: string, event: SessionEvent) {
  try {
    // Use Broadcast's REST endpoint: the SDK's channel URL also puts the API key in the query.
    const { url, key } = serviceConfig();
    const topic = encodeURIComponent(sessionChannel(id));
    const target = new URL(`/realtime/v1/api/broadcast/${topic}/events/${event}?private=true`, url);
    const response = await fetch(target, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(2500),
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (!response.ok) throw new Error(`Broadcast failed: ${response.status}`);
  } catch (error) {
    console.error(
      'Lobby notification failed; clients will refresh by polling.',
      error instanceof Error ? error.name : 'Unknown error'
    );
  }
}
