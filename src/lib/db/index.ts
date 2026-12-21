import { createClient } from '@supabase/supabase-js';

import type { SupabaseClient } from '@supabase/supabase-js';

export type Aspect = 'Basic' | 'Aggression' | 'Justice' | 'Leadership' | 'Pool' | 'Protection';
export type CollectionMode = 'single' | 'combined' | 'duplicates';

export type Deck = {
  aspects: Aspect[];
  cards: unknown;
  description: string | null;
  heroCardId: string;
  id: string;
  isPublic: boolean;
  name: string;
  sideboard: unknown;
  strategy: unknown;
  updatedAt: string;
  userId: string;
};

export type DeckCard = {
  aspect: string | null;
  attack: number | null;
  attackConsequential: number | null;
  baseThreat: number | null;
  baseThreatFixed: boolean;
  baseThreatStar: boolean;
  cost: number | null;
  deckLimit: number;
  health: number | null;
  heroId: string | null;
  id: string;
  imageUrl: string | null;
  isPermanent: boolean;
  isUnique: boolean;
  name: string;
  packCode: string | null;
  packName: string | null;
  quantity: number;
  resourceEnergy: number | null;
  resourceMental: number | null;
  resourcePhysical: number | null;
  resourceWild: number | null;
  setPosition: number | null;
  setType: string | null;
  text: string | null;
  thwart: number | null;
  thwartConsequential: number | null;
  traits: string | null;
  type: string;
};

export type HeroCard = {
  health: number;
  id: string;
  isMultiAspect: boolean;
  name: string;
  packCode: string | null;
  packName: string | null;
};

export type HeroIdentity = {
  attack: number | null;
  defense: number | null;
  handSize: number | null;
  id: string;
  identityType: string;
  imageUrl: string | null;
  name: string;
  recover: number | null;
  text: string | null;
  thwart: number | null;
  traits: string | null;
};

export type Session = {
  campaignId: string | null;
  collectionMode: CollectionMode;
  collectionOwnerId: string | null;
  hostId: string;
  id: string;
  inviteCode: string;
  modularSetCodes: string[];
  name: string;
  status: SessionStatus;
  updatedAt: Date;
  villainSetCode: string | null;
};

export type SessionParticipant = {
  aspects: Aspect[];
  deckId: string | null;
  heroCardId: string | null;
  id: string;
  isLocked: boolean;
  joinedAt: Date;
  managedName: string | null;
  requestedById: string | null;
  reserved: string[];
  sessionId: string;
  userId: string;
};

export type SessionStatus = 'draft' | 'drafting' | 'building' | 'completed';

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
  const key = process.env.SUPABASE_SECRET_KEY || import.meta.env?.SUPABASE_SECRET_KEY;
  if (!url || !key)
    throw new Error('Set PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY on the server.');
  return { url, key };
}
