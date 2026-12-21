import { beforeEach, expect, it, vi } from 'vitest';

import { loadGameHistory, loadGames } from '@/lib/gameData';
import { GET as history } from '@/pages/api/games/history';
import { GET as options } from '@/pages/api/games/options';

import type { APIContext } from 'astro';

const campaign = { id: 'run', name: 'Box', packCode: 'core', scenarios: ['rhino', 'klaw'] };
const db = vi.hoisted(() => ({
  campaign: { findFirst: vi.fn(), findMany: vi.fn() },
  deck: { findMany: vi.fn() },
  encounterCard: { findMany: vi.fn() },
  game: { findFirst: vi.fn(), findMany: vi.fn() },
  session: { findMany: vi.fn() },
}));
const games = Array.from({ length: 45 }, (_, index) => ({
  id: `g${index}`,
  playedOn: new Date('2026-03-01T00:00:00Z'),
  villainName: 'Rhino',
  villainSetCode: 'rhino',
  modularSetCodes: ['standard'],
  expert: index % 2 === 0,
  won: index % 4 === 0,
  notes: `Result ${index}`,
  recorderId: 'other',
  session: { inviteCode: `code${index}` },
  sessionName: 'Co-op',
  campaignId: 'hidden-run',
  campaign: { name: 'Hidden name' },
  players: [
    {
      userId: 'other',
      heroCardId: 'other',
      heroName: 'Partner',
      deckId: 'hidden-deck',
      deckName: 'Ally',
      aspects: ['Justice'],
    },
    {
      userId: 'me',
      heroCardId: 'mine',
      heroName: 'Hero',
      deckId: 'saved',
      deckName: 'My deck',
      aspects: ['Leadership'],
    },
    {
      userId: 'me',
      heroCardId: 'managed',
      heroName: 'Extra',
      deckId: 'extra',
      deckName: 'Second',
      aspects: ['Aggression'],
    },
  ],
}));

vi.mock('@/lib/auth', () => ({ requireAuth: async () => ({ id: 'me' }) }));
vi.mock('@/lib/builder-data', () => ({
  loadHeroList: async () => [],
  loadEncounterSets: async () => [],
}));
vi.mock('@/lib/db', () => ({
  prisma: {
    ...db,
    $transaction: (read: (tx: typeof db) => unknown) => read(db),
  },
}));

beforeEach(() => {
  vi.resetAllMocks();
  db.campaign.findMany.mockResolvedValue([]);
  db.encounterCard.findMany.mockResolvedValue([]);
  db.game.findMany.mockImplementation(({ where }) =>
    where.id
      ? games.filter((game) => where.id.in.includes(game.id))
      : games.map((game) => ({ ...game, players: [game.players[1]] }))
  );
});

it('summarizes an owner’s campaign index without fetching history, decks or rooms', async () => {
  db.campaign.findMany.mockResolvedValue([
    {
      ...campaign,
      _count: { games: 42 },
      games: [{ villainSetCode: 'rhino', won: true }],
    },
  ]);
  expect(await loadGames('me', new URLSearchParams('campaigns'))).toEqual({
    campaigns: [{ ...campaign, wins: 1, losses: 41, next: 'klaw' }],
    sets: [],
  });
  expect(db.campaign.findMany.mock.calls[0][0]).toMatchObject({
    where: { ownerId: 'me' },
    select: { games: { where: { won: true } } },
  });
  expect(db.game.findMany).not.toHaveBeenCalled();
  expect(db.deck.findMany).not.toHaveBeenCalled();
  expect(db.session.findMany).not.toHaveBeenCalled();
});

it('pages stable ties, counts every filtered match once, and keeps the full facet choices', async () => {
  const params = new URLSearchParams('Hero=mine&Month=2026-03&Deck=saved&Difficulty=expert');
  const first = await loadGameHistory('me', params);
  expect(first?.items).toHaveLength(20);
  expect(first?.totals).toEqual({ wins: 12, losses: 11, rate: 52 });
  expect(first?.groups.Hero).toEqual([{ id: 'mine', label: 'Hero', wins: 12, losses: 11 }]);
  expect(first?.groups.Difficulty).toContainEqual({
    id: 'standard',
    label: 'Standard',
    wins: 0,
    losses: 0,
  });
  expect(first?.nextCursor).toBe('g40');
  params.set('cursor', first!.nextCursor!);
  const last = await loadGameHistory('me', params);
  expect(last?.items.map((row) => row.id)).toEqual(['g40', 'g42', 'g44']);
  expect(last?.totals).toEqual(first?.totals);
  expect(last?.previousCursor).toBe('g0');
  expect(last?.nextCursor).toBeNull();
  const [summary, details] = db.game.findMany.mock.calls;
  expect(summary[0]).toMatchObject({
    where: { players: { some: { userId: 'me' } } },
    orderBy: [{ playedOn: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
    select: { players: { where: { userId: 'me' }, take: 1, orderBy: { seat: 'asc' } } },
  });
  expect(summary[0].select).not.toHaveProperty('notes');
  expect(details[0].select.players.select).not.toHaveProperty('cards');
  expect(details[0].where.id.in).toHaveLength(20);
});

it('locates an older session without leaking other players’ deck or campaign references', async () => {
  db.game.findFirst.mockResolvedValue({ id: 'g43' });
  const response = await history({
    url: new URL('https://example.test/?session=code43'),
  } as APIContext);
  expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  const page = await response.json();
  expect(db.game.findFirst.mock.calls[0][0].where).toEqual({
    players: { some: { userId: 'me' } },
    session: { inviteCode: 'code43' },
  });
  expect(page.items).toHaveLength(5);
  expect(page.items[3]).toMatchObject({
    sessionCode: 'code43',
    canRemove: false,
    campaignId: null,
    campaignName: null,
    playedOn: '2026-03-01',
    players: [
      { mine: false, deckId: null },
      { mine: true, deckId: 'saved' },
      { mine: false, deckId: 'extra' },
    ],
  });
  expect(JSON.stringify(page)).not.toMatch(/hidden-|Hidden name|userId|recorderId/);
});

it('scopes campaign reads and keeps progress independent of history filters', async () => {
  db.campaign.findFirst.mockResolvedValueOnce(null).mockResolvedValue(campaign);
  const params = new URLSearchParams('campaign=run&Villain=klaw');
  expect(await loadGameHistory('me', params)).toBeNull();
  expect(db.game.findMany).not.toHaveBeenCalled();
  const retry = { ...games[1], villainSetCode: 'klaw', villainName: 'Klaw' };
  db.game.findMany.mockResolvedValueOnce([games[0], retry]).mockResolvedValueOnce([retry]);
  const page = await loadGameHistory('me', params);
  expect(db.campaign.findFirst.mock.calls[0][0].where).toEqual({ id: 'run', ownerId: 'me' });
  expect(db.game.findMany.mock.calls[0][0].where).toMatchObject({
    campaignId: 'run',
    recorderId: 'me',
  });
  expect(page?.campaign).toMatchObject({
    next: 'klaw',
    wins: 1,
    losses: 1,
    steps: [{ wins: 1 }, { losses: 1 }],
  });
  expect(page?.totals).toEqual({ wins: 0, losses: 1, rate: 0 });
  expect(page?.items[0].villainSetCode).toBe('klaw');
  db.game.findMany.mockResolvedValueOnce([games[0], retry, { ...retry, won: true }]);
  params.set('Hero', 'unplayed');
  const complete = await loadGameHistory('me', params);
  expect(complete?.campaign).toMatchObject({ next: null, wins: 2, losses: 1 });
  expect(complete?.items).toEqual([]);
  expect(complete?.totals.rate).toBeNull();
});

it('loads only current viewer logging choices, preserving revisions and session seat order', async () => {
  const updatedAt = new Date('2026-01-01T00:00:00Z');
  db.deck.findMany.mockResolvedValue([{ id: 'mine', updatedAt }]);
  db.session.findMany.mockResolvedValue([
    {
      inviteCode: 'ABCDEF',
      updatedAt,
      participants: [{ heroCardId: 'a', deck: { updatedAt } }],
    },
  ]);
  const response = await options({} as APIContext);
  expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  expect(await response.json()).toMatchObject({
    decks: [{ id: 'mine', version: updatedAt.toISOString() }],
    sessions: [
      { code: 'ABCDEF', version: `${updatedAt.toISOString()}|${updatedAt.toISOString()}` },
    ],
  });
  expect(db.deck.findMany.mock.calls[0][0].where).toEqual({ userId: 'me' });
  expect(db.session.findMany.mock.calls[0][0]).toMatchObject({
    where: { hostId: 'me', status: 'completed', game: null },
    select: { participants: { orderBy: { joinedAt: 'asc' } } },
  });
});
