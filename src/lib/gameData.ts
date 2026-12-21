import { loadEncounterSets, loadHeroList } from '@/lib/builder-data';
import { loadCampaigns } from '@/lib/campaignData';
import { rpc } from '@/lib/db';
import { BREAKDOWNS } from '@/lib/games';
import { EXPERT_SETS, STANDARD_SETS } from '@/lib/scenario';

import type { CampaignSummary, GameHistory, GameItem, GameOptions } from '@/lib/games';

type HistoryPage = Pick<GameHistory, 'nextCursor' | 'previousCursor' | 'start' | 'totals'> & {
  campaign: GameHistory['campaign'];
  groups: Partial<GameHistory['groups']>;
  items: Omit<GameItem, 'moduleNames'>[];
  names: Record<string, string>;
};
const MONTH = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function campaignIndex(userId: string) {
  return rpc<{ campaigns: CampaignSummary[]; sets: GameOptions['sets'] }>('mc_campaign_index', {
    p_owner: userId,
  });
}

export function gameSessionVersion(session: {
  participants: { deck: { updatedAt: Date } | null }[];
  updatedAt: Date;
}) {
  return [session.updatedAt, ...session.participants.map((p) => p.deck?.updatedAt)]
    .map((date) => date?.toISOString())
    .join('|');
}

export async function loadGameHistory(
  userId: string,
  params: URLSearchParams
): Promise<GameHistory | null> {
  const filters = Object.fromEntries(
    BREAKDOWNS.filter((key) => params.get(key)).map((key) => [key, params.get(key)!])
  );
  const page = await rpc<HistoryPage | null>('mc_game_history', {
    p_owner: userId,
    p_campaign: params.get('campaign') || null,
    p_session: params.get('session') || null,
    p_cursor: params.get('cursor') || null,
    p_filters: filters,
  });
  if (!page) return null;
  const { names, items, groups, ...history } = page;
  const labels = new Map([...Object.entries(names), ...STANDARD_SETS, ...EXPERT_SETS]);
  const label = (code: string) => labels.get(code) ?? code;
  return {
    ...history,
    filters,
    groups: {
      Hero: groups.Hero ?? [],
      Deck: groups.Deck ?? [],
      Difficulty: groups.Difficulty ?? [],
      Villain: groups.Villain ?? [],
      Month: (groups.Month ?? []).map((row) => ({
        ...row,
        label: MONTH.format(new Date(`${row.id}-01T00:00:00Z`)),
      })),
    },
    items: items.map((game) => ({ ...game, moduleNames: game.modularSetCodes.map(label) })),
  };
}

export async function loadGameOptions(userId: string): Promise<GameOptions> {
  const [{ decks, sessions }, heroes, sets, campaigns] = await Promise.all([
    rpc<Pick<GameOptions, 'decks' | 'sessions'>>('mc_game_options', { p_owner: userId }),
    loadHeroList(),
    loadEncounterSets(),
    loadCampaigns(userId),
  ]);
  return {
    campaigns,
    decks,
    heroes: heroes.map(({ id, name, packName, isMultiAspect }) => ({
      id,
      name,
      packName,
      isMultiAspect,
    })),
    sessions,
    sets,
  };
}

export async function loadGames(userId: string, params = new URLSearchParams()) {
  if (params.has('campaigns') && !params.get('campaign')) return campaignIndex(userId);
  const history = await loadGameHistory(userId, params);
  return history ? { history } : campaignIndex(userId);
}
