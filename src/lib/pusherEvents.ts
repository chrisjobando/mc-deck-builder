/**
 * Shared Pusher channel and event constants.
 *
 * Imported by both `src/lib/pusher.ts` (server SDK) and `src/lib/pusherClient.ts`
 * (browser SDK) so neither has to re-declare strings. This file imports nothing
 * — keep it that way so it stays safe for browser bundles.
 */

export const EVENTS = {
  LOBBY_UPDATED: 'lobby-updated',
  PARTICIPANT_JOINED: 'participant-joined',
  PARTICIPANT_LOCKED: 'participant-locked',
  PARTICIPANT_UPDATED: 'participant-updated',
  STATUS_CHANGED: 'status-changed',
} as const;

export type PusherEvent = (typeof EVENTS)[keyof typeof EVENTS];

export const sessionChannel = (code: string) => `session-${code}`;
