import { createClient } from '@supabase/supabase-js';

import type { SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | undefined;

// SQL functions return a single JSON value, not a PostgREST rowset capped at 1,000 rows.
export async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await service().rpc(name, args);
  if (error)
    throw Object.assign(new Error(`Database operation ${name} failed`), { code: error.code });
  return data as T;
}

// Never attach request cookies or a player's access token to this server-only client.
function service() {
  if (client) return client;
  const { url, key } = serviceConfig();
  client = createClient(url, key, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  });
  return client;
}

export function serviceConfig() {
  const url = import.meta.env?.PUBLIC_SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key)
    throw new Error('Set PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY on the server.');
  return { url, key };
}
