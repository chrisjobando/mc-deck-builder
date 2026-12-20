import Pusher from 'pusher';

import { sessionChannel } from '@/lib/pusherEvents';

import type { PusherEvent } from '@/lib/pusherEvents';

const appId = import.meta.env.PUSHER_APP_ID;
const key = import.meta.env.PUBLIC_PUSHER_KEY;
const secret = import.meta.env.PUSHER_SECRET;
const cluster = import.meta.env.PUBLIC_PUSHER_CLUSTER;

const configured = appId && key && secret && cluster;

const _pusher = configured ? new Pusher({ appId, key, secret, cluster, useTLS: true }) : null;

export async function notifySession(code: string, event: PusherEvent) {
  // Public channels carry invalidations only. Members read the roster through the authenticated route.
  try {
    await pusher.trigger(sessionChannel(code), event, {});
  } catch (error) {
    console.error(
      'Lobby notification failed; clients will refresh by polling.',
      error instanceof Error ? error.name : 'Unknown error'
    );
  }
}

export const pusher = {
  trigger: async (channel: string, event: string, data: unknown) => {
    if (!_pusher) return;
    await _pusher.trigger(channel, event, data);
  },
};

// Channel + event constants live in `pusherEvents.ts` so the browser client
// (`pusherClient.ts`) can share them without pulling in the server SDK.
export { EVENTS, sessionChannel } from '@/lib/pusherEvents';
