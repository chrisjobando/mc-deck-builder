import { testDatabase } from '@/lib/db/testDatabase';

import { PLAYERS, seed } from './fixtures';

import type { RequestEvent } from '@sveltejs/kit';

export {
  AUTH_PATH,
  callbackPath,
  cookieName,
  cookieOptions,
  formToken,
  MIN_PASSWORD_LENGTH,
  PROVIDERS,
  refreshHeaders,
} from '../../src/lib/authConfig';
export { EVENTS } from '@/lib/realtimeEvents';

// Keep the app's normal account lookup, ownership checks and session rules.
export function authClient({ locals }: RequestEvent) {
  const player = PLAYERS.find(({ id }) => id === locals.preview?.player);
  if (!player) throw new Error('Choose a sample player.');
  const user = {
    id: player.authId,
    email: player.email,
    email_confirmed_at: '2025-01-01T00:00:00Z',
    identities: [{ provider: 'email' }],
    user_metadata: { display_name: player.name },
  };
  return { getUser: async () => ({ data: { user }, error: null }) };
}

const database = testDatabase();

export function hasSession({ locals }: RequestEvent) {
  return PLAYERS.some(({ id }) => id === locals.preview?.player);
}

// With no Realtime credentials the existing lobby watcher uses local polling.
export function notifySession() {
  return Promise.resolve();
}

let ready: Promise<void> | undefined;

export async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  await (ready ??= seed(database));
  return database.call<T>(name, args);
}

import.meta.hot?.dispose(() => database.db.close());
