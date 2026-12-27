import type { CollectionMode } from '@/lib/db';

export const COLLECTION_MODES = {
  combined: { label: 'Combined', detail: 'Use one copy of each product the group owns.' },
  duplicates: {
    label: 'Count duplicates',
    detail: 'Count each player’s copy of the same product.',
  },
  single: { label: 'One collection', detail: 'Use one player’s collection for everyone.' },
} satisfies Record<CollectionMode, { detail: string; label: string }>;

export const MAX_PLAYERS = 4;

// Machine-readable `code` on a 409 that says the room moved but this deck did not.
export const ROOM_CHANGED = 'room-changed';

export const STATUS_LABEL: Record<string, string> = {
  draft: 'Lobby',
  drafting: 'Drafting',
  building: 'Building',
  completed: 'Completed',
};

export function inviteCode(value: string) {
  const code = value.trim().toUpperCase();
  return /^[A-F0-9]{6}$/.test(code) ? code : null;
}

export function seatKey(player: { id: string; managedName?: string | null; userId: string }) {
  return player.managedName ? `seat:${player.id}` : player.userId;
}

export function sessionBuildUrl(code: string, seatId?: string) {
  return `/build?session=${code}${seatId ? `&seat=${encodeURIComponent(seatId)}` : ''}`;
}
