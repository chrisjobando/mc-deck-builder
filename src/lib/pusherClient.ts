import PusherJs from 'pusher-js';

import { EVENTS, sessionChannel } from '@/lib/pusherEvents';

import type { PusherEvent } from '@/lib/pusherEvents';

export { EVENTS, sessionChannel };
export type { PusherEvent };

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

export function subscribeSession(
  code: string,
  invalidate: () => void,
  health: (subscribed: boolean) => void
) {
  const pusher = getPusherClient();
  if (!pusher) return;
  const name = sessionChannel(code);
  const channel = pusher.subscribe(name);
  const disconnected = () => health(false);
  const subscribed = () => {
    health(true);
    invalidate();
  };
  // A connected socket can still be waiting on (or denied) the room subscription.
  pusher.connection.bind('state_change', disconnected);
  channel.bind('pusher:subscription_error', disconnected);
  channel.bind('pusher:subscription_succeeded', subscribed);
  for (const event of Object.values(EVENTS)) channel.bind(event, invalidate);
  if (channel.subscribed) subscribed();
  return () => {
    pusher.connection.unbind('state_change', disconnected);
    channel.unbind('pusher:subscription_error', disconnected);
    channel.unbind('pusher:subscription_succeeded', subscribed);
    for (const event of Object.values(EVENTS)) channel.unbind(event, invalidate);
    pusher.unsubscribe(name);
  };
}
