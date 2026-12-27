import { ApiError, needsSignIn } from '@/lib/clientFetch';
import { isRecord } from '@/lib/deckInput';
import { isDeckJson } from '@/lib/deckRules';
import { isMode } from '@/lib/lobby';
import { kitHeroes } from '@/lib/sessionBuild';
import { inviteCode, sessionBuildUrl, STATUS_LABEL } from '@/lib/sessionConstants';

import type { SaveDeck } from '@/components/builder/useDeckBuilder';
import type { CampaignDraft } from '@/lib/campaigns';
import type { SessionStatus } from '@/lib/db';
import type { GamePick } from '@/lib/games';
import type { DraftPick } from '@/lib/heroDraft';
import type { LobbySettings, SessionOptions } from '@/lib/lobby';
import type { LobbySnapshot } from '@/lib/sessions';

export type LobbyView = 'builder' | 'lobby';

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

type SessionStart = {
  invite: boolean;
  pick?: GamePick & { deckId?: string; deckVersion?: string };
  seats: string[];
};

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
  if ('status' in change && change.status === 'building' && result.soloBuild === true)
    return sessionBuildUrl(code);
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

export async function loadSessionOptions(campaignId: string | undefined, signal: AbortSignal) {
  const query = campaignId ? `?campaign=${encodeURIComponent(campaignId)}` : '';
  const result = await request(`/api/sessions/options${query}`, { signal, cache: 'no-store' });
  if (!sessionOptions(result)) throw new Error('Could not load your heroes and decks. Try again.');
  return result;
}

// The room already exists. A failed step must resume that room, not create another one.
export async function prepareSession(code: string, { invite, pick, seats }: SessionStart) {
  const group = invite || seats.length > 0;
  if (!group && !pick) throw new Error('Choose a hero and aspects before building.');
  for (const name of seats) await seatAction(code, { action: 'add', name });
  if (pick) {
    await draftAction(code, { status: 'drafting' });
    await draftAction(code, { ...pick, isLocked: true });
  }
  const lobby = `/sessions/${code}`;
  if (group) return lobby;
  return (await draftAction(code, { status: 'building' })) ?? lobby;
}

export async function readLobby(
  code: string,
  signal: AbortSignal,
  view: LobbyView = 'lobby',
  previous?: LobbySnapshot
): Promise<LobbySnapshot> {
  const params = new URLSearchParams({ view });
  if (
    view === 'builder' &&
    previous?.inviteCode === code &&
    previous.kitVersion &&
    previous.signatures.length
  ) {
    params.set('kitVersion', previous.kitVersion);
    params.set('heroes', kitHeroes(previous.participants));
  }
  const result = await request(`/api/sessions/${code}?${params}`, { signal, cache: 'no-store' });
  const reuse = view === 'builder' && result.signatures === undefined;
  if (view === 'lobby') {
    result.signatures = [];
    result.kitVersion = null;
    if (Array.isArray(result.progress)) {
      result.progress = result.progress.map((p) =>
        isRecord(p) ? { ...p, cards: [], uniqueNames: [] } : p
      );
    }
  } else if (reuse) {
    result.signatures = previous?.signatures;
  }
  if (
    !snapshot(result, code) ||
    (previous && result.id !== previous.id) ||
    (reuse &&
      (!result.kitVersion ||
        result.kitVersion !== params.get('kitVersion') ||
        kitHeroes(result.participants) !== params.get('heroes')))
  )
    throw new Error('Could not refresh the lobby.');
  return result;
}

async function request(path: string, init: RequestInit) {
  const res = await fetch(path, { ...init, redirect: 'manual' });
  if (needsSignIn(res)) throw new ApiError(401, 'Your session expired. Sign in to continue.');
  const body: unknown = res.headers.get('content-type')?.includes('application/json')
    ? await res.json()
    : null;
  if (!res.ok || !isRecord(body))
    throw new ApiError(
      res.status,
      isRecord(body) && typeof body.error === 'string'
        ? body.error
        : 'The server did not confirm the request. Refresh and try again.',
      isRecord(body) && typeof body.code === 'string' ? body.code : undefined
    );
  return body;
}

export async function saveLobby(
  settings:
    | (LobbySettings & { campaignId?: string; newCampaign?: CampaignDraft })
    | { newCampaign: CampaignDraft; useCampaignDefaults: true },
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

function sessionOptions(data: Record<string, unknown>): data is SessionOptions {
  return (
    Array.isArray(data.decks) &&
    Array.isArray(data.heroes) &&
    Array.isArray(data.ownedPacks) &&
    (data.previous === null ||
      (isRecord(data.previous) &&
        data.previous.mine === true &&
        typeof data.previous.heroCardId === 'string' &&
        Array.isArray(data.previous.aspects)))
  );
}

function snapshot(data: Record<string, unknown>, code: string): data is LobbySnapshot {
  return (
    data.inviteCode === code &&
    typeof data.hasResult === 'boolean' &&
    (data.kitVersion === null || typeof data.kitVersion === 'string') &&
    typeof data.name === 'string' &&
    typeof data.hostId === 'string' &&
    typeof data.status === 'string' &&
    Object.hasOwn(STATUS_LABEL, data.status) &&
    (data.soloTracking === undefined || typeof data.soloTracking === 'boolean') &&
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
        (p.heroCardId === null || typeof p.heroCardId === 'string') &&
        Array.isArray(p.reserved) &&
        Array.isArray(p.aspects) &&
        typeof p.isLocked === 'boolean'
    )
  );
}
