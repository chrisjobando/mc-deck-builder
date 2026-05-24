import PusherJs from 'pusher-js';

import { EVENTS, sessionChannel } from '@/lib/pusherEvents';

import type { PusherEvent } from '@/lib/pusherEvents';

export { EVENTS, sessionChannel };
export type { PusherEvent };

/**
 * Browser-side Pusher singleton.
 *
 * Reads `PUBLIC_PUSHER_KEY` and `PUBLIC_PUSHER_CLUSTER` from `import.meta.env`
 * (Astro exposes any `PUBLIC_*` var to the client). Returns `null` during SSR
 * or when env vars are missing — callers should null-check.
 *
 * Usage:
 * ```ts
 * const client = getPusherClient();
 * if (!client) return;
 * const channel = client.subscribe(sessionChannel(code));
 * channel.bind(EVENTS.PARTICIPANT_JOINED, handler);
 * ```
 */

let client: PusherJs | null = null;
const cluster = import.meta.env.PUBLIC_PUSHER_CLUSTER as string | undefined;
const key = import.meta.env.PUBLIC_PUSHER_KEY as string | undefined;

export function getPusherClient(): PusherJs | null {
  if (typeof window === 'undefined') return null;
  if (!key || !cluster) return null;
  if (!client) {
    client = new PusherJs(key, { cluster });
  }
  return client;
}
