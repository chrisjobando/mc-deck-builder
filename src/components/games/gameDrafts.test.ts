import { afterEach, expect, it, vi } from 'vitest';

import {
  archivedCampaigns,
  consumeResult,
  dismissCampaignArchives,
  rememberResult,
} from '@/components/games/preferences';
import { gameRematch, gameSource } from '@/lib/games';

import type { GameSession } from '@/lib/games';

const room: GameSession = {
  campaignId: null,
  code: 'AABBCC',
  modularSetCodes: [],
  name: 'Friday',
  players: [],
  version: 'current',
  villainSetCode: null,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

it('retains private notes across setup changes without seeding any shared session or vice versa', () => {
  const drafts: Record<string, string> = {};
  drafts[gameSource(drafts).audience] = 'Private';
  const group = gameSource(drafts, undefined, room);
  expect(group.input.notes).toBe('');
  drafts[group.audience] = 'First group';
  const other = gameSource(drafts, undefined, { ...room, code: '112233' });
  expect(other.input.notes).toBe('');
  drafts[other.audience] = 'Other group';
  expect(gameSource(drafts, undefined, room).input).toMatchObject({
    sessionCode: room.code,
    notes: 'First group',
    version: 'current',
  });
  expect(
    gameSource(drafts, { id: 'd', name: 'Deck', aspects: [], heroCardId: 'a', version: 'deck' })
      .input
  ).toEqual({ deckId: 'd', notes: 'Private', version: 'deck', sessionCode: undefined });
});

it('keeps setup and puts the viewer first without replaying a session, list, result, notes or date', () => {
  const rematch = gameRematch({
    id: 'g',
    campaignId: 'run',
    canRemove: false,
    playedOn: '2020-02-02',
    won: true,
    sessionCode: room.code,
    sessionName: room.name,
    notes: 'Group result',
    villainSetCode: 'rhino',
    villainName: 'Rhino',
    modularSetCodes: ['expert_ii'],
    expert: true,
    players: [
      {
        mine: false,
        heroCardId: 'a',
        heroName: 'A',
        aspects: ['Leadership'],
        deckId: null,
        deckName: 'Team',
      },
      {
        mine: true,
        heroCardId: 'b',
        heroName: 'B',
        aspects: ['Justice'],
        deckId: 'old',
        deckName: 'Mine',
      },
    ],
  });
  expect(rematch).toEqual({
    villainSetCode: 'rhino',
    modularSetCodes: ['expert_ii'],
    expert: true,
    players: [
      { heroCardId: 'b', aspects: ['Justice'] },
      { heroCardId: 'a', aspects: ['Leadership'] },
    ],
  });
});

it('reads legacy archives without consuming them and dismisses only this viewer’s offer', () => {
  const items = new Map([
    ['mc:campaign-archive:me', '["run","other","run"]'],
    ['mc:campaign-archive:another', '["private"]'],
  ]);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    removeItem: (key: string) => items.delete(key),
  });
  expect(archivedCampaigns('me')).toEqual(new Set(['run', 'other']));
  expect(items.size).toBe(2);
  dismissCampaignArchives('me');
  expect(archivedCampaigns('me')).toEqual(new Set());
  expect(archivedCampaigns('another')).toEqual(new Set(['private']));
});

it('scopes one-time save confirmations to the viewer', () => {
  const items = new Map<string, string>();
  const storage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => items.set(key, value),
    removeItem: (key: string) => items.delete(key),
  };
  vi.stubGlobal('sessionStorage', storage);
  const saved = {
    campaignId: 'run',
    won: false,
    villainSetCode: 'rhino',
    notes: 'Never persist this',
  };
  rememberResult('me', saved);
  expect(consumeResult('another')).toBeUndefined();
  expect(consumeResult('me')).toEqual({ campaignId: 'run', won: false, villainSetCode: 'rhino' });
  expect(consumeResult('me')).toBeUndefined();
});
