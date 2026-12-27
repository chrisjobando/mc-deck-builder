import { isRecord } from '@/lib/deckInput';
import { consolidateCards, getMaxAspects, isAspect, isDeckJson } from '@/lib/deckRules';
import { groupHeroSets } from '@/lib/heroSets';
import { scenarioSettings } from '@/lib/lobby';
import { difficultyOptions, EXPERT_SETS } from '@/lib/scenario';
import { MAX_PLAYERS } from '@/lib/sessionConstants';

import type { BuilderCard } from '@/lib/builder-data';
import type { Campaign } from '@/lib/campaigns';
import type { Deck } from '@/lib/db';
import type { EncounterSet, SessionSummary } from '@/lib/lobby';
import type { Aspect } from '@/lib/types';

export const BREAKDOWNS = ['Hero', 'Deck', 'Villain', 'Difficulty', 'Month'] as const;
export type Breakdown = (typeof BREAKDOWNS)[number];
export type CampaignEntry = CampaignSummary & { archived: boolean | null; version: string };
export type CampaignSummary = Campaign & { losses: number; wins: number };
export type CampaignUpdate = Pick<CampaignEntry, 'archived' | 'id' | 'name' | 'version'>;
export type GameCard = { cardId: string; name: string; quantity: number; signature: boolean };
export type GameDeck = Pick<Deck, 'aspects' | 'heroCardId' | 'id' | 'name'> & { version: string };
export type GameFilters = Partial<Record<Breakdown, string>>;
export type GameGroup = { id: string; label: string; losses: number; wins: number };
export type GameHero = {
  id: string;
  isMultiAspect: boolean;
  name: string;
  packName: string | null;
};
export type GameHistory = {
  campaign: (CampaignSummary & { steps: GameGroup[] }) | null;
  filters: GameFilters;
  groups: Record<Breakdown, GameGroup[]>;
  items: GameItem[];
  nextCursor: string | null;
  previousCursor: string | null;
  start: number;
  totals: ReturnType<typeof gameStats>;
};
export type GameInput = {
  campaignId?: string;
  deckId?: string;
  expert: boolean;
  modularSetCodes: string[];
  notes: string;
  playedOn: string;
  players: GamePick[];
  sessionCode?: string;
  version?: string;
  villainSetCode: string;
  won: boolean;
};
export type GameItem = GameRecord & { campaignName: string | null; moduleNames: string[] };
export type GameOptions = {
  campaigns: CampaignEntry[];
  decks: GameDeck[];
  heroes: GameHero[];
  sessions: GameSession[];
  sets: EncounterSet[];
};
export type GamePick = { aspects: Aspect[]; heroCardId: string };
export type GamePlayer = GamePick & {
  deckId: string | null;
  deckName: string | null;
  heroName: string;
  mine: boolean;
};
export type GameRecord = {
  campaignId: string | null;
  canRemove: boolean;
  expert: boolean;
  id: string;
  modularSetCodes: string[];
  notes: string | null;
  playedOn: string;
  players: GamePlayer[];
  sessionCode: string | null;
  sessionName: string | null;
  villainName: string;
  villainSetCode: string;
  won: boolean;
};
export type GameRematch = Pick<
  GameInput,
  'expert' | 'modularSetCodes' | 'players' | 'villainSetCode'
>;
export type GameSession = {
  campaignId: string | null;
  code: string;
  modularSetCodes: string[];
  name: string;
  players: GamePick[];
  version: string;
  villainSetCode: string | null;
};
export type GamesHub = {
  campaigns: CampaignEntry[];
  initialCode: string | null;
  newSession: string | null;
  sessions: SessionSummary[];
  sets: EncounterSet[];
};

export function gameDetails(body: unknown, sets: EncounterSet[]) {
  if (!isRecord(body) || typeof body.won !== 'boolean') return 'Choose a win or a loss.';
  const { playedOn, notes = '' } = body;
  if (typeof playedOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(playedOn))
    return 'Choose the date played.';
  const date = new Date(`${playedOn}T00:00:00Z`);
  // A date without a timezone may already be tomorrow for a player in UTC+14.
  if (
    !Number.isFinite(date.getTime()) ||
    date.getUTCFullYear() < 1 ||
    date.toISOString().slice(0, 10) !== playedOn ||
    date.getTime() > Date.now() + 14 * 3600000
  )
    return 'Choose a valid date that isn’t in the future.';
  if (typeof notes !== 'string' || notes.length > 4000)
    return 'Use up to 4,000 characters for notes.';
  const setup = scenarioSettings(body, sets);
  if (typeof setup === 'string') return setup;
  const villain = sets.find((s) => s.setCode === setup.villainSetCode);
  if (!villain) return 'Select the villain you played against.';
  const expert = difficultyOptions(sets, villain.setCode).expert
    ? setup.modularSetCodes.some((code) => EXPERT_SETS.has(code))
    : body.expert === true;
  return {
    playedOn: date,
    won: body.won,
    notes: notes.trim() || null,
    expert,
    villainName: villain.setName,
    villainSetCode: villain.setCode,
    modularSetCodes: setup.modularSetCodes,
  };
}

export function gameLineup(input: unknown, heroes: GameHero[]) {
  if (!Array.isArray(input) || input.length < 1 || input.length > MAX_PLAYERS)
    return 'Choose one to four heroes.';
  const players: GamePick[] = [];
  for (const row of input) {
    if (!isRecord(row)) return 'Choose a hero for every player.';
    const hero = heroes.find((h) => h.id === row.heroCardId);
    if (!hero || players.some((p) => p.heroCardId === hero.id))
      return 'Choose a different hero for each player.';
    const { aspects } = row;
    if (
      !Array.isArray(aspects) ||
      !aspects.every(isAspect) ||
      aspects.length !== getMaxAspects(hero) ||
      new Set(aspects).size !== aspects.length
    )
      return `Choose ${getMaxAspects(hero)} distinct aspect${getMaxAspects(hero) === 1 ? '' : 's'} for ${hero.name}.`;
    players.push({ heroCardId: hero.id, aspects });
  }
  return players;
}

export function gameRematch(game: GameRecord): GameRematch {
  return {
    expert: game.expert,
    modularSetCodes: game.modularSetCodes,
    players: game.players
      .toSorted((a, b) => Number(b.mine) - Number(a.mine))
      .map(({ aspects, heroCardId }) => ({ aspects, heroCardId })),
    villainSetCode: game.villainSetCode,
  };
}

export function gameSnapshot(heroId: string, cards: unknown, pool: BuilderCard[]) {
  if (!isDeckJson(cards)) return null;
  const lookup = new Map(pool.flatMap((card) => card.allIds.map((id) => [id, card] as const)));
  const result: GameCard[] = groupHeroSets(pool, heroId).signature.cards.map(
    ({ id, name, quantity }) => ({ cardId: id, name, quantity, signature: true })
  );
  if (!result.length) return null;
  for (const { cardId, quantity } of consolidateCards(cards, lookup)) {
    const card = lookup.get(cardId);
    if (!card || card.heroId || card.setType) return null;
    result.push({ cardId, name: card.name, quantity, signature: false });
  }
  return result;
}

export function gameSource(drafts: Record<string, string>, deck?: GameDeck, session?: GameSession) {
  const audience = session ? `session:${session.code}` : 'private';
  return {
    audience,
    input: {
      notes: drafts[audience] ?? '',
      deckId: session ? undefined : deck?.id,
      sessionCode: session?.code,
      version: session?.version ?? deck?.version,
    },
  };
}

export function gameStats(games: Pick<GameRecord, 'won'>[]) {
  const wins = games.filter((game) => game.won).length;
  return {
    wins,
    losses: games.length - wins,
    rate: games.length ? Math.round((100 * wins) / games.length) : null,
  };
}

export function isGameCards(value: unknown): value is GameCard[] {
  return (
    isDeckJson(value) &&
    value.every(
      (card) =>
        'name' in card &&
        typeof card.name === 'string' &&
        'signature' in card &&
        typeof card.signature === 'boolean'
    )
  );
}

export function playerRecord(game: GameRecord) {
  return game.players.find((p) => p.mine);
}
