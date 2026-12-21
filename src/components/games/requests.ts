import { ApiError, needsSignIn } from '@/lib/clientFetch';
import { isRecord } from '@/lib/deckInput';
import { isGameCards } from '@/lib/games';

import type { CampaignDraft } from '@/lib/campaigns';
import type { GameFilters, GameHistory, GameInput, GameOptions } from '@/lib/games';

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
  async createCampaign(input: CampaignDraft) {
    const result = await request('/api/campaigns', {
      method: 'POST',
      body: JSON.stringify(input),
      headers: { 'Content-Type': 'application/json' },
    });
    if (!isRecord(result) || typeof result.id !== 'string' || !result.id)
      throw new Error('Campaign not confirmed. Check your campaigns before trying again.');
    return result.id;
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
};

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
  return data;
}
