import { loadEncounterSets, loadHeroList } from '@/lib/builder-data';
import { loadCampaigns } from '@/lib/campaignData';
import { rpc } from '@/lib/db';
import { BREAKDOWNS } from '@/lib/games';
import { ALWAYS_OWNED_CODES } from '@/lib/packs';
import { EXPERT_SETS, STANDARD_SETS } from '@/lib/scenario';
import { getSessionByCode, sessionHasResult } from '@/lib/sessions';

import type {
  CampaignEntry,
  CampaignSummary,
  GameHistory,
  GameItem,
  GameOptions,
  GamesHub,
} from '@/lib/games';
import type { SessionOptions, SessionSummary } from '@/lib/lobby';

type HistoryPage = Pick<GameHistory, 'nextCursor' | 'previousCursor' | 'start' | 'totals'> & {
  campaign: GameHistory['campaign'];
  groups: Partial<GameHistory['groups']>;
  items: Omit<GameItem, 'moduleNames'>[];
  names: Record<string, string>;
};
const MONTH = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

async function activeCampaignSession(
  userId: string,
  campaign: CampaignSummary | null,
  rooms: SessionSummary[]
): Promise<Pick<SessionSummary, 'inviteCode' | 'status'> | null> {
  if (!campaign?.next) return null;
  // The member list is newest first and omits private campaign IDs. Verify the link as host.
  const candidates = rooms.filter(
    (room) => room.hostId === userId && room.villainSetCode === campaign.next
  );
  for (const room of candidates) {
    if (room.status === 'completed') continue;
    const session = await getSessionByCode(room.inviteCode);
    if (
      session?.hostId === userId &&
      session.campaignId === campaign.id &&
      session.villainSetCode === campaign.next &&
      session.status !== 'completed'
    ) {
      // Reopening a deck does not make its already recorded session a new attempt.
      if (await sessionHasResult(session.id, userId)) continue;
      return { inviteCode: session.inviteCode, status: session.status };
    }
  }
  if (!candidates.some((room) => room.status === 'completed')) return null;
  // A completed table is still the current attempt until its host records a result.
  const { sessions } = await gameSources(userId);
  const pending = sessions.find(
    (room) => room.campaignId === campaign.id && room.villainSetCode === campaign.next
  );
  return pending ? { inviteCode: pending.code, status: 'completed' } : null;
}

function campaignIndex(userId: string) {
  return rpc<{ campaigns: CampaignEntry[]; sets: GameOptions['sets'] }>('mc_campaign_index', {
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

function gameSources(userId: string) {
  return rpc<Pick<GameOptions, 'decks' | 'sessions'>>('mc_game_options', { p_owner: userId });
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
  const [choices, sets, campaigns] = await Promise.all([
    loadPlayerChoices(userId),
    loadEncounterSets(),
    loadCampaigns(userId),
  ]);
  return { ...choices, campaigns, sets };
}

export async function loadGames(userId: string, params = new URLSearchParams()) {
  if (params.has('campaigns') && !params.get('campaign')) return campaignIndex(userId);
  const [history, rooms] = await Promise.all([
    loadGameHistory(userId, params),
    params.get('campaign') ? loadSessionList(userId) : [],
  ]);
  if (!history) return campaignIndex(userId);
  const activeSession = await activeCampaignSession(userId, history.campaign, rooms);
  return { history, activeSession };
}

export async function loadGamesHub(
  userId: string,
  params: URLSearchParams
): Promise<GamesHub | null> {
  if (params.has('campaigns') || params.get('campaign')) return null;
  const [campaigns, sessions, sets] = await Promise.all([
    loadCampaigns(userId),
    loadSessionList(userId),
    loadEncounterSets(),
  ]);
  const logging = !!(params.get('deck') || params.get('session'));
  const initialCode = logging ? null : params.get('join');
  return {
    campaigns,
    initialCode,
    newSession: logging || initialCode !== null ? null : params.get('newSession'),
    sessions,
    sets,
  };
}

async function loadPlayerChoices(userId: string) {
  const [{ decks, sessions }, heroes] = await Promise.all([gameSources(userId), loadHeroList()]);
  return {
    decks,
    heroes: heroes.map(({ id, name, packName, isMultiAspect }) => ({
      id,
      name,
      packName,
      isMultiAspect,
    })),
    sessions,
  };
}

function loadSessionList(userId: string) {
  return rpc<SessionSummary[]>('mc_session_list', { p_actor: userId });
}

export async function loadSessionOptions(
  userId: string,
  packs: string[],
  campaignId: string | null
): Promise<SessionOptions | null> {
  const [{ decks, heroes }, history] = await Promise.all([
    loadPlayerChoices(userId),
    campaignId ? loadGameHistory(userId, new URLSearchParams({ campaign: campaignId })) : null,
  ]);
  if (campaignId && !history?.campaign?.next) return null;
  return {
    decks,
    heroes,
    ownedPacks: [...new Set([...ALWAYS_OWNED_CODES, ...packs])],
    previous: history?.items[0]?.players.find((p) => p.mine) ?? null,
  };
}
