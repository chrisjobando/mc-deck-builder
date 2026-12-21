export const EVENTS = {
  LOBBY_UPDATED: 'lobby-updated',
  PARTICIPANT_JOINED: 'participant-joined',
  PARTICIPANT_LOCKED: 'participant-locked',
  PARTICIPANT_UPDATED: 'participant-updated',
  STATUS_CHANGED: 'status-changed',
} as const;

export type SessionEvent = (typeof EVENTS)[keyof typeof EVENTS];

// Use the opaque room ID delivered to members, never the short invite code.
export const sessionChannel = (id: string) => `mc-session-${id}`;
