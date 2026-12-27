import { beforeEach, expect, it, vi } from 'vitest';

import { draftAction, joinLobby, prepareSession, readLobby } from '@/components/sessions/requests';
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
import { computeSessionCollection, getSessionByCode, lobbySnapshot } from '@/lib/sessions';
import { GET as allImportOptions, POST as applyImport } from '@/routes/api/builder/import/+server';
import { PUT as editDeck } from '@/routes/api/decks/[id]/+server';
import { POST as previewImport } from '@/routes/api/decks/import/+server';
import { DELETE, GET, PATCH } from '@/routes/api/sessions/[code]/+server';
import { POST as join } from '@/routes/api/sessions/[code]/join/+server';
import { PATCH as pick } from '@/routes/api/sessions/[code]/participant/+server';
import { POST as saveDeck } from '@/routes/api/sessions/[code]/save-deck/+server';
import { POST as manageSeat } from '@/routes/api/sessions/[code]/seats/+server';
import { PATCH as transition } from '@/routes/api/sessions/[code]/status/+server';
import { POST as create } from '@/routes/api/sessions/+server';
import { createRequestEvent } from '@/test/requestEvent';

import type { GamePick } from '@/lib/games';

const db = vi.hoisted(() => ({
  cards: vi.fn(),
  catalog: vi.fn(),
  create: vi.fn(),
  decks: vi.fn(),
  findDeck: vi.fn(),
  hasResult: vi.fn(),
  hero: vi.fn(),
  host: vi.fn(),
  join: vi.fn(),
  notify: vi.fn(),
  pick: vi.fn(),
  replace: vi.fn(),
  save: vi.fn(),
  seat: vi.fn(),
  session: vi.fn(),
  user: vi.fn(),
}));
vi.mock('@/lib/auth', () => ({ requireAuth: db.user }));
vi.mock('@/lib/db', () => {
  const calls = {
    mc_decks: db.decks,
    mc_owned_deck: db.findDeck,
    mc_save_deck: db.replace,
    mc_session: db.session,
    mc_session_create: db.create,
    mc_session_has_result: db.hasResult,
    mc_session_hero: db.hero,
    mc_session_host: db.host,
    mc_session_join: db.join,
    mc_session_pick: db.pick,
    mc_session_save: db.save,
    mc_session_seat: db.seat,
  };
  return { rpc: (name: keyof typeof calls, args: unknown) => calls[name](args) };
});
vi.mock('@/lib/realtime', () => ({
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
  joinedAt: new Date().toISOString(),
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
  createdAt: '2026-11-10T10:00:00.000Z',
  hostId: 'host',
  id: 'lobby',
  inviteCode: 'ABC123',
  participants,
  revision: ['lobby', '2026-11-10T10:00:00.000'],
  status: 'draft',
  updatedAt: '2026-11-10T10:00:00.000Z',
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
  return createRequestEvent({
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
  db.session.mockResolvedValue(room);
  db.host.mockResolvedValue(true);
  db.pick.mockResolvedValue(200);
  db.seat.mockResolvedValue(true);
});

it('starts or resumes a campaign in session setup without exposing its ID or changing the villain', async () => {
  const newCampaign = { name: '', packCode: 'core', route: ['klaw'] };
  db.create.mockResolvedValue({ id: 'lobby', inviteCode: 'ABC123' });
  expect((await create(context('POST', { ...settings, newCampaign }))).status).toBe(201);
  expect(db.create.mock.calls[0][0].p_plan.scenarios).toEqual(['rhino', 'klaw', 'ultron']);
  db.create.mockResolvedValueOnce({ error: 404 }).mockResolvedValueOnce({ error: 409 });
  const resume = { ...settings, campaignId: 'run' };
  expect((await create(context('POST', resume))).status).toBe(404);
  expect((await create(context('POST', resume))).status).toBe(409);
  expect((await create(context('POST', { ...resume, villainSetCode: 'klaw' }))).status).toBe(201);
  expect(db.create.mock.lastCall?.[0]).toMatchObject({ p_campaign: 'run', p_host: 'host' });
  db.session.mockResolvedValue({ ...room, campaignId: 'run', villainSetCode: 'klaw' });
  expect((await PATCH(context('PATCH', settings))).status).toBe(409);
  db.user.mockResolvedValue({ id: 'guest' });
  const response = await GET(context('GET'));
  expect(await response.json()).not.toHaveProperty('campaignId');
});

it('creates a session with the first scenario of a custom campaign, not an unrelated villain', async () => {
  const newCampaign = { name: 'Custom', packCode: 'custom', route: ['klaw', 'rhino'] };
  expect((await create(context('POST', { ...settings, newCampaign }))).status).toBe(400);
  expect(db.create).not.toHaveBeenCalled();
  db.create.mockResolvedValueOnce({ id: 'lobby', inviteCode: 'ABC123' });
  const response = await create(
    context('POST', { ...settings, villainSetCode: 'klaw', newCampaign })
  );
  expect(response.status).toBe(201);
  expect(db.create.mock.lastCall?.[0].p_plan).toMatchObject({ scenarios: ['klaw', 'rhino'] });
});

it('uses the selected custom opener’s encounter rules when starting a campaign draft', async () => {
  const newCampaign = { name: 'My order', packCode: 'custom', route: ['kingpin', 'rhino'] };
  db.create.mockResolvedValue({ id: 'lobby', inviteCode: 'ABC123' });
  const start = { newCampaign, useCampaignDefaults: true };
  const response = await create(context('POST', start));
  expect(response.status).toBe(201);
  expect(db.create.mock.lastCall?.[0]).toMatchObject({
    p_settings: { villainSetCode: 'kingpin', modularSetCodes: [], collectionMode: 'combined' },
    p_plan: { name: 'My order', scenarios: ['kingpin', 'rhino'] },
  });
  expect((await create(context('POST', { ...start, villainSetCode: 'rhino' }))).status).toBe(400);
  expect(db.create).toHaveBeenCalledTimes(1);
});

it('opens a solo builder only after the draft, host pick and build transition are confirmed', async () => {
  const calls: [string, unknown][] = [];
  vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    calls.push([path, body]);
    return Response.json(body.status === 'building' ? { ok: true, soloBuild: true } : { ok: true });
  });
  try {
    const pick = {
      heroCardId: 'host',
      aspects: ['Justice'] satisfies GamePick['aspects'],
      deckId: 'mine',
      deckVersion: 'v1',
    };
    const path = await prepareSession('ABC123', { pick, invite: false, seats: [] });
    expect(path).toBe('/build?session=ABC123');
    expect(calls).toEqual([
      ['/api/sessions/ABC123/status', { status: 'drafting' }],
      ['/api/sessions/ABC123/participant', { ...pick, isLocked: true }],
      ['/api/sessions/ABC123/status', { status: 'building' }],
    ]);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('opens the editor only for a confirmed one-seat draft, not a shared table or a reopen', async () => {
  const [host, second] = build.participants;
  const solo = { ...build, status: 'drafting', participants: [host] };
  const start = () => draftAction(room.inviteCode, { status: 'building' });
  vi.stubGlobal('fetch', (_path: string, init: RequestInit) =>
    transition(context('PATCH', JSON.parse(String(init.body))))
  );
  try {
    db.session.mockResolvedValue(solo);
    db.host.mockResolvedValueOnce(false);
    await expect(start()).rejects.toMatchObject({ status: 409 });
    await expect(start()).resolves.toBe('/build?session=ABC123');
    db.session.mockResolvedValueOnce({ ...solo, status: 'completed' });
    await expect(start()).resolves.toBeUndefined();
    db.session.mockResolvedValueOnce({ ...build, status: 'drafting' });
    await expect(start()).resolves.toBeUndefined();
    db.session.mockResolvedValueOnce({
      ...solo,
      participants: [host, { ...second, userId: 'host', managedName: 'Sam' }],
    });
    await expect(start()).resolves.toBeUndefined();
  } finally {
    vi.unstubAllGlobals();
  }
});

it('keeps inviting and managed seats open for picks, and stops when a pick is rejected', async () => {
  const fetch = vi.fn(async (_path: string, _init: RequestInit) => Response.json({ ok: true }));
  vi.stubGlobal('fetch', fetch);
  try {
    const pick: GamePick = { heroCardId: 'host', aspects: ['Justice'] };
    await expect(prepareSession('ABC123', { invite: true, seats: [] })).resolves.toBe(
      '/sessions/ABC123'
    );
    expect(fetch).not.toHaveBeenCalled();
    await expect(prepareSession('ABC123', { invite: false, seats: ['Sam'], pick })).resolves.toBe(
      '/sessions/ABC123'
    );
    expect(fetch.mock.calls.map(([path]) => path)).toEqual([
      '/api/sessions/ABC123/seats',
      '/api/sessions/ABC123/status',
      '/api/sessions/ABC123/participant',
    ]);
    fetch.mockClear();
    fetch
      .mockResolvedValueOnce(Response.json({ ok: true }))
      .mockResolvedValueOnce(Response.json({ error: 'Hero taken.' }, { status: 409 }));
    await expect(prepareSession('ABC123', { invite: false, seats: [], pick })).rejects.toThrow(
      'Hero taken.'
    );
    expect(fetch).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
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
    .mockRejectedValueOnce(Object.assign(new Error('collision'), { code: '23505' }))
    .mockResolvedValueOnce({ id: 'lobby', inviteCode: 'ABC123' });
  const res = await create(context('POST', { ...settings, hostId: 'other' }));
  expect(res.status).toBe(201);
  expect(db.create).toHaveBeenCalledTimes(2);
  expect(db.create).toHaveBeenLastCalledWith(
    expect.objectContaining({
      p_host: 'host',
      p_code: expect.stringMatching(/^[A-F0-9]{6}$/),
      p_settings: expect.objectContaining({ name: 'Game night' }),
    })
  );
});

it('restricts reads to members, edits to the host and hides individual collections', async () => {
  db.user.mockResolvedValue({ id: 'outside' });
  expect((await GET(context('GET'))).status).toBe(403);
  db.user.mockResolvedValue({ id: 'guest' });
  expect((await PATCH(context('PATCH', settings))).status).toBe(403);
  expect((await DELETE(context('DELETE'))).status).toBe(403);
  expect(db.host).not.toHaveBeenCalled();
  const response = await GET(context('GET'));
  const body = await response.json();
  expect(body.productCounts).toEqual({ core: 1, angel: 1, jj: 1 });
  expect(JSON.stringify(body)).not.toContain('ownedPacks');
  expect(body).not.toHaveProperty('revision');
  expect(response.headers.get('Cache-Control')).toContain('no-store');
});

it('distinguishes opting into just Core from an unconfigured or paused solo collection', async () => {
  const host = build.participants[0];
  db.cards.mockResolvedValue(
    buildCards.map((card) => (card.id === 'card1' ? { ...card, packQuantities: { jj: 3 } } : card))
  );
  for (const { ownedPacks, collectionTracking, tracked } of [
    { ownedPacks: [], collectionTracking: true, tracked: false },
    { ownedPacks: ['jj'], collectionTracking: false, tracked: false },
    { ownedPacks: ['core'], collectionTracking: true, tracked: true },
  ]) {
    db.session.mockResolvedValue({
      ...build,
      participants: [
        {
          ...host,
          user: { ...host.user, ownedPacks, collectionTracking },
          deckId: 'saved',
          deck: { ...draft, userId: 'host', updatedAt: new Date() },
        },
      ],
    });
    for (const view of ['lobby', 'builder']) {
      const snapshot = await (await readRoom(`view=${view}`)).json();
      expect(snapshot).toMatchObject({ soloTracking: tracked, productCounts: { core: 1 } });
      expect(snapshot.conflicts).toEqual([]);
      expect(JSON.stringify(snapshot)).not.toContain('ownedPacks');
    }
    expect(await (await readRoom('')).json()).not.toHaveProperty('soloTracking');
  }
  db.session.mockResolvedValue(build);
  expect(await (await readRoom('view=builder')).json()).not.toHaveProperty('soloTracking');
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
  db.session.mockResolvedValue(table);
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
  const initial = await lobbySnapshot((await getSessionByCode(room.inviteCode))!, 'host', 'lobby');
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
  db.session.mockResolvedValue(build);
  const initial = await lobbySnapshot((await getSessionByCode(room.inviteCode))!, 'host');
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
  db.session.mockResolvedValue({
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
  db.session.mockResolvedValue({ ...build, status: 'completed' });
  db.cards.mockResolvedValue(buildCards);
  db.hasResult.mockResolvedValueOnce(true).mockResolvedValue(false);
  const summary = await (await readRoom('view=lobby')).json();
  expect(summary.hasResult).toBe(true);
  expect(summary).not.toHaveProperty('gameId');
  expect(db.hasResult).toHaveBeenCalledWith({ p_session: room.id, p_actor: 'guest' });
  const builder = await (await readRoom('view=builder')).json();
  expect(builder).toMatchObject({ hasResult: false, signatures: [], kitVersion: null });
});

it('updates only the draft setup, not a competing change of phase', async () => {
  db.host.mockResolvedValueOnce(false);
  expect((await PATCH(context('PATCH', settings))).status).toBe(409);
  expect(db.notify).not.toHaveBeenCalled();
  expect(
    (
      await PATCH(
        context('PATCH', { ...settings, collectionMode: 'single', collectionOwnerId: 'guest' })
      )
    ).status
  ).toBe(200);
  expect(db.host).toHaveBeenLastCalledWith({
    p_code: room.inviteCode,
    p_actor: 'host',
    p_revision: room.revision,
    p_action: 'settings',
    p_data: expect.objectContaining({ collectionOwnerId: 'guest' }),
  });
});

it('only announces a new seat after a confirmed join and rejects missing, late or full joins', async () => {
  db.join
    .mockResolvedValueOnce('missing')
    .mockResolvedValueOnce('full')
    .mockResolvedValueOnce('closed')
    .mockResolvedValueOnce('member')
    .mockResolvedValueOnce('joined');
  expect((await join(context('POST'))).status).toBe(404);
  expect((await join(context('POST'))).status).toBe(409);
  db.session.mockResolvedValueOnce({ ...room, status: 'completed' });
  expect((await join(context('POST'))).status).toBe(409);
  expect((await join(context('POST'))).status).toBe(200);
  expect(db.notify).not.toHaveBeenCalled();
  expect((await join(context('POST'))).status).toBe(200);
  expect(db.join).toHaveBeenCalledWith({ p_code: 'ABC123', p_actor: 'host' });
  expect(db.notify).toHaveBeenCalledWith(room.id, 'join');
});

it('keeps host-managed seats within the roster limit without duplicating the collection', async () => {
  const add = () => manageSeat(context('POST', { action: 'add', name: '  Sam ' }));
  db.user.mockResolvedValueOnce({ id: 'guest' });
  expect((await add()).status).toBe(403);
  expect((await add()).status).toBe(200);
  expect(db.seat).toHaveBeenCalledWith({
    p_code: room.inviteCode,
    p_revision: room.revision,
    p_actor: 'host',
    p_action: 'add',
    p_seat: null,
    p_data: { name: 'Sam' },
  });
  const managed = { ...participants[0], id: 'second', managedName: 'Sam' };
  const roster = [...participants, managed, { ...managed, id: 'third', managedName: 'Alex' }];
  db.session.mockResolvedValue({ ...room, participants: roster, collectionMode: 'duplicates' });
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
  expect(db.seat.mock.lastCall?.[0]).toMatchObject({ p_action: 'remove', p_seat: 'second' });
});

it('targets managed picks, imports and saves by seat and never defaults stale seat links to the host', async () => {
  const seat = { ...participants[0], id: 'managed', managedName: 'Sam' };
  const host = build.participants[0];
  db.session.mockResolvedValue({ ...room, status: 'drafting', participants: [host, seat] });
  const change = (heroCardId: string) =>
    pick(context('PATCH', { seatId: seat.id, heroCardId, aspects: ['Justice'], isLocked: true }));
  expect((await change('host')).status).toBe(409);
  db.hero.mockResolvedValue({ id: 'guest', isMultiAspect: false });
  expect((await change('guest')).status).toBe(200);
  expect(db.pick.mock.lastCall?.[0].p_seat).toBe(seat.id);
  const locked = {
    ...build.participants[1],
    ...seat,
    isLocked: true,
    heroCardId: 'guest',
    aspects: ['Justice'],
  };
  db.session.mockResolvedValue({ ...build, participants: [host, locked] });
  db.cards.mockResolvedValue(buildCards);
  db.catalog.mockResolvedValue(importCatalog());
  db.save.mockResolvedValue({ id: 'new', updatedAt: new Date().toISOString() });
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
  expect(db.save.mock.lastCall?.[0]).toMatchObject({ p_seat: seat.id, p_mode: 'copy' });
  expect((await save()).status).toBe(201);
  expect(db.save.mock.lastCall?.[0]).toMatchObject({ p_seat: seat.id, p_mode: 'save' });
  db.session.mockResolvedValue({
    ...build,
    participants: [host, { ...locked, requestedById: 'friend' }],
  });
  expect((await apply('other')).status).toBe(201);
  expect(db.save.mock.lastCall?.[0].p_data).toMatchObject({ heroCardId: 'other' });
  db.session.mockResolvedValue({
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
  db.session.mockResolvedValue(table);
  db.join.mockResolvedValue('closed');
  const act = (action: string, extra = {}) =>
    manageSeat(context('POST', { action, seatId: seat.id, ...extra }));
  db.user.mockResolvedValue({ id: 'friend' });
  const options = await (await join(context('POST'))).json();
  expect(options).toEqual({
    seats: [{ id: 'managed', name: 'Sam', hero: 'guest', heroId: 'guest', pending: false }],
  });
  expect((await act('request', { heroId: 'stale' })).status).toBe(409);
  expect(db.seat).not.toHaveBeenCalled();
  expect((await act('request', { heroId: 'guest' })).status).toBe(200);
  expect(db.seat.mock.lastCall?.[0]).toMatchObject({
    p_actor: 'friend',
    p_action: 'request',
    p_seat: seat.id,
  });
  expect((await GET(context('GET'))).status).toBe(403);
  db.session.mockResolvedValue({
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
  expect(db.seat).toHaveBeenCalledTimes(1);
  db.seat.mockResolvedValueOnce(false);
  expect((await act('approve', consent)).status).toBe(409);
  expect((await act('approve', consent)).status).toBe(200);
  expect(db.seat.mock.lastCall?.[0]).toEqual({
    p_action: 'approve',
    p_actor: 'host',
    p_revision: room.revision,
    p_code: room.inviteCode,
    p_seat: seat.id,
    p_data: { name: draft.name, cards: expect.arrayContaining([{ cardId: 'card0', quantity: 1 }]) },
  });
  expect(db.save).not.toHaveBeenCalled();
});

it('allows protecting only the current player’s saved main deck cards', async () => {
  const updatedAt = new Date();
  const current = { ...build.participants[0], deck: { ...draft, userId: 'host', updatedAt } };
  db.session.mockResolvedValue({ ...build, participants: [current] });
  const reserve = (reserved: string[], version = updatedAt.toISOString()) =>
    manageSeat(context('POST', { action: 'reserve', reserved, version }));
  expect((await reserve(['card1'])).status).toBe(400);
  expect((await reserve(['reprint2'], 'old')).status).toBe(409);
  expect((await reserve(['reprint2'])).status).toBe(200);
  expect(db.seat.mock.lastCall?.[0]).toMatchObject({
    p_seat: 'host',
    p_action: 'reserve',
    p_data: { reserved: ['reprint2'] },
  });
  db.user.mockResolvedValue({ id: 'guest' });
  expect((await reserve([])).status).toBe(403);
});

it('maps guarded deck-link failures without broadcasting an uncommitted pick', async () => {
  const link = () => pick(context('PATCH', { deckId: 'mine' }));
  for (const status of [400, 403, 404, 409]) {
    db.pick.mockResolvedValueOnce(status);
    expect((await link()).status).toBe(status);
  }
  expect(db.notify).not.toHaveBeenCalled();
  expect((await link()).status).toBe(200);
  expect(db.pick.mock.lastCall?.[0]).toMatchObject({
    p_actor: 'host',
    p_seat: 'host',
    p_data: { deckId: 'mine' },
  });
  expect(db.notify).toHaveBeenCalledWith(room.id, 'pick');
});

it('requires the selected saved deck to still match its owner, version, hero and aspects', async () => {
  const choice = {
    deckId: 'mine',
    deckVersion: 'v1',
    heroCardId: 'host',
    aspects: ['Justice'],
    isLocked: true,
  };
  const submit = () => pick(context('PATCH', choice));
  const deck = { id: 'mine', updatedAt: 'v1', heroCardId: 'host', aspects: ['Justice'] };
  db.session.mockResolvedValue({ ...room, status: 'drafting' });
  db.hero.mockResolvedValue({ id: 'host', isMultiAspect: false });
  db.findDeck
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ ...deck, updatedAt: 'v2' })
    .mockResolvedValueOnce({ ...deck, heroCardId: 'guest' })
    .mockResolvedValueOnce({ ...deck, aspects: ['Protection'] })
    .mockResolvedValueOnce(deck);
  expect((await submit()).status).toBe(404);
  expect(db.findDeck).toHaveBeenCalledWith({ p_owner: 'host', p_id: 'mine' });
  for (let i = 0; i < 3; i++) expect((await submit()).status).toBe(409);
  expect(db.pick).not.toHaveBeenCalled();
  expect(db.notify).not.toHaveBeenCalled();
  expect((await submit()).status).toBe(200);
  expect(db.pick.mock.lastCall?.[0]).toMatchObject({
    p_actor: 'host',
    p_seat: 'host',
    p_data: { deckId: 'mine', heroCardId: 'host', aspects: ['Justice'], isLocked: true },
  });
});

it('allows tentative overlap and unowned heroes, but honors the first confirmed lock', async () => {
  const hero = { id: '06001a', isMultiAspect: false };
  const choice = { heroCardId: hero.id, aspects: ['Justice'] };
  const guest = { ...participants[1], ...choice };
  const session = { ...room, status: 'drafting' };
  db.hero.mockResolvedValue(hero);
  db.session.mockResolvedValue({ ...session, participants: [participants[0], guest] });
  expect((await pick(context('PATCH', choice))).status).toBe(200);
  expect((await pick(context('PATCH', { ...choice, isLocked: true }))).status).toBe(200);
  expect(db.pick).toHaveBeenLastCalledWith({
    p_actor: 'host',
    p_code: room.inviteCode,
    p_revision: room.revision,
    p_seat: 'host',
    p_data: expect.objectContaining({ ...choice, isLocked: true }),
  });
  expect(db.notify).toHaveBeenLastCalledWith(room.id, 'lock');
  db.session.mockResolvedValue({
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
  db.session.mockResolvedValue({ ...room, status: 'drafting' });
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
  db.session.mockResolvedValue({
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
  db.session.mockResolvedValue({ ...room, status: 'drafting' });
  expect((await change('building')).status).toBe(400);
  const locked = participants.map((p) => ({
    ...p,
    heroCardId: 'a',
    heroCard: { id: 'a', isMultiAspect: false },
    isLocked: true,
    aspects: ['Justice'],
  }));
  db.session.mockResolvedValue({ ...room, status: 'drafting', participants: locked });
  expect((await change('building')).status).toBe(400);
  const second = { ...locked[1], heroCardId: 'b', heroCard: { id: 'b', isMultiAspect: false } };
  db.session.mockResolvedValueOnce({
    ...room,
    status: 'drafting',
    participants: [
      {
        ...locked[0],
        deckId: 'saved',
        deck: {
          ...draft,
          id: 'saved',
          userId: 'host',
          heroCardId: 'a',
          aspects: ['Protection'],
          updatedAt: new Date(),
        },
      },
    ],
  });
  expect((await change('building')).status).toBe(409);
  db.session.mockResolvedValue({
    ...room,
    status: 'drafting',
    participants: [locked[0], second],
  });
  expect((await change('building')).status).toBe(200);
  expect(db.host).toHaveBeenCalledTimes(2);
  expect(db.notify).toHaveBeenLastCalledWith(room.id, 'phase');
});

it('requests only the signed-in player’s summaries for import options', async () => {
  db.decks.mockResolvedValue([{ id: 'mine', name: 'Saved' }]);
  const response = await allImportOptions(context('GET'));
  expect(db.decks).toHaveBeenCalledWith({ p_owner: 'host', p_summary: true });
  expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  expect((await response.json()).decks).toEqual([{ id: 'mine', name: 'Saved' }]);
});

it('previews only an owned deck without saving or exposing strategy fields', async () => {
  db.catalog.mockResolvedValue(importCatalog());
  const preview = () => previewImport(context('POST', { sourceDeckId: 'source', preview: true }));
  db.findDeck
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ ...draft, description: 'Private notes' });
  expect((await preview()).status).toBe(404);
  expect(db.findDeck).toHaveBeenCalledWith({ p_id: 'source', p_owner: 'host' });
  const result = await (await preview()).json();
  expect(result).toMatchObject({
    heroCardId: 'host',
    aspects: ['Justice'],
    totalCards: 40,
    sideboard: draft.sideboard,
  });
  expect(result).not.toHaveProperty('description');
  expect(db.replace).not.toHaveBeenCalled();
  expect(db.pick).not.toHaveBeenCalled();
});

it('checks the live roster before creating a private copy and switching the locked pick together', async () => {
  db.catalog.mockResolvedValue(importCatalog());
  db.hero.mockResolvedValue({ id: 'other' });
  db.save.mockResolvedValue({ id: 'copy', updatedAt: new Date().toISOString() });
  db.session.mockResolvedValue(build);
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
  db.session.mockResolvedValueOnce({ ...build, status: 'completed' });
  expect((await apply('other')).status).toBe(409);
  expect(db.save).not.toHaveBeenCalled();
  expect(db.pick).not.toHaveBeenCalled();
  expect((await apply('other')).status).toBe(201);
  expect(db.save.mock.calls[0][0]).toMatchObject({
    p_actor: 'host',
    p_revision: room.revision,
    p_mode: 'copy',
    p_seat: 'host',
    p_data: { heroCardId: 'other', aspects: ['Aggression'], isPublic: false },
  });
  expect(db.notify).toHaveBeenCalledWith(room.id, 'pick');
});

it('switches a session hero in place and never falls back to a copy on a stale revision', async () => {
  const updatedAt = new Date().toISOString();
  const version = updatedAt;
  const player = { ...build.participants[0], deckId: 'mine', deck: { id: 'mine', updatedAt } };
  db.session.mockResolvedValue({ ...build, participants: [player, build.participants[1]] });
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
  db.save.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'mine', updatedAt });
  expect((await applyImport(context('POST', change))).status).toBe(409);
  expect(db.notify).not.toHaveBeenCalled();
  const response = await applyImport(context('POST', change));
  expect(await response.json()).toEqual({ deckId: 'mine', version });
  expect(db.save.mock.calls[1][0]).toMatchObject({
    p_actor: 'host',
    p_mode: 'switch',
    p_revision: room.revision,
    p_seat: 'host',
    p_data: { heroCardId: 'other', description: 'Keep my notes', aspects: ['Justice'] },
  });
  expect(db.replace).not.toHaveBeenCalled();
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
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ id: 'target', updatedAt: new Date().toISOString() });
  expect((await replace('source')).status).toBe(409);
  expect((await replace('source')).status).toBe(200);
  expect(db.replace.mock.calls[1][0]).toMatchObject({
    p_id: 'target',
    p_owner: 'host',
    p_required_hero: 'host',
    p_version: version,
  });
  expect(Object.keys(db.replace.mock.calls[1][0].p_data).sort()).toEqual([
    'aspects',
    'cards',
    'sideboard',
  ]);
  expect(db.save).not.toHaveBeenCalled();
});

it('rejects an old editor revision and returns the saved version for the next operation', async () => {
  const updatedAt = new Date('2026-12-19T10:00:00Z');
  const next = new Date('2026-12-19T10:01:00Z');
  db.findDeck.mockResolvedValue({
    ...draft,
    id: 'mine',
    userId: 'host',
    updatedAt: updatedAt.toISOString(),
  });
  db.catalog.mockResolvedValue(importCatalog());
  const submit = (version: string) => {
    const ctx = context('PUT', { ...draft, version });
    ctx.params.id = 'mine';
    return editDeck(ctx);
  };
  expect((await submit(new Date(0).toISOString())).status).toBe(409);
  expect(db.replace).not.toHaveBeenCalled();
  db.replace
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ id: 'mine', updatedAt: next.toISOString() });
  expect((await submit(updatedAt.toISOString())).status).toBe(409);
  const result = await submit(updatedAt.toISOString());
  expect(result.status).toBe(204);
  expect(result.headers.get('X-Deck-Version')).toBe(next.toISOString());
});

it('creates a private deck for the locked seat and rejects stale or competing saves', async () => {
  const save = (body: unknown) => saveDeck(context('POST', body));
  const saved = { id: 'mine', updatedAt: new Date().toISOString() };
  db.session.mockResolvedValue(build);
  db.cards.mockResolvedValue(buildCards);
  db.save.mockResolvedValue(saved);
  const result = await save({ ...draft, isPublic: true });
  expect(result.status).toBe(201);
  const version = saved.updatedAt;
  expect(await result.json()).toEqual({ deckId: 'mine', version });
  expect(db.save.mock.calls[0][0].p_data).toMatchObject({
    isPublic: false,
    heroCardId: 'host',
    aspects: ['Justice'],
    cards: expect.arrayContaining([{ cardId: 'card0', quantity: 1 }]),
    sideboard: draft.sideboard,
  });
  expect(db.save.mock.calls[0][0]).toMatchObject({
    p_actor: 'host',
    p_seat: 'host',
    p_mode: 'save',
  });
  expect(db.notify).toHaveBeenCalledWith(room.id, 'pick');
  const player = {
    ...build.participants[0],
    deckId: saved.id,
    deck: { ...draft, ...saved, userId: 'host' },
  };
  db.session.mockResolvedValue({ ...build, participants: [player] });
  expect((await save(draft)).status).toBe(409);
  expect(db.save).toHaveBeenCalledTimes(1);
  db.save.mockResolvedValueOnce(null);
  expect((await save({ ...draft, deckId: saved.id, version })).status).toBe(409);
  expect(db.notify).toHaveBeenCalledTimes(1);
  expect((await save({ ...draft, deckId: saved.id, version })).status).toBe(200);
  expect(db.save.mock.lastCall?.[0]).toMatchObject({ p_actor: 'host', p_revision: room.revision });
  expect(db.save.mock.lastCall?.[0].p_data.isPublic).toBeUndefined();
});

it('rejects session saves from outsiders, closed or unlocked seats, changed picks and illegal cards', async () => {
  const save = (patch = {}) => saveDeck(context('POST', { ...draft, ...patch }));
  db.session.mockResolvedValue(build);
  db.cards.mockResolvedValue(buildCards);
  db.user.mockResolvedValueOnce({ id: 'other' });
  expect((await save()).status).toBe(403);
  db.session.mockResolvedValueOnce({ ...build, status: 'completed' });
  expect((await save()).status).toBe(409);
  db.session.mockResolvedValueOnce({
    ...build,
    participants: [{ ...build.participants[0], isLocked: false }],
  });
  expect((await save()).status).toBe(409);
  expect((await save({ heroCardId: 'guest' })).status).toBe(400);
  expect((await save({ aspects: ['Aggression'] })).status).toBe(400);
  expect((await save({ cards: [{ cardId: 'card0', quantity: 2 }] })).status).toBe(400);
  expect((await pick(context('PATCH', { deckId: 'other' }))).status).toBe(409);
  expect(db.save).not.toHaveBeenCalled();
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
  db.session.mockResolvedValue(build);
  expect((await finish()).status).toBe(409);
  for (const changes of [
    { cards: [] },
    { aspects: ['Aggression'] },
    { userId: 'host' },
    { cards: 'broken' },
  ]) {
    db.session.mockResolvedValue({
      ...build,
      participants: [players[0], { ...players[1], deck: { ...players[1].deck, ...changes } }],
    });
    expect((await finish()).status).toBe(409);
  }
  expect(db.host).not.toHaveBeenCalled();
  const revision = [
    room.id,
    room.updatedAt,
    players.map(({ deck }) => [deck.id, deck.updatedAt.toISOString()]),
  ];
  db.session.mockResolvedValue({ ...build, participants: players, revision });
  const snapshot = await (await GET(context('GET'))).json();
  expect(snapshot.progress[1]).toMatchObject({
    totalCards: 40,
    legal: true,
    uniqueNames: ['Card 0'],
  });
  expect(snapshot.conflicts).toContainEqual(expect.stringContaining('Card 0: unique title'));
  expect(JSON.stringify(snapshot)).not.toContain('sideboard');
  db.host.mockResolvedValueOnce(false);
  expect((await finish()).status).toBe(409);
  expect(db.notify).not.toHaveBeenCalled();
  expect((await finish()).status).toBe(200);
  expect(db.host).toHaveBeenCalledWith({
    p_actor: 'host',
    p_code: room.inviteCode,
    p_revision: revision,
    p_action: 'status',
    p_data: { status: 'completed' },
  });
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
