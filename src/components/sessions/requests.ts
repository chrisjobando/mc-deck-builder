import { ApiError } from '@/lib/clientFetch';
import { isRecord } from '@/lib/deckInput';
import { isDeckJson } from '@/lib/deckRules';
import { isMode } from '@/lib/lobby';
import { inviteCode, STATUS_LABEL } from '@/lib/sessionConstants';

import type { SaveDeck } from '@/components/builder/useDeckBuilder';
import type { CampaignDraft } from '@/lib/campaigns';
import type { SessionStatus } from '@/lib/db';
import type { DraftPick } from '@/lib/heroDraft';
import type { LobbySettings } from '@/lib/lobby';
import type { LobbySnapshot } from '@/lib/sessions';

export type PreparedSeat = {
  hero: string;
  heroId: string;
  id: string;
  name: string;
  pending: boolean;
};

type SeatAction =
  | { action: 'add'; name: string }
  | { action: 'remove'; seatId: string }
  | { action: 'request'; heroId: string; seatId: string }
  | {
      action: 'approve' | 'decline';
      deckId: string | null;
      requester: string;
      seatId: string;
      version: string | null;
    }
  | { action: 'reserve'; reserved: string[]; seatId?: string; version?: string };

export async function draftAction(
  code: string,
  change: DraftPick | { status: SessionStatus },
  seatId?: string
) {
  const result = await request(
    `/api/sessions/${code}/${'status' in change ? 'status' : 'participant'}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...change, seatId }),
    }
  );
  if (result.ok !== true) throw new Error('Draft update not confirmed. Refresh before retrying.');
}

export async function joinLobby(code: string): Promise<string | PreparedSeat[]> {
  const result = await request(`/api/sessions/${code}/join`, { method: 'POST' });
  if (
    Array.isArray(result.seats) &&
    result.seats.length &&
    result.seats.every(
      (s): s is PreparedSeat =>
        isRecord(s) &&
        typeof s.id === 'string' &&
        typeof s.name === 'string' &&
        typeof s.hero === 'string' &&
        typeof s.heroId === 'string' &&
        typeof s.pending === 'boolean'
    )
  )
    return result.seats;
  if (result.inviteCode !== code) throw new Error('Joining was not confirmed. Check My sessions.');
  return code;
}

export async function readLobby(code: string, signal: AbortSignal): Promise<LobbySnapshot> {
  const result = await request(`/api/sessions/${code}`, { signal, cache: 'no-store' });
  if (!snapshot(result, code)) throw new Error('Could not refresh the lobby.');
  return result;
}

async function request(path: string, init: RequestInit) {
  const res = await fetch(path, { ...init, redirect: 'manual' });
  if (res.type === 'opaqueredirect' || res.redirected || res.status === 401 || res.status === 302)
    throw new ApiError(401, 'Your session expired. Sign in to continue.');
  const body: unknown = res.headers.get('content-type')?.includes('application/json')
    ? await res.json()
    : null;
  if (!res.ok || !isRecord(body))
    throw new ApiError(
      res.status,
      isRecord(body) && typeof body.error === 'string'
        ? body.error
        : 'The server did not confirm the request. Refresh and try again.'
    );
  return body;
}

export async function saveLobby(
  settings: LobbySettings & { campaignId?: string; newCampaign?: CampaignDraft },
  code?: string
) {
  const result = await request(code ? `/api/sessions/${code}` : '/api/sessions', {
    body: JSON.stringify(settings),
    headers: { 'Content-Type': 'application/json' },
    method: code ? 'PATCH' : 'POST',
  });
  const saved = typeof result.inviteCode === 'string' && inviteCode(result.inviteCode);
  if (!saved || (code && saved !== code))
    throw new Error('Save not confirmed. Check My sessions before retrying.');
  return saved;
}

export async function saveSessionDeck(
  code: string,
  draft: Parameters<SaveDeck>[0],
  deckId?: string,
  version?: string,
  seatId?: string
) {
  const result = await request(`/api/sessions/${code}/save-deck`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...draft, deckId, version, seatId }),
  });
  if (
    typeof result.deckId !== 'string' ||
    !result.deckId ||
    (deckId && result.deckId !== deckId) ||
    typeof result.version !== 'string' ||
    !result.version
  )
    throw new Error('Session save not confirmed. Your edits are still here.');
  return { deckId: result.deckId, version: result.version };
}

export async function seatAction(code: string, action: SeatAction) {
  const result = await request(`/api/sessions/${code}/seats`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(action),
  });
  if (result.ok !== true) throw new Error('Seat update not confirmed. Refresh before retrying.');
}

function snapshot(data: Record<string, unknown>, code: string): data is LobbySnapshot {
  return (
    data.inviteCode === code &&
    typeof data.name === 'string' &&
    typeof data.hostId === 'string' &&
    typeof data.status === 'string' &&
    Object.hasOwn(STATUS_LABEL, data.status) &&
    isMode(data.collectionMode) &&
    Array.isArray(data.modularSetCodes) &&
    isRecord(data.productCounts) &&
    Array.isArray(data.signatures) &&
    Array.isArray(data.conflicts) &&
    data.conflicts.every((message) => typeof message === 'string') &&
    Array.isArray(data.progress) &&
    data.progress.every(
      (p) =>
        isRecord(p) &&
        typeof p.userId === 'string' &&
        typeof p.legal === 'boolean' &&
        typeof p.totalCards === 'number' &&
        isDeckJson(p.cards) &&
        Array.isArray(p.uniqueNames) &&
        p.uniqueNames.every((name) => typeof name === 'string')
    ) &&
    Array.isArray(data.participants) &&
    data.participants.every(
      (p) =>
        isRecord(p) &&
        typeof p.userId === 'string' &&
        Array.isArray(p.reserved) &&
        Array.isArray(p.aspects) &&
        typeof p.isLocked === 'boolean'
    )
  );
}
