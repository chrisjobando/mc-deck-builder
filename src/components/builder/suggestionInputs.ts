import { ApiError, needsSignIn } from '@/lib/clientFetch';
import { isRecord } from '@/lib/deckInput';

import type { RecommendationData } from '@/lib/recommendationContext';

export async function readInputs(
  viewerId: string,
  signal: AbortSignal,
  view: 'all' | 'preferences' | 'team'
) {
  const url = '/api/builder/recommendations' + (view === 'all' ? '' : `?view=${view}`);
  const response = await fetch(url, {
    cache: 'no-store',
    headers: { 'X-Builder-Viewer': viewerId },
    redirect: 'manual',
    signal,
  });
  if (needsSignIn(response) || response.status === 409)
    throw new ApiError(
      response.status,
      'Sign back in to the original account in another tab, then retry.'
    );
  if (!response.ok) throw new Error('Suggestions unavailable.');
  const data: unknown = await response.json();
  if (
    !isRecord(data) ||
    !isRecord(data.sets) ||
    !isRecord(data.preferences) ||
    !Object.values(data.preferences).every(Number.isFinite) ||
    !Array.isArray(data.villains) ||
    !data.villains.every(
      (villain) =>
        isRecord(villain) && typeof villain.code === 'string' && typeof villain.name === 'string'
    ) ||
    !Object.values(data.sets).every(
      (set) =>
        isRecord(set) &&
        typeof set.name === 'string' &&
        typeof set.stalwart === 'boolean' &&
        [set.damage, set.defense, set.minions, set.thwart].every(Number.isFinite)
    )
  )
    throw new Error('Invalid suggestions response.');
  return data as RecommendationData;
}
