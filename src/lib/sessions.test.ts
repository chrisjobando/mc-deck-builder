import { createContext } from 'astro/middleware';
import { beforeEach, expect, it, vi } from 'vitest';

import { joinLobby, readLobby } from '@/components/sessions/requests';
import { campaignPlan, nextScenario } from '@/lib/campaigns';
import { gameSessionVersion } from '@/lib/gameData';
import { gameDetails, gameStats } from '@/lib/games';
import { pickError } from '@/lib/heroDraft';
import { lobbySettings } from '@/lib/lobby';
import {
  encounterSelection,
  matchingVillains,
  modulesForVillain,
  recommendedModules,
  villainBoxes,
} from '@/lib/scenario';
import { sharedCopies, teamAvailability, teamWarnings } from '@/lib/sessionBuild';
import { computeSessionCollection, joinSession, lobbySnapshot } from '@/lib/sessions';
import { POST as applyImport } from '@/pages/api/builder/import';
import { POST as createCampaign } from '@/pages/api/campaigns/index';
import { PUT as editDeck } from '@/pages/api/decks/[id]';
import { POST as previewImport } from '@/pages/api/decks/import';
import { DELETE as deleteGame, GET as readGame } from '@/pages/api/games/[id]';
import { POST as logGame } from '@/pages/api/games/index';
import { GET, PATCH } from '@/pages/api/sessions/[code]';
import { POST as join } from '@/pages/api/sessions/[code]/join';
import { PATCH as pick } from '@/pages/api/sessions/[code]/participant';
import { POST as saveDeck } from '@/pages/api/sessions/[code]/save-deck';
import { POST as manageSeat } from '@/pages/api/sessions/[code]/seats';
import { PATCH as transition } from '@/pages/api/sessions/[code]/status';
import { POST as create } from '@/pages/api/sessions/index';

const db = vi.hoisted(() => ({
  campaign: vi.fn(),
  cards: vi.fn(),
  catalog: vi.fn(),
  create: vi.fn(),
  createCampaign: vi.fn(),
  createDeck: vi.fn(),
  findDeck: vi.fn(),
  findGame: vi.fn(),
  findUnique: vi.fn(),
  findUniqueOrThrow: vi.fn(),
  game: vi.fn(),
  gameCards: vi.fn(),
  hero: vi.fn(),
  insert: vi.fn(),
  lock: vi.fn(),
  notify: vi.fn(),
  pick: vi.fn(),
  removeGame: vi.fn(),
  removeSeat: vi.fn(),
  replace: vi.fn(),
  update: vi.fn(),
  updateDeck: vi.fn(),
  updateMany: vi.fn(),
  user: vi.fn(),
}));
vi.mock('@/lib/auth', () => ({ requireAuth: db.user }));
vi.mock('@/lib/db', () => ({
  prisma: {
    campaign: { create: db.createCampaign },
    deck: {
      create: db.createDeck,
      findFirst: db.findDeck,
      findUnique: db.findDeck,
      updateManyAndReturn: db.replace,
    },
    heroCard: { findFirst: db.hero },
    game: { create: db.game, deleteMany: db.removeGame, findFirst: db.findGame },
    gamePlayer: { findFirst: db.gameCards },
    session: db,
    $transaction: (fn: (client: unknown) => unknown) =>
      fn({
        $queryRaw: db.lock,
        campaign: { create: db.createCampaign, findUniqueOrThrow: db.campaign },
        game: { create: db.game, findFirst: db.findGame, deleteMany: db.removeGame },
        deck: { create: db.createDeck, updateManyAndReturn: db.updateDeck },
        session: db,
        sessionParticipant: { create: db.insert, delete: db.removeSeat, update: db.pick },
        heroCard: { findFirst: db.hero },
      }),
  },
}));
vi.mock('@/lib/pusher', () => ({
  EVENTS: {
    PARTICIPANT_JOINED: 'join',
    LOBBY_UPDATED: 'update',
    PARTICIPANT_LOCKED: 'lock',
    PARTICIPANT_UPDATED: 'pick',
    STATUS_CHANGED: 'phase',
  },
  notifySession: db.notify,
}));
vi.mock('@/lib/builder-data', () => ({
  loadDeckCards: db.cards,
  loadDeckCatalog: db.catalog,
  loadEncounterSets: async () => catalog,
  loadHeroList: async () => build.participants.map((p) => p.heroCard),
}));

const sets = [
  { setType: 'villain', setCode: 'rhino', setName: 'Rhino', packName: 'Core Set' },
  { setType: 'modular', setCode: 'bomb', setName: 'Bomb Scare', packName: 'Core Set' },
];
const catalog = [
  ...sets,
  ...[
    'klaw',
    'ultron',
    'bullseye',
    'electro',
    'hammerhead',
    'purple_man',
    'typhoid_mary',
    'kingpin',
  ].map((setCode) => ({ ...sets[0], setCode, setName: setCode })),
];
const settings = {
  name: '  Game night ',
  collectionMode: 'combined',
  villainSetCode: 'rhino',
  modularSetCodes: ['bomb', 'bomb'],
};
const participants = ['host', 'guest'].map((id, i) => ({
  aspects: [],
  heroCardId: null,
  isLocked: false,
  id,
  userId: id,
  joinedAt: new Date(),
  user: {
    id,
    name: id,
    image: null,
    ownedPacks: i ? ['angel', 'jj'] : ['core', 'angel'],
    collectionTracking: true,
  },
}));
const room = {
  ...settings,
  collectionOwnerId: null,
  hostId: 'host',
  id: 'lobby',
  inviteCode: 'ABC123',
  participants,
  status: 'draft',
};
const build = {
  ...room,
  status: 'building',
  participants: participants.map((p) => ({
    ...p,
    isLocked: true,
    heroCardId: p.id,
    aspects: ['Justice'],
    deckId: null,
    heroCard: { id: p.id, name: p.id, identities: [], isMultiAspect: false },
  })),
};
const buildCards = [
  ...build.participants.map(({ id }) => ({
    id,
    name: `${id} signature`,
    packQuantities: {},
    allIds: [id],
    heroId: id,
    setType: 'hero',
    quantity: 15,
    isPermanent: false,
  })),
  ...Array.from({ length: 9 }, (_, i) => ({
    id: `card${i}`,
    allIds: [`card${i}`, `reprint${i}`],
    name: `Card ${i}`,
    packQuantities: { core: 3 },
    heroId: null,
    aspect: 'Justice',
    deckLimit: 3,
    isUnique: i === 0,
  })),
];
const draft = {
  name: 'A team deck',
  heroCardId: 'host',
  aspects: ['Justice'],
  cards: Array.from({ length: 9 }, (_, i) => ({
    cardId: `reprint${i}`,
    quantity: i === 0 ? 1 : 3,
  })),
  sideboard: [{ cardId: 'card1', quantity: 1 }],
};

function context(method: string, body?: unknown) {
  return createContext({
    defaultLocale: 'en',
    params: { code: 'abc123' },
    request: new Request('http://localhost/api/sessions/abc123', {
      method,
      body: JSON.stringify(body),
    }),
  });
}

function importCatalog() {
  return {
    cards: buildCards,
    cardLookup: new Map(buildCards.flatMap((card) => card.allIds.map((id) => [id, card] as const))),
    heroes: new Map(
      ['host', 'guest', 'other'].map((id) => [id, { id, isMultiAspect: false, name: id }])
    ),
  };
}

function readRoom(query: string) {
  const ctx = context('GET');
  ctx.url.search = query;
  return GET(ctx);
}

beforeEach(() => {
  vi.resetAllMocks();
  db.user.mockResolvedValue({ id: 'host' });
  db.findUnique.mockResolvedValue(room);
  db.lock.mockResolvedValue([{ id: 'lobby' }]);
  db.findUniqueOrThrow.mockResolvedValue(room);
});

const result = {
  playedOn: '2026-01-28',
  won: true,
  villainSetCode: 'rhino',
  modularSetCodes: ['standard_iii', 'expert_ii', 'bomb'],
  players: [{ heroCardId: 'host', aspects: ['Justice'] }],
};

it('builds campaign orders from the catalog and keeps the chosen Fear No Evil route', async () => {
  const draft = { packCode: 'fne', name: ' Friday ', route: ['electro', 'bullseye'] };
  for (const route of [[], ['rhino'], ['kingpin'], ['electro', 'electro']])
    expect(typeof campaignPlan({ ...draft, route }, catalog)).toBe('string');
  expect(typeof campaignPlan(draft, sets)).toBe('string');
  db.createCampaign.mockResolvedValue({ id: 'run' });
  expect((await createCampaign(context('POST', { ...draft, ownerId: 'guest' }))).status).toBe(201);
  expect(db.createCampaign.mock.calls[0][0].data).toEqual({
    name: 'Friday',
    ownerId: 'host',
    packCode: 'fne',
    scenarios: ['electro', 'bullseye', 'kingpin'],
  });
});

it('serializes campaign attempts by owner, retrying losses and rejecting stale or finished steps', async () => {
  const scenarios = ['rhino', 'klaw', 'ultron'];
  const games = [{ villainSetCode: 'rhino', won: false }];
  db.campaign.mockImplementation(async () => ({ scenarios, games }));
  db.lock.mockResolvedValueOnce([]);
  db.game.mockResolvedValue({ id: 'attempt' });
  const log = (villainSetCode: string) =>
    logGame(context('POST', { ...result, villainSetCode, campaignId: 'run' }));
  expect((await log('rhino')).status).toBe(404);
  expect(db.lock).toHaveBeenCalledWith(expect.anything(), 'run', 'host');
  expect((await log('klaw')).status).toBe(409);
  expect((await log('rhino')).status).toBe(201);
  expect(db.game.mock.calls[0][0].data.campaignId).toBe('run');
  games.push({ villainSetCode: 'rhino', won: true });
  expect((await log('rhino')).status).toBe(409);
  expect(nextScenario(scenarios, games)).toBe('klaw');
  games.push({ villainSetCode: 'klaw', won: true }, { villainSetCode: 'ultron', won: true });
  expect(nextScenario(scenarios, games)).toBeNull();
  expect((await log('ultron')).status).toBe(409);
  expect(db.game).toHaveBeenCalledTimes(1);
});

it('starts or resumes a campaign in session setup without exposing its ID or changing the villain', async () => {
  const newCampaign = { name: '', packCode: 'core', route: ['klaw'] };
  db.create.mockResolvedValue({ id: 'lobby', inviteCode: 'ABC123' });
  db.createCampaign.mockResolvedValue({ id: 'run' });
  expect((await create(context('POST', { ...settings, newCampaign }))).status).toBe(201);
  expect(db.createCampaign.mock.calls[0][0].data.scenarios).toEqual(['rhino', 'klaw', 'ultron']);
  expect(db.create.mock.calls[0][0].data.campaignId).toBe('run');
  db.campaign.mockResolvedValue({ scenarios: ['rhino', 'klaw'], games: [result] });
  const resume = { ...settings, campaignId: 'run' };
  expect((await create(context('POST', resume))).status).toBe(409);
  expect((await create(context('POST', { ...resume, villainSetCode: 'klaw' }))).status).toBe(201);
  db.findUnique.mockResolvedValue({ ...room, campaignId: 'run', villainSetCode: 'klaw' });
  expect((await PATCH(context('PATCH', settings))).status).toBe(409);
  db.user.mockResolvedValue({ id: 'guest' });
  const response = await GET(context('GET'));
  expect(await response.json()).not.toHaveProperty('campaignId');
});

it('prevents deleting a campaign win beneath a later attempt, but allows undoing the latest win', async () => {
  const ctx = context('DELETE');
  ctx.params.id = 'win';
  db.findGame.mockResolvedValue({ ...result, campaignId: 'run' });
  const scenarios = ['rhino', 'klaw'];
  db.campaign
    .mockResolvedValueOnce({ scenarios, games: [result, { villainSetCode: 'klaw', won: false }] })
    .mockResolvedValue({ scenarios, games: [result] });
  expect((await deleteGame(ctx)).status).toBe(409);
  expect(db.removeGame).not.toHaveBeenCalled();
  db.removeGame.mockResolvedValue({ count: 1 });
  expect((await deleteGame(ctx)).status).toBe(204);
});

it('logs a manual game only for the recorder and rejects missing or invalid results', async () => {
  const log = (changes = {}) => logGame(context('POST', { ...result, ...changes }));
  for (const bad of [
    { playedOn: '2026-02-29' },
    { won: 'win' },
    { villainSetCode: 'bomb' },
    { players: [...result.players, ...result.players] },
    { players: [{ heroCardId: 'host', aspects: ['Basic'] }] },
  ])
    expect((await log(bad)).status).toBe(400);
  expect(db.game).not.toHaveBeenCalled();
  db.game.mockResolvedValue({ id: 'record' });
  expect(
    (
      await log({
        players: [
          ...result.players,
          { heroCardId: 'guest', aspects: ['Leadership'], userId: 'guest' },
        ],
      })
    ).status
  ).toBe(201);
  expect(db.game.mock.calls[0][0].data).toMatchObject({
    recorderId: 'host',
    expert: true,
    players: { create: [{ userId: 'host' }, { userId: null }] },
  });
  expect(gameDetails({ ...result, modularSetCodes: ['standard_ii'] }, sets)).toMatchObject({
    expert: false,
  });
  expect(gameStats([{ won: true }, { won: false }, { won: true }])).toEqual({
    wins: 2,
    losses: 1,
    rate: 67,
  });
  expect(gameStats([]).rate).toBeNull();
});

it('snapshots owned deck choices and signatures once, excluding sideboard and later deck changes', async () => {
  const updatedAt = new Date();
  const deck = { ...draft, id: 'mine', updatedAt, userId: 'host', cards: [...draft.cards] };
  db.findDeck.mockResolvedValueOnce(null).mockResolvedValue(deck);
  db.cards.mockResolvedValue(buildCards);
  db.game.mockResolvedValue({ id: 'record' });
  const log = (version: string) => logGame(context('POST', { ...result, deckId: 'mine', version }));
  expect((await log(updatedAt.toISOString())).status).toBe(404);
  expect((await log('stale')).status).toBe(409);
  expect((await log(updatedAt.toISOString())).status).toBe(201);
  expect(db.findDeck).toHaveBeenCalledWith(
    expect.objectContaining({ where: { id: 'mine', userId: 'host' } })
  );
  const snapshot = db.game.mock.calls[0][0].data.players.create[0];
  deck.cards.length = 0;
  expect(snapshot.cards).toHaveLength(10);
  expect(snapshot.cards[0]).toMatchObject({ signature: true, quantity: 15 });
  expect(snapshot.cards[1]).toMatchObject({ cardId: 'card0', quantity: 1, signature: false });
  expect(snapshot.cards[2].quantity).toBe(3);
});

it('logs a single result from the actual completed session roster, ignoring supplied players', async () => {
  const updatedAt = new Date();
  const completed = {
    ...build,
    status: 'completed',
    updatedAt,
    participants: build.participants.map((p) => ({
      ...p,
      deck: { ...draft, id: p.id, heroCardId: p.id, userId: p.id, updatedAt },
    })),
  };
  const log = (campaignId?: string) =>
    logGame(
      context('POST', {
        ...result,
        campaignId,
        players: [],
        sessionCode: 'ABC123',
        version: gameSessionVersion(completed),
      })
    );
  db.cards.mockResolvedValue(buildCards);
  db.findUnique.mockResolvedValueOnce(build).mockResolvedValue(completed);
  expect((await log()).status).toBe(409);
  db.user.mockResolvedValueOnce({ id: 'guest' });
  expect((await log()).status).toBe(403);
  expect(db.game).not.toHaveBeenCalled();
  db.game
    .mockResolvedValueOnce({ id: 'record' })
    .mockRejectedValueOnce(Object.assign(new Error('duplicate'), { code: 'P2002' }));
  expect((await log()).status).toBe(201);
  expect(db.game.mock.calls[0][0].data).toMatchObject({
    sessionId: 'lobby',
    players: {
      create: [
        { userId: 'host', deckId: 'host' },
        { userId: 'guest', deckId: 'guest' },
      ],
    },
  });
  expect((await log()).status).toBe(409);
  db.findUnique.mockResolvedValue({ ...completed, campaignId: 'run' });
  db.campaign.mockResolvedValue({ scenarios: ['rhino', 'klaw'], games: [] });
  expect((await log('other')).status).toBe(409);
  expect((await log()).status).toBe(409);
  db.game.mockResolvedValue({ id: 'campaign-game' });
  expect((await log('run')).status).toBe(201);
  expect(db.game.mock.lastCall?.[0].data).toMatchObject({ campaignId: 'run', sessionId: 'lobby' });
  db.campaign.mockResolvedValue({ scenarios: ['rhino', 'klaw'], games: [result] });
  expect((await log('run')).status).toBe(409);
  expect((await log()).status).toBe(201);
  expect(db.game.mock.lastCall?.[0].data.campaignId).toBeUndefined();
});

it('scopes historical cards to the viewer and deletion to the original recorder', async () => {
  const ctx = context('GET');
  ctx.params.id = 'record';
  db.user.mockResolvedValue({ id: 'guest' });
  db.gameCards.mockResolvedValue(null);
  db.findGame.mockResolvedValue(null);
  db.removeGame.mockResolvedValue({ count: 0 });
  expect((await readGame(ctx)).status).toBe(404);
  expect(db.gameCards).toHaveBeenCalledWith({
    where: { gameId: 'record', userId: 'guest' },
    orderBy: { seat: 'asc' },
    select: { cards: true },
  });
  ctx.url.searchParams.set('hero', 'other');
  expect((await readGame(ctx)).status).toBe(404);
  expect(db.gameCards.mock.lastCall?.[0].where).toEqual({
    gameId: 'record',
    userId: 'guest',
    heroCardId: 'other',
  });
  const deletion = context('DELETE');
  deletion.params.id = 'record';
  expect((await deleteGame(deletion)).status).toBe(404);
  expect(db.findGame).toHaveBeenCalledWith(
    expect.objectContaining({ where: { id: 'record', recorderId: 'guest' } })
  );
  expect(db.removeGame).not.toHaveBeenCalled();
});

it('lists villain boxes and scenario packs once in release order, with new products last', () => {
  const catalog = ['Age of Apocalypse', 'A new pack', 'The Green Goblin', 'Core Set'].map(
    (packName) => ({ ...sets[0], packName })
  );
  expect(villainBoxes([...catalog, ...sets, { ...sets[1], packName: 'Modular only' }])).toEqual([
    'Core Set',
    'The Green Goblin',
    'Age of Apocalypse',
    'A new pack',
  ]);
});

it('scopes villain search to the chosen box without including modular sets', () => {
  const modok = { ...sets[0], setCode: 'm.o.d.o.k.', setName: 'M.O.D.O.K', packName: 'Agents' };
  const catalog = [...sets, modok];
  expect(matchingVillains(catalog, 'Core Set', '')).toEqual([sets[0]]);
  expect(matchingVillains(catalog, 'Core Set', 'modok')).toEqual([]);
  expect(matchingVillains(catalog, '', ' MODOK ')).toEqual([modok]);
});

it('suggests available modular slots across boxes, not fixed sets or random choices', () => {
  const catalog = ['hydra_assault', 'weap_master', 'exper_weapon'].map((setCode) => ({
    ...sets[1],
    setCode,
    packName: 'The Rise of Red Skull',
  }));
  catalog.push({ ...sets[1], setCode: 'legions_of_hydra' });
  expect(recommendedModules(catalog, 'crossbones')).toEqual([
    'hydra_assault',
    'weap_master',
    'legions_of_hydra',
  ]);
  expect(recommendedModules(catalog, 'the_hood')).toEqual([]);
  expect(recommendedModules(catalog, 'red_skull')).toEqual(['hydra_assault']);
});

it('replaces suggestions on a new villain, keeps extras and respects intentional removals', () => {
  const catalog = ['bomb_scare', 'masters_of_evil', 'under_attack'].map((setCode) => ({
    ...sets[1],
    setCode,
  }));
  const first = modulesForVillain(catalog, ['under_attack'], '', 'rhino');
  expect(first).toEqual(['bomb_scare', 'under_attack']);
  expect(modulesForVillain(catalog, first, 'rhino', 'klaw')).toEqual([
    'masters_of_evil',
    'under_attack',
  ]);
  expect(modulesForVillain(catalog, first, 'rhino', 'ultron')).toEqual(['under_attack']);
  expect(modulesForVillain(catalog, first, 'rhino', '')).toEqual(['under_attack']);
  expect(modulesForVillain(catalog, [], 'rhino', 'rhino')).toEqual([]);
});

it('round-trips difficulty separately from custom modules and defaults older lobbies to Standard', () => {
  const modularSetCodes = ['standard_iii', 'expert_ii', 'bomb'];
  const saved = lobbySettings({ ...settings, modularSetCodes }, sets, 'host');
  if (typeof saved === 'string') throw new Error(saved);
  expect(encounterSelection(saved.modularSetCodes)).toEqual({
    standard: 'standard_iii',
    expert: 'expert_ii',
    modules: ['bomb'],
  });
  expect(encounterSelection(['bomb'])).toEqual({
    standard: 'standard',
    expert: '',
    modules: ['bomb'],
  });
});

it('rejects conflicting variants, unknown sets and Expert without Standard for normal villains', () => {
  for (const modularSetCodes of [
    ['standard', 'standard_ii'],
    ['standard_ii', 'expert', 'expert_ii'],
    ['standard', 'expert_iii'],
    ['expert'],
  ]) {
    expect(lobbySettings({ ...settings, modularSetCodes }, sets, 'host')).toMatch(/Choose/);
  }
});

it('allows Expert alone for Kingpin and neither difficulty set for The Wrecking Crew', () => {
  const catalog = [
    ...sets,
    { ...sets[0], setCode: 'kingpin', packName: 'Fear No Evil' },
    { ...sets[0], setCode: 'wrecking_crew', packName: 'The Wrecking Crew' },
  ];
  const setup = (villainSetCode: string, modularSetCodes: string[]) =>
    lobbySettings({ ...settings, villainSetCode, modularSetCodes }, catalog, 'host');
  expect(setup('kingpin', ['expert'])).toMatchObject({ modularSetCodes: ['expert'] });
  expect(setup('kingpin', ['standard'])).toMatch(/supported/);
  expect(setup('wrecking_crew', ['expert'])).toMatch(/supported/);
  expect(setup('wrecking_crew', [])).toMatchObject({ modularSetCodes: [] });
});

it('validates catalog types and only permits collection owners who are seated', () => {
  expect(lobbySettings({ ...settings, villainSetCode: 'bomb' }, sets, 'host')).toMatch(/villain/);
  expect(lobbySettings({ ...settings, modularSetCodes: ['rhino'] }, sets, 'host')).toMatch(
    /modular/
  );
  expect(
    lobbySettings(
      { ...settings, collectionMode: 'single', collectionOwnerId: 'outsider' },
      sets,
      'host'
    )
  ).toMatch(/player/);
  expect(lobbySettings({ ...settings, collectionMode: 'single' }, sets, 'host')).toMatchObject({
    name: 'Game night',
    collectionOwnerId: 'host',
    modularSetCodes: ['bomb'],
  });
});

it('creates the host seat atomically and retries invite collisions', async () => {
  db.create
    .mockRejectedValueOnce(Object.assign(new Error('collision'), { code: 'P2002' }))
    .mockResolvedValueOnce({ id: 'lobby', inviteCode: 'ABC123' });
  const res = await create(context('POST', { ...settings, hostId: 'other' }));
  expect(res.status).toBe(201);
  expect(db.create).toHaveBeenCalledTimes(2);
  expect(db.create).toHaveBeenLastCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        hostId: 'host',
        participants: { create: { userId: 'host' } },
        inviteCode: expect.stringMatching(/^[A-F0-9]{6}$/),
      }),
    })
  );
});

it('restricts reads to members, edits to the host and hides individual collections', async () => {
  db.user.mockResolvedValue({ id: 'outside' });
  expect((await GET(context('GET'))).status).toBe(403);
  db.user.mockResolvedValue({ id: 'guest' });
  expect((await PATCH(context('PATCH', settings))).status).toBe(403);
  expect(db.updateMany).not.toHaveBeenCalled();
  const response = await GET(context('GET'));
  const body = await response.json();
  expect(body.productCounts).toEqual({ core: 1, angel: 1, jj: 1 });
  expect(JSON.stringify(body)).not.toContain('ownedPacks');
  expect(response.headers.get('Cache-Control')).toContain('no-store');
});

it('keeps four-seat lobby summaries private and reconstructs the same state as SSR', async () => {
  const managed = {
    ...build.participants[1],
    id: 'managed',
    userId: 'host',
    managedName: 'Sam',
    requestedBy: { id: 'friend', name: 'Kim' },
    deckId: 'prepared',
    deck: { ...draft, heroCardId: 'guest', userId: 'host', updatedAt: new Date() },
  };
  const others = ['third', 'fourth'].map((id) => ({
    ...build.participants[1],
    id,
    userId: id,
    user: { ...participants[1].user, id, name: id },
    heroCardId: id,
    heroCard: { ...build.participants[1].heroCard, id, name: id },
    deckId: id,
    deck: { ...draft, heroCardId: id, userId: id, updatedAt: new Date() },
  }));
  const table = {
    ...build,
    collectionMode: 'duplicates',
    participants: [build.participants[0], { ...managed, user: participants[0].user }, ...others],
  };
  db.findUnique.mockResolvedValue(table);
  db.cards.mockResolvedValue([
    ...buildCards,
    ...others.map(({ id }) => ({ ...buildCards[0], allIds: [id], id, heroId: id })),
  ]);
  db.user.mockResolvedValue({ id: 'friend' });
  for (const view of ['lobby', 'builder'])
    expect((await readRoom(`view=${view}`)).status).toBe(403);
  expect(db.cards).not.toHaveBeenCalled();
  db.user.mockResolvedValue({ id: 'third' });
  for (const view of ['lobby', 'builder']) {
    const res = await readRoom(`view=${view}`);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    expect(JSON.stringify(await res.json())).not.toMatch(/Kim|ownedPacks|sideboard/);
  }
  db.user.mockResolvedValue({ id: 'host' });
  const full = await (await readRoom('')).json();
  expect(full.signatures).toHaveLength(4);
  expect(full.progress[0].cards).toHaveLength(9);
  expect(full).not.toHaveProperty('kitVersion');
  const summary = await (await readRoom('view=lobby')).json();
  expect(summary.participants[1].request.name).toBe('Kim');
  expect(summary.productCounts).toEqual({ core: 3, angel: 3, jj: 2 });
  expect(summary.conflicts).toEqual(full.conflicts);
  expect(summary.conflicts).toContainEqual(expect.stringContaining('Card 0: unique title'));
  expect(summary.progress).toEqual(
    ['seat:managed', 'third', 'fourth'].map((userId) => ({ userId, totalCards: 40, legal: true }))
  );
  expect(summary).not.toHaveProperty('signatures');
  const initial = await lobbySnapshot(await db.findUnique(), 'host', 'lobby');
  expect(initial.signatures).toEqual([]);
  expect(initial.progress[0].cards).toEqual([]);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(summary)));
  try {
    const next = await readLobby(room.inviteCode, new AbortController().signal, 'lobby', initial);
    expect(next).toEqual(initial);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('reuses only matching builder kits, refreshing independent deck edits and catalog corrections', async () => {
  db.cards.mockResolvedValue(buildCards);
  db.findUnique.mockResolvedValue(build);
  const initial = await lobbySnapshot(await db.findUnique(), 'host');
  const params = new URLSearchParams({ view: 'builder', kitVersion: initial.kitVersion! });
  for (const heroes of [null, '["guest"]', '["host","guest"]']) {
    if (heroes) params.set('heroes', heroes);
    expect((await (await readRoom(params.toString())).json()).signatures).toEqual(
      initial.signatures
    );
  }
  params.set('heroes', '["guest","host"]');
  const repeat = await (await readRoom(params.toString())).json();
  expect(repeat).not.toHaveProperty('signatures');
  db.findUnique.mockResolvedValue({
    ...build,
    participants: [
      {
        ...build.participants[0],
        reserved: ['reprint0'],
        deckId: 'saved',
        deck: { ...draft, userId: 'host', updatedAt: new Date() },
      },
      build.participants[1],
    ],
  });
  const signal = new AbortController().signal;
  const fetchRoom = vi.fn((path: string) => readRoom(new URL(path, 'http://localhost').search));
  vi.stubGlobal('fetch', fetchRoom);
  try {
    const refresh = () => readLobby(room.inviteCode, signal, 'builder', initial);
    const next = await refresh();
    expect(next.signatures).toBe(initial.signatures);
    expect(next.participants[0].reserved).toEqual(['reprint0']);
    expect(next.progress[0].cards).toHaveLength(9);
    db.cards.mockResolvedValue([{ ...buildCards[0], text: 'Corrected' }, ...buildCards.slice(1)]);
    const changed = await refresh();
    expect(changed.kitVersion).not.toBe(initial.kitVersion);
    expect(changed.signatures[0].text).toBe('Corrected');
    fetchRoom.mockResolvedValueOnce(Response.json({ ...repeat, kitVersion: changed.kitVersion }));
    await expect(refresh()).rejects.toThrow(/refresh/);
    fetchRoom.mockResolvedValueOnce(
      Response.json({ ...repeat, participants: [repeat.participants[0]] })
    );
    await expect(refresh()).rejects.toThrow(/refresh/);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('reveals only whether a completed result belongs to the current viewer', async () => {
  db.user.mockResolvedValue({ id: 'guest' });
  db.findUnique.mockResolvedValue({ ...build, status: 'completed' });
  db.cards.mockResolvedValue(buildCards);
  db.findGame.mockResolvedValueOnce({ id: 'private-game' }).mockResolvedValue(null);
  const summary = await (await readRoom('view=lobby')).json();
  expect(summary.hasResult).toBe(true);
  expect(JSON.stringify(summary)).not.toContain('private-game');
  expect(db.findGame).toHaveBeenCalledWith({
    where: { sessionId: room.id, players: { some: { userId: 'guest' } } },
    select: { id: true },
  });
  const builder = await (await readRoom('view=builder')).json();
  expect(builder).toMatchObject({ hasResult: false, signatures: [], kitVersion: null });
});

it('updates only the draft setup, not a competing change of phase', async () => {
  db.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
  expect((await PATCH(context('PATCH', settings))).status).toBe(409);
  expect(db.notify).not.toHaveBeenCalled();
  expect(
    (
      await PATCH(
        context('PATCH', { ...settings, collectionMode: 'single', collectionOwnerId: 'guest' })
      )
    ).status
  ).toBe(200);
  expect(db.updateMany).toHaveBeenLastCalledWith({
    where: { id: 'lobby', hostId: 'host', status: 'draft' },
    data: expect.objectContaining({ collectionOwnerId: 'guest' }),
  });
});

it('reserves only one seat per player and rejects late or full joins', async () => {
  db.findUniqueOrThrow.mockResolvedValue({
    ...room,
    participants: [...participants, { userId: '3' }, { userId: '4' }],
  });
  expect(await joinSession('ABC123', 'host')).toBe('member');
  expect(await joinSession('ABC123', '5')).toBe('full');
  db.findUniqueOrThrow.mockResolvedValue({ ...room, status: 'building' });
  expect(await joinSession('ABC123', '5')).toBe('closed');
  db.findUniqueOrThrow.mockResolvedValue({ ...room, status: 'completed' });
  expect(await joinSession('ABC123', '5')).toBe('closed');
  db.lock.mockResolvedValueOnce([]);
  expect(await joinSession('BAD123', '5')).toBe('missing');
  expect(db.insert).not.toHaveBeenCalled();
  db.findUniqueOrThrow.mockResolvedValue({ ...room, participants: [participants[1]] });
  expect((await join(context('POST'))).status).toBe(200);
  expect(db.insert).toHaveBeenCalledWith({ data: { sessionId: 'lobby', userId: 'host' } });
  expect(db.notify).toHaveBeenCalledWith('ABC123', 'join');
});

it('keeps host-managed seats within the roster limit without duplicating the collection', async () => {
  const add = () => manageSeat(context('POST', { action: 'add', name: '  Sam ' }));
  db.user.mockResolvedValueOnce({ id: 'guest' });
  expect((await add()).status).toBe(403);
  expect((await add()).status).toBe(200);
  expect(db.insert).toHaveBeenCalledWith({
    data: { sessionId: 'lobby', userId: 'host', managedName: 'Sam' },
  });
  const managed = { ...participants[0], id: 'second', managedName: 'Sam' };
  const roster = [...participants, managed, { ...managed, id: 'third', managedName: 'Alex' }];
  db.findUnique.mockResolvedValue({ ...room, participants: roster, collectionMode: 'duplicates' });
  expect((await add()).status).toBe(409);
  const snap = await (await GET(context('GET'))).json();
  expect(snap.productCounts).toEqual({ core: 2, angel: 2, jj: 1 });
  expect(snap.participants[2]).toMatchObject({
    userId: 'seat:second',
    userName: 'Sam',
    managed: true,
  });
  expect((await manageSeat(context('POST', { action: 'remove', seatId: 'guest' }))).status).toBe(
    409
  );
  expect((await manageSeat(context('POST', { action: 'remove', seatId: 'second' }))).status).toBe(
    200
  );
  expect(db.removeSeat).toHaveBeenCalledWith({ where: { id: 'second' } });
});

it('targets managed picks, imports and saves by seat and never defaults stale seat links to the host', async () => {
  const seat = { ...participants[0], id: 'managed', managedName: 'Sam' };
  const host = build.participants[0];
  db.findUnique.mockResolvedValue({ ...room, status: 'drafting', participants: [host, seat] });
  const change = (heroCardId: string) =>
    pick(context('PATCH', { seatId: seat.id, heroCardId, aspects: ['Justice'], isLocked: true }));
  expect((await change('host')).status).toBe(409);
  db.hero.mockResolvedValue({ id: 'guest', isMultiAspect: false });
  expect((await change('guest')).status).toBe(200);
  expect(db.pick.mock.lastCall?.[0].where).toEqual({ id: seat.id });
  const locked = {
    ...build.participants[1],
    ...seat,
    isLocked: true,
    heroCardId: 'guest',
    aspects: ['Justice'],
  };
  db.findUnique.mockResolvedValue({ ...build, participants: [host, locked] });
  db.cards.mockResolvedValue(buildCards);
  db.catalog.mockResolvedValue(importCatalog());
  db.createDeck.mockResolvedValue({ id: 'new', updatedAt: new Date() });
  const input = { ...draft, seatId: seat.id, heroCardId: 'guest' };
  const save = () => saveDeck(context('POST', input));
  const apply = (heroCardId: string) =>
    applyImport(
      context('POST', {
        mode: 'copy',
        sessionCode: 'ABC123',
        seatId: seat.id,
        deck: { ...draft, heroCardId, cards: [], sideboard: [] },
      })
    );
  expect((await apply('host')).status).toBe(409);
  expect((await apply('guest')).status).toBe(201);
  expect(db.pick.mock.lastCall?.[0].where).toEqual({ id: seat.id });
  expect((await save()).status).toBe(201);
  expect(db.pick.mock.lastCall?.[0].where).toEqual({ id: seat.id });
  db.findUnique.mockResolvedValue({
    ...build,
    participants: [host, { ...locked, requestedById: 'friend' }],
  });
  expect((await apply('other')).status).toBe(201);
  expect(db.pick.mock.lastCall?.[0].data).toMatchObject({
    heroCardId: 'other',
    requestedById: null,
  });
  db.findUnique.mockResolvedValue({
    ...build,
    participants: [host, { ...locked, managedName: null, userId: 'friend' }],
  });
  expect((await save()).status).toBe(403);
  expect((await apply('guest')).status).toBe(403);
});

it('hands off only a private main deck after explicit host approval, even at a full table', async () => {
  const updatedAt = new Date();
  const seat = {
    ...build.participants[1],
    id: 'managed',
    managedName: 'Sam',
    userId: 'host',
    deckId: 'original',
    deck: {
      ...draft,
      id: 'original',
      heroCardId: 'guest',
      userId: 'host',
      updatedAt,
      description: 'private',
    },
  };
  const table = {
    ...build,
    participants: [
      build.participants[0],
      seat,
      { ...participants[1], userId: 'third' },
      { ...participants[1], userId: 'fourth' },
    ],
  };
  db.cards.mockResolvedValue(buildCards);
  db.findUnique.mockResolvedValue(table);
  db.findUniqueOrThrow.mockResolvedValue(table);
  const act = (action: string, extra = {}) =>
    manageSeat(context('POST', { action, seatId: seat.id, ...extra }));
  db.user.mockResolvedValue({ id: 'friend' });
  const options = await (await join(context('POST'))).json();
  expect(options).toEqual({
    seats: [{ id: 'managed', name: 'Sam', hero: 'guest', heroId: 'guest', pending: false }],
  });
  expect((await act('request', { heroId: 'stale' })).status).toBe(409);
  expect(db.pick).not.toHaveBeenCalled();
  expect((await act('request', { heroId: 'guest' })).status).toBe(200);
  expect(db.pick.mock.lastCall?.[0].data).toEqual({ requestedById: 'friend' });
  expect((await GET(context('GET'))).status).toBe(403);
  db.findUnique.mockResolvedValue({
    ...table,
    participants: [
      table.participants[0],
      { ...seat, requestedById: 'friend', requestedBy: { id: 'friend', name: 'Kim' } },
      ...table.participants.slice(2),
    ],
  });
  const consent = { deckId: 'original', version: updatedAt.toISOString(), requester: 'friend' };
  expect((await act('approve', consent)).status).toBe(403);
  db.user.mockResolvedValue({ id: 'third' });
  const other = await (await GET(context('GET'))).json();
  expect(other.participants[1].request).toBeNull();
  expect((await act('request', { heroId: 'guest' })).status).toBe(409);
  db.user.mockResolvedValue({ id: 'host' });
  const preview = await (await GET(context('GET'))).json();
  expect(preview.participants[1].request).toMatchObject({ id: 'friend', name: 'Kim' });
  expect(preview.progress[0].userId).toBe('seat:managed');
  expect((await act('approve', { ...consent, version: 'stale' })).status).toBe(409);
  expect((await act('approve', { ...consent, requester: 'changed' })).status).toBe(409);
  expect(db.createDeck).not.toHaveBeenCalled();
  db.createDeck.mockResolvedValue({ id: 'copy' });
  expect((await act('approve', consent)).status).toBe(200);
  expect(db.createDeck.mock.calls[0][0].data).toMatchObject({
    userId: 'friend',
    isPublic: false,
    sideboard: [],
    description: null,
    heroCardId: 'guest',
  });
  expect(db.pick.mock.lastCall?.[0].data).toEqual({
    userId: 'friend',
    managedName: null,
    requestedById: null,
    deckId: 'copy',
  });
  expect(db.updateDeck).not.toHaveBeenCalled();
});

it('allows protecting only the current player’s saved main deck cards', async () => {
  const updatedAt = new Date();
  const current = { ...build.participants[0], deck: { ...draft, userId: 'host', updatedAt } };
  db.findUnique.mockResolvedValue({ ...build, participants: [current] });
  const reserve = (reserved: string[], version = updatedAt.toISOString()) =>
    manageSeat(context('POST', { action: 'reserve', reserved, version }));
  expect((await reserve(['card1'])).status).toBe(400);
  expect((await reserve(['reprint2'], 'old')).status).toBe(409);
  expect((await reserve(['reprint2'])).status).toBe(200);
  expect(db.pick.mock.lastCall?.[0]).toEqual({
    where: { id: 'host' },
    data: { reserved: ['reprint2'] },
  });
  db.user.mockResolvedValue({ id: 'guest' });
  expect((await reserve([])).status).toBe(403);
});

it('allows tentative overlap and unowned heroes, but honors the first confirmed lock', async () => {
  const hero = { id: '06001a', isMultiAspect: false };
  const choice = { heroCardId: hero.id, aspects: ['Justice'] };
  const guest = { ...participants[1], ...choice };
  const session = { ...room, status: 'drafting' };
  db.hero.mockResolvedValue(hero);
  db.findUnique.mockResolvedValue({ ...session, participants: [participants[0], guest] });
  expect((await pick(context('PATCH', choice))).status).toBe(200);
  expect((await pick(context('PATCH', { ...choice, isLocked: true }))).status).toBe(200);
  expect(db.pick).toHaveBeenLastCalledWith({
    where: { id: 'host' },
    data: expect.objectContaining({ ...choice, isLocked: true }),
  });
  expect(db.notify).toHaveBeenLastCalledWith('ABC123', 'lock');
  db.findUnique.mockResolvedValue({
    ...session,
    participants: [{ ...participants[0], ...choice, isLocked: true }, guest],
  });
  db.user.mockResolvedValue({ id: 'guest' });
  expect((await pick(context('PATCH', { ...choice, isLocked: true }))).status).toBe(409);
  expect(db.pick).toHaveBeenCalledTimes(2);
});

it('rejects invalid aspects, out-of-phase picks, incomplete locks and edits after lock-in', async () => {
  const choice = { heroCardId: '04031a', aspects: ['Protection'] };
  db.hero.mockResolvedValue({ id: choice.heroCardId, isMultiAspect: true });
  expect((await pick(context('PATCH', choice))).status).toBe(409);
  db.findUnique.mockResolvedValue({ ...room, status: 'drafting' });
  for (const body of [
    { isLocked: true },
    { ...choice, isLocked: true },
    { ...choice, aspects: ['Justice', 'Justice'] },
    { ...choice, aspects: ['Basic'] },
    { ...choice, aspects: ['Pool'] },
    { isLocked: false },
  ]) {
    expect((await pick(context('PATCH', body))).status).toBe(400);
  }
  db.findUnique.mockResolvedValue({
    ...room,
    status: 'drafting',
    participants: [{ ...participants[0], isLocked: true }],
  });
  expect((await pick(context('PATCH', choice))).status).toBe(409);
  expect(db.pick).not.toHaveBeenCalled();
  expect(db.notify).not.toHaveBeenCalled();
});

it('respects hero-specific aspect counts and shared Pool availability', () => {
  const two = { id: '04031a', isMultiAspect: true };
  const four = { id: '21031a', isMultiAspect: true };
  expect(pickError(two, ['Justice', 'Pool'], true, new Set(['deadpool']))).toBeNull();
  expect(pickError(two, ['Justice', 'Pool'], true, new Set(['core']))).toMatch(/available/);
  expect(pickError(four, ['Protection', 'Justice'], true, new Set())).toMatch(/4 aspects/);
  expect(
    pickError(four, ['Protection', 'Justice', 'Leadership', 'Aggression'], true, new Set())
  ).toBeNull();
});

it('requires the host and fully locked distinct picks before building, allowing shared aspects', async () => {
  const change = (status: string) => transition(context('PATCH', { status }));
  db.user.mockResolvedValue({ id: 'guest' });
  expect((await change('drafting')).status).toBe(403);
  db.user.mockResolvedValue({ id: 'host' });
  expect((await change('building')).status).toBe(400);
  expect((await change('drafting')).status).toBe(200);
  db.findUnique.mockResolvedValue({ ...room, status: 'drafting' });
  expect((await change('building')).status).toBe(400);
  const locked = participants.map((p) => ({
    ...p,
    heroCardId: 'a',
    heroCard: { id: 'a', isMultiAspect: false },
    isLocked: true,
    aspects: ['Justice'],
  }));
  db.findUnique.mockResolvedValue({ ...room, status: 'drafting', participants: locked });
  expect((await change('building')).status).toBe(400);
  const second = { ...locked[1], heroCardId: 'b', heroCard: { id: 'b', isMultiAspect: false } };
  db.findUnique.mockResolvedValue({
    ...room,
    status: 'drafting',
    participants: [locked[0], second],
  });
  expect((await change('building')).status).toBe(200);
  expect(db.update).toHaveBeenCalledTimes(2);
  expect(db.notify).toHaveBeenLastCalledWith('ABC123', 'phase');
});

it('previews only an owned deck without saving or exposing strategy fields', async () => {
  db.catalog.mockResolvedValue(importCatalog());
  const preview = () => previewImport(context('POST', { sourceDeckId: 'source', preview: true }));
  db.findDeck
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ ...draft, description: 'Private notes' });
  expect((await preview()).status).toBe(404);
  expect(db.findDeck).toHaveBeenCalledWith(
    expect.objectContaining({ where: { id: 'source', userId: 'host' } })
  );
  const result = await (await preview()).json();
  expect(result).toMatchObject({
    heroCardId: 'host',
    aspects: ['Justice'],
    totalCards: 40,
    sideboard: draft.sideboard,
  });
  expect(result).not.toHaveProperty('description');
  expect(db.createDeck).not.toHaveBeenCalled();
  expect(db.pick).not.toHaveBeenCalled();
});

it('checks the live roster before creating a private copy and switching the locked pick together', async () => {
  db.catalog.mockResolvedValue(importCatalog());
  db.hero.mockResolvedValue({ id: 'other' });
  db.createDeck.mockResolvedValue({ id: 'copy', updatedAt: new Date() });
  db.findUnique.mockResolvedValue(build);
  const apply = (heroCardId: string, aspects = ['Aggression']) =>
    applyImport(
      context('POST', {
        mode: 'copy',
        sessionCode: 'ABC123',
        deck: { ...draft, heroCardId, aspects, cards: [], sideboard: [], isPublic: true },
      })
    );
  expect((await apply('guest')).status).toBe(409);
  expect((await apply('other', ['Pool'])).status).toBe(400);
  db.findUnique.mockResolvedValueOnce({ ...build, status: 'completed' });
  expect((await apply('other')).status).toBe(409);
  expect(db.createDeck).not.toHaveBeenCalled();
  expect(db.pick).not.toHaveBeenCalled();
  expect((await apply('other')).status).toBe(201);
  expect(db.createDeck.mock.calls[0][0].data).toMatchObject({ userId: 'host', isPublic: false });
  expect(db.pick).toHaveBeenCalledWith({
    where: { id: 'host' },
    data: { heroCardId: 'other', aspects: ['Aggression'], deckId: 'copy' },
  });
  expect(db.notify).toHaveBeenCalledWith('ABC123', 'pick');
});

it('switches a session hero in place and never falls back to a copy on a stale revision', async () => {
  const updatedAt = new Date();
  const version = updatedAt.toISOString();
  const player = { ...build.participants[0], deckId: 'mine', deck: { id: 'mine', updatedAt } };
  db.findUnique.mockResolvedValue({ ...build, participants: [player, build.participants[1]] });
  db.catalog.mockResolvedValue(importCatalog());
  db.hero.mockResolvedValue({ id: 'other' });
  const change = {
    mode: 'switch',
    sessionCode: 'ABC123',
    currentId: 'mine',
    version,
    guide: { description: 'Keep my notes', strategy: {} },
    deck: { ...draft, heroCardId: 'other' },
  };
  db.updateDeck.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'mine', updatedAt }]);
  expect((await applyImport(context('POST', change))).status).toBe(409);
  expect(db.pick).not.toHaveBeenCalled();
  const response = await applyImport(context('POST', change));
  expect(await response.json()).toEqual({ deckId: 'mine', version });
  expect(db.updateDeck.mock.calls[1][0]).toMatchObject({
    where: { id: 'mine', userId: 'host', updatedAt },
    data: { heroCardId: 'other', description: 'Keep my notes', aspects: ['Justice'] },
  });
  expect(db.pick).toHaveBeenCalledWith({
    where: { id: 'host' },
    data: { heroCardId: 'other', aspects: ['Justice'], deckId: 'mine' },
  });
  expect(db.createDeck).not.toHaveBeenCalled();
});

it('limits replacement to the current owned revision and hero, preserving metadata and the source', async () => {
  db.catalog.mockResolvedValue(importCatalog());
  db.hero.mockResolvedValue({ id: 'host' });
  const version = new Date().toISOString();
  const replace = (sourceDeckId: string) =>
    applyImport(
      context('POST', { mode: 'replace', currentId: 'target', sourceDeckId, deck: draft, version })
    );
  expect((await replace('target')).status).toBe(400);
  expect(db.replace).not.toHaveBeenCalled();
  db.replace
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ id: 'target', updatedAt: new Date() }]);
  expect((await replace('source')).status).toBe(409);
  expect((await replace('source')).status).toBe(200);
  expect(db.replace.mock.calls[1][0].where).toEqual({
    id: 'target',
    userId: 'host',
    heroCardId: 'host',
    updatedAt: new Date(version),
    sessionParticipants: {
      none: {
        isLocked: true,
        OR: [{ heroCardId: { not: 'host' } }, { NOT: { aspects: { hasEvery: ['Justice'] } } }],
      },
    },
  });
  expect(Object.keys(db.replace.mock.calls[1][0].data).sort()).toEqual([
    'aspects',
    'cards',
    'sideboard',
  ]);
  expect(db.createDeck).not.toHaveBeenCalled();
});

it('rejects an old editor revision and returns the saved version for the next operation', async () => {
  const updatedAt = new Date('2026-12-19T10:00:00Z');
  const next = new Date('2026-12-19T10:01:00Z');
  db.findDeck.mockResolvedValue({ ...draft, id: 'mine', userId: 'host', updatedAt });
  db.catalog.mockResolvedValue(importCatalog());
  const submit = (version: string) => {
    const ctx = context('PUT', { ...draft, version });
    ctx.params.id = 'mine';
    return editDeck(ctx);
  };
  expect((await submit(new Date(0).toISOString())).status).toBe(409);
  expect(db.replace).not.toHaveBeenCalled();
  db.replace.mockResolvedValueOnce([]).mockResolvedValueOnce([{ updatedAt: next }]);
  expect((await submit(updatedAt.toISOString())).status).toBe(409);
  const result = await submit(updatedAt.toISOString());
  expect(result.status).toBe(204);
  expect(result.headers.get('X-Deck-Version')).toBe(next.toISOString());
});

it('creates a private deck for the locked seat and rejects stale or competing saves', async () => {
  const save = (body: unknown) => saveDeck(context('POST', body));
  const saved = { id: 'mine', updatedAt: new Date() };
  db.findUnique.mockResolvedValue(build);
  db.cards.mockResolvedValue(buildCards);
  db.createDeck.mockResolvedValue(saved);
  const result = await save({ ...draft, isPublic: true });
  expect(result.status).toBe(201);
  const version = saved.updatedAt.toISOString();
  expect(await result.json()).toEqual({ deckId: 'mine', version });
  expect(db.createDeck.mock.calls[0][0].data).toMatchObject({
    userId: 'host',
    isPublic: false,
    heroCardId: 'host',
    aspects: ['Justice'],
    cards: expect.arrayContaining([{ cardId: 'card0', quantity: 1 }]),
    sideboard: draft.sideboard,
  });
  expect(db.pick).toHaveBeenCalledWith({ where: { id: 'host' }, data: { deckId: 'mine' } });
  expect(db.notify).toHaveBeenCalledWith('ABC123', 'pick');
  const player = {
    ...build.participants[0],
    deckId: saved.id,
    deck: { ...draft, ...saved, userId: 'host' },
  };
  db.findUnique.mockResolvedValue({ ...build, participants: [player] });
  expect((await save(draft)).status).toBe(409);
  expect(db.createDeck).toHaveBeenCalledTimes(1);
  expect(db.updateDeck).not.toHaveBeenCalled();
  db.updateDeck.mockResolvedValue([saved]);
  expect((await save({ ...draft, deckId: saved.id, version })).status).toBe(200);
  expect(db.updateDeck.mock.calls[0][0].where).toEqual({ ...saved, userId: 'host' });
  expect(db.updateDeck.mock.calls[0][0].data.isPublic).toBeUndefined();
});

it('rejects session saves from outsiders, closed or unlocked seats, changed picks and illegal cards', async () => {
  const save = (patch = {}) => saveDeck(context('POST', { ...draft, ...patch }));
  db.findUnique.mockResolvedValue(build);
  db.cards.mockResolvedValue(buildCards);
  db.user.mockResolvedValueOnce({ id: 'other' });
  expect((await save()).status).toBe(403);
  db.findUnique.mockResolvedValueOnce({ ...build, status: 'completed' });
  expect((await save()).status).toBe(409);
  db.findUnique.mockResolvedValueOnce({
    ...build,
    participants: [{ ...build.participants[0], isLocked: false }],
  });
  expect((await save()).status).toBe(409);
  expect((await save({ heroCardId: 'guest' })).status).toBe(400);
  expect((await save({ aspects: ['Aggression'] })).status).toBe(400);
  expect((await save({ cards: [{ cardId: 'card0', quantity: 2 }] })).status).toBe(400);
  expect((await pick(context('PATCH', { deckId: 'other' }))).status).toBe(409);
  expect(db.createDeck).not.toHaveBeenCalled();
  expect(db.updateDeck).not.toHaveBeenCalled();
  expect(db.notify).not.toHaveBeenCalled();
});

it('revalidates every saved deck before completion without blocking shared-card conflicts', async () => {
  const finish = () => transition(context('PATCH', { status: 'completed' }));
  const players = build.participants.map((p) => ({
    ...p,
    deckId: p.id,
    deck: { ...draft, id: p.id, userId: p.id, heroCardId: p.id, updatedAt: new Date() },
  }));
  db.cards.mockResolvedValue(buildCards);
  db.findUnique.mockResolvedValue(build);
  expect((await finish()).status).toBe(409);
  for (const changes of [
    { cards: [] },
    { aspects: ['Aggression'] },
    { userId: 'host' },
    { cards: 'broken' },
  ]) {
    db.findUnique.mockResolvedValue({
      ...build,
      participants: [players[0], { ...players[1], deck: { ...players[1].deck, ...changes } }],
    });
    expect((await finish()).status).toBe(409);
  }
  expect(db.update).not.toHaveBeenCalled();
  db.findUnique.mockResolvedValue({ ...build, participants: players });
  const snapshot = await (await GET(context('GET'))).json();
  expect(snapshot.progress[1]).toMatchObject({
    totalCards: 40,
    legal: true,
    uniqueNames: ['Card 0'],
  });
  expect(snapshot.conflicts).toContainEqual(expect.stringContaining('Card 0: unique title'));
  expect(JSON.stringify(snapshot)).not.toContain('sideboard');
  const revisions = players.map(({ deck }) => ({ id: deck.id, updatedAt: deck.updatedAt }));
  db.lock
    .mockResolvedValueOnce([{ id: room.id }])
    .mockResolvedValueOnce([revisions[0], { ...revisions[1], updatedAt: new Date(0) }]);
  expect((await finish()).status).toBe(409);
  expect(db.update).not.toHaveBeenCalled();
  db.lock.mockResolvedValueOnce([{ id: room.id }]).mockResolvedValueOnce(revisions);
  expect((await finish()).status).toBe(200);
  expect(db.update).toHaveBeenCalledWith({ where: { id: 'lobby' }, data: { status: 'completed' } });
});

it('combines reprints across owners and distinguishes unique conflicts from shortages', () => {
  const card = {
    id: 'original',
    allIds: ['original', 'reprint'],
    isUnique: true,
    name: 'Ally',
    packQuantities: { core: 1, angel: 1 },
  };
  const team = [
    { cards: [{ cardId: 'reprint', quantity: 1 }], name: 'Sam', uniqueNames: ['Ally'] },
  ];
  const lookup = new Map([[card.id, card]]);
  const mine = [{ cardId: card.id, quantity: 1 }];
  const available = teamAvailability([card], { core: 2, angel: 1 }, team);
  expect(available.get(card.id)).toMatchObject({ copies: 3, remaining: 2 });
  expect(teamWarnings(mine, lookup, available).map((w) => w.code)).toEqual(['TEAM_UNIQUE']);
  const scarce = teamAvailability([card], { core: 1 }, team);
  expect(teamWarnings(mine, lookup, scarce)).toMatchObject([
    { code: 'TEAM_UNIQUE', message: expect.stringMatching(/Sam.*2 needed, 1 available/) },
  ]);
  const basic = teamAvailability([{ ...card, isUnique: false }], { core: 1 }, team);
  expect(teamWarnings(mine, lookup, basic)).toMatchObject([{ code: 'OVER_OWNED' }]);
  expect(teamWarnings([], lookup, scarce)).toEqual([]);
});

it('warns the owner of a unique signature card without counting it against shared copies', () => {
  const signature = {
    id: 'kit',
    allIds: ['kit'],
    name: 'Black Cat',
    isUnique: true,
    packQuantities: {},
  };
  const team = [
    { name: 'Sam', cards: [{ cardId: 'ally', quantity: 1 }], uniqueNames: ['Black Cat'] },
  ];
  const supply = teamAvailability([signature], {}, team);
  expect(teamWarnings([], new Map(), supply, [signature])).toMatchObject([
    { cardId: 'kit', code: 'TEAM_UNIQUE', message: expect.stringContaining('Sam') },
  ]);
  expect(teamWarnings([], new Map(), teamAvailability([signature], {}, []), [signature])).toEqual(
    []
  );
});

it('sums reprints per pack and per owner, excluding paused collections', () => {
  const card = { packQuantities: { core: 1, angel: 2, jj: 3 } };
  const shared = computeSessionCollection({ ...room, collectionMode: 'duplicates' });
  expect(shared.productCounts).toEqual({ core: 2, angel: 2, jj: 1 });
  expect(sharedCopies(card, shared.productCounts)).toBe(9);
  const single = computeSessionCollection({
    ...room,
    collectionMode: 'single',
    collectionOwnerId: 'host',
  });
  expect(single.productCounts).toEqual({ core: 1, angel: 1 });
  const paused = computeSessionCollection({
    ...room,
    collectionMode: 'combined',
    participants: participants.map((p) => ({
      ...p,
      user: { ...p.user, collectionTracking: false },
    })),
  });
  expect(paused.productCounts).toEqual({ core: 1 });
});

it('does not treat a sign-in redirect or an unrelated room as a confirmed join', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 302 }))
      .mockResolvedValueOnce(Response.json({ inviteCode: '123456' }))
  );
  try {
    await expect(joinLobby('ABC123')).rejects.toMatchObject({ status: 401 });
    await expect(joinLobby('ABC123')).rejects.toThrow(/not confirmed/);
  } finally {
    vi.unstubAllGlobals();
  }
});
