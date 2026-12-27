import { isRecord } from '@/lib/deckInput';

import type { GameInput } from '@/lib/games';

export type GameResult = SavedResult | RemovedResult;
export type RemovedResult = { campaignId?: string; kind: 'removed' };
export type SavedResult = Pick<GameInput, 'campaignId' | 'villainSetCode' | 'won'>;

// Read only to offer the owner an import of this browser's pre-sync choices.
export function archivedCampaigns(viewer: string) {
  const ids: unknown = JSON.parse(localStorage.getItem(`mc:campaign-archive:${viewer}`) ?? '[]');
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string'))
    throw new Error('Invalid campaign archive in this browser.');
  return new Set<string>(ids);
}

export function consumeResult(viewer: string): GameResult | undefined {
  try {
    const key = `mc:game-saved:${viewer}`;
    const value = sessionStorage.getItem(key);
    if (!value) return;
    sessionStorage.removeItem(key);
    const result: unknown = JSON.parse(value);
    if (
      !isRecord(result) ||
      (result.campaignId !== undefined && typeof result.campaignId !== 'string')
    ) {
      return;
    }
    if (result.kind === 'removed') {
      if ('won' in result || 'villainSetCode' in result) return;
      return { campaignId: result.campaignId, kind: 'removed' };
    }
    if (
      result.kind === undefined &&
      typeof result.won === 'boolean' &&
      typeof result.villainSetCode === 'string'
    ) {
      return {
        campaignId: result.campaignId,
        villainSetCode: result.villainSetCode,
        won: result.won,
      };
    }
  } catch {
    // Storage is optional; don't replay results from history.
  }
}

export function dismissCampaignArchives(viewer: string) {
  localStorage.removeItem(`mc:campaign-archive:${viewer}`);
}

export function rememberResult(viewer: string, result: GameResult) {
  try {
    const stored =
      'kind' in result
        ? { campaignId: result.campaignId, kind: result.kind }
        : { campaignId: result.campaignId, villainSetCode: result.villainSetCode, won: result.won };
    sessionStorage.setItem(`mc:game-saved:${viewer}`, JSON.stringify(stored));
  } catch {
    // A blocked browser preference must never turn a confirmed write into a retry.
  }
}
