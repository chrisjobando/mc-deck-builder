import { difficultyOptions, EXPERT_SETS, STANDARD_SETS } from '@/lib/scenario';
import { COLLECTION_MODES } from '@/lib/sessionConstants';

import type { CollectionMode, Session } from '@/lib/db';
import type { GameDeck, GameHero, GamePlayer } from '@/lib/games';

export type EncounterSet = {
  packName: string | null;
  setCode: string;
  setName: string;
  setType: string;
};

export type LobbySettings = Pick<
  Session,
  'collectionMode' | 'collectionOwnerId' | 'modularSetCodes' | 'name' | 'villainSetCode'
>;

export type SessionOptions = {
  decks: GameDeck[];
  heroes: GameHero[];
  ownedPacks: string[];
  previous: GamePlayer | null;
};

export type SessionSummary = Pick<
  Session,
  'inviteCode' | 'name' | 'status' | 'hostId' | 'villainSetCode'
> & {
  _count: { participants: number };
};

export function isMode(value: unknown): value is CollectionMode {
  return typeof value === 'string' && Object.hasOwn(COLLECTION_MODES, value);
}

export function lobbySettings(
  body: unknown,
  sets: EncounterSet[],
  hostId: string,
  members: string[] = [hostId]
): LobbySettings | string {
  if (
    !body ||
    typeof body !== 'object' ||
    !('name' in body) ||
    typeof body.name !== 'string' ||
    !body.name.trim() ||
    body.name.trim().length > 80
  )
    return 'Enter a session name of 1–80 characters.';
  if (!('collectionMode' in body) || !isMode(body.collectionMode))
    return 'Choose a collection mode.';
  const owner = 'collectionOwnerId' in body ? (body.collectionOwnerId ?? hostId) : hostId;
  if (typeof owner !== 'string' || !members.includes(owner))
    return 'Choose a player in this session.';
  const scenario = scenarioSettings(body, sets);
  if (typeof scenario === 'string') return scenario;
  return {
    ...scenario,
    collectionMode: body.collectionMode,
    collectionOwnerId: body.collectionMode === 'single' ? owner : null,
    name: body.name.trim(),
  };
}

export function scenarioSettings(body: object, sets: EncounterSet[]) {
  const villain = 'villainSetCode' in body ? (body.villainSetCode ?? null) : null;
  const modules = 'modularSetCodes' in body ? body.modularSetCodes : [];
  if (
    villain !== null &&
    (typeof villain !== 'string' ||
      !sets.some((set) => set.setCode === villain && set.setType === 'villain'))
  )
    return 'Choose a villain from the scenario list.';
  const allowed = new Set(
    sets.filter((set) => set.setType === 'modular').map((set) => set.setCode)
  );
  if (!Array.isArray(modules) || !modules.every((code) => typeof code === 'string'))
    return 'Choose modular sets from the list.';
  const codes = [...new Set<string>(modules)];
  const difficulty = difficultyOptions(sets, villain);
  const standard = codes.filter((code) => STANDARD_SETS.has(code));
  const expert = codes.filter((code) => EXPERT_SETS.has(code));
  if (standard.length > 1 || expert.length > 1)
    return 'Choose only one version of each encounter set.';
  if ((!difficulty.standard && standard.length) || (!difficulty.expert && expert.length))
    return 'Choose encounter sets supported by this villain.';
  if (expert.length && difficulty.standard && !standard.length)
    return 'Choose a Standard set alongside Expert.';
  if (
    codes.some((code) => !allowed.has(code) && !STANDARD_SETS.has(code) && !EXPERT_SETS.has(code))
  )
    return 'Choose modular sets from the list.';
  return {
    modularSetCodes: codes,
    villainSetCode: villain,
  };
}
