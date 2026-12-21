import { ApiError } from '@/lib/clientFetch';
import { isRecord } from '@/lib/deckInput';
import { isGameCards } from '@/lib/games';

import type { CampaignDraft } from '@/lib/campaigns';
import type { GameInput } from '@/lib/games';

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
  async log(input: GameInput) {
    const result = await request('/api/games', {
      method: 'POST',
      body: JSON.stringify(input),
      headers: { 'Content-Type': 'application/json' },
    });
    if (!isRecord(result) || typeof result.id !== 'string' || !result.id)
      throw new Error('Game not confirmed. Check your history before trying again.');
  },
  async remove(id: string) {
    const result = await request(`/api/games/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (result !== null) throw new Error('Removal was not confirmed. Refresh your games.');
  },
};

async function request(path: string, init: RequestInit) {
  const response = await fetch(path, { ...init, redirect: 'manual' });
  if (response.type === 'opaqueredirect' || response.status === 401 || response.status === 302)
    throw new ApiError(401, 'Your session expired. Sign in again.');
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
