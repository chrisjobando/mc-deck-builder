import { saveLobby } from '@/components/sessions/requests';
import { ApiError, needsSignIn } from '@/lib/clientFetch';
import { isRecord } from '@/lib/deckInput';
import { isGameCards } from '@/lib/games';

import type { CampaignDraft } from '@/lib/campaigns';
import type {
  CampaignEntry,
  CampaignUpdate,
  GameFilters,
  GameHistory,
  GameInput,
  GameOptions,
} from '@/lib/games';

export const gameActions = {
  async cards(id: string, heroId: string) {
    const data = await request(
      `/api/games/${encodeURIComponent(id)}?hero=${encodeURIComponent(heroId)}`,
      { cache: 'no-store' }
    );
    if (!isRecord(data) || !isGameCards(data.cards))
      throw new Error('Could not load the saved list.');
    return data.cards;
  },
  createCampaignSession(newCampaign: CampaignDraft) {
    return saveLobby({ newCampaign, useCampaignDefaults: true });
  },
  async deleteCampaign({ id, version }: CampaignEntry) {
    const result = await request(`/api/campaigns/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      body: JSON.stringify({ version }),
      headers: { 'Content-Type': 'application/json' },
    });
    if (result !== null) throw new Error('Deletion was not confirmed. Refresh your campaigns.');
  },
  async history(campaign: string | undefined, filters: GameFilters, cursor?: string) {
    const params = new URLSearchParams(filters);
    if (campaign) params.set('campaign', campaign);
    if (cursor) params.set('cursor', cursor);
    const data = await request(`/api/games/history?${params}`, { cache: 'no-store' });
    if (
      !isRecord(data) ||
      !Array.isArray(data.items) ||
      !isRecord(data.totals) ||
      !isRecord(data.groups)
    )
      throw new Error('Could not load your game history. Try again.');
    return data as GameHistory;
  },
  async importCampaignArchives(archiveIds: string[]) {
    const requested = new Set(archiveIds);
    const data = await request('/api/campaigns', {
      method: 'PATCH',
      body: JSON.stringify({ archiveIds }),
      headers: { 'Content-Type': 'application/json' },
    });
    if (
      !isRecord(data) ||
      !Array.isArray(data.campaigns) ||
      !data.campaigns.every(isCampaignEntry) ||
      typeof data.imported !== 'number' ||
      !Number.isInteger(data.imported) ||
      data.imported < 0 ||
      data.campaigns.some((c) => requested.has(c.id) && c.archived === null) ||
      data.imported > data.campaigns.filter((c) => requested.has(c.id) && c.archived).length
    )
      throw new Error('Import was not confirmed. Refresh your campaigns.');
    return { campaigns: data.campaigns, imported: data.imported };
  },
  async log(input: GameInput) {
    const result = await request('/api/games', {
      method: 'POST',
      body: JSON.stringify(input),
      headers: { 'Content-Type': 'application/json' },
    });
    if (!isRecord(result) || typeof result.id !== 'string' || !result.id)
      throw new Error('Game not confirmed. Check your history before trying again.');
  },
  async options(signal: AbortSignal) {
    const data = await request('/api/games/options', { cache: 'no-store', signal });
    if (
      !isRecord(data) ||
      !['campaigns', 'decks', 'heroes', 'sessions', 'sets'].every((key) => Array.isArray(data[key]))
    )
      throw new Error('Could not load the game options. Try again.');
    return data as GameOptions;
  },
  async remove(id: string) {
    const result = await request(`/api/games/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (result !== null) throw new Error('Removal was not confirmed. Refresh your games.');
  },
  async updateCampaign(
    { id, version }: CampaignEntry,
    change: { archived: boolean } | { name: string }
  ) {
    const data = await request(`/api/campaigns/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ ...change, version }),
      headers: { 'Content-Type': 'application/json' },
    });
    if (
      !isCampaignUpdate(data) ||
      data.id !== id ||
      data.version === version ||
      ('name' in change ? data.name !== change.name.trim() : data.archived !== change.archived)
    )
      throw new Error('Change was not confirmed. Refresh your campaigns.');
    return data;
  },
};

function isCampaignEntry(value: unknown): value is CampaignEntry {
  return (
    isRecord(value) &&
    typeof value.packCode === 'string' &&
    Array.isArray(value.scenarios) &&
    value.scenarios.every((code) => typeof code === 'string') &&
    (value.next === null || typeof value.next === 'string') &&
    typeof value.wins === 'number' &&
    typeof value.losses === 'number' &&
    isCampaignUpdate(value)
  );
}

function isCampaignUpdate(value: unknown): value is CampaignUpdate {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    !!value.id &&
    typeof value.name === 'string' &&
    (value.archived === null || typeof value.archived === 'boolean') &&
    typeof value.version === 'string' &&
    !!value.version
  );
}

async function request(path: string, init: RequestInit) {
  const response = await fetch(path, { ...init, redirect: 'manual' });
  if (needsSignIn(response)) throw new ApiError(401, 'Your session expired. Sign in again.');
  if (response.status === 204) return null;
  const data: unknown = response.headers.get('content-type')?.includes('application/json')
    ? await response.json()
    : undefined;
  if (!response.ok)
    throw new ApiError(
      response.status,
      isRecord(data) && typeof data.error === 'string'
        ? data.error
        : 'Could not update your games. Refresh and try again.'
    );
  // Only an actual 204 confirms a deletion, not a JSON null payload.
  return data ?? undefined;
}
