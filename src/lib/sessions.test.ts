import { createContext } from 'astro/middleware';
import { beforeEach, expect, it, vi } from 'vitest';

import { joinLobby } from '@/components/sessions/requests';
import { pickError } from '@/lib/heroDraft';
import { lobbySettings } from '@/lib/lobby';
import {
  encounterSelection,
  matchingVillains,
  modulesForVillain,
  recommendedModules,
  villainBoxes,
} from '@/lib/scenario';
import { computeSessionCollection, joinSession } from '@/lib/sessions';
import { GET, PATCH } from '@/pages/api/sessions/[code]';
import { POST as join } from '@/pages/api/sessions/[code]/join';
import { PATCH as pick } from '@/pages/api/sessions/[code]/participant';
import { PATCH as transition } from '@/pages/api/sessions/[code]/status';
import { POST as create } from '@/pages/api/sessions/index';

const db = vi.hoisted(() => ({
  create: vi.fn(),
  findUnique: vi.fn(),
  findUniqueOrThrow: vi.fn(),
  hero: vi.fn(),
  insert: vi.fn(),
  lock: vi.fn(),
  notify: vi.fn(),
  pick: vi.fn(),
  update: vi.fn(),
  updateMany: vi.fn(),
  user: vi.fn(),
}));
vi.mock('@/lib/auth', () => ({ requireAuth: db.user }));
vi.mock('@/lib/db', () => ({
  prisma: {
    session: db,
    $transaction: (fn: (client: unknown) => unknown) =>
      fn({
        $queryRaw: db.lock,
        session: db,
        sessionParticipant: { create: db.insert, update: db.pick },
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
vi.mock('@/lib/builder-data', () => ({ loadEncounterSets: async () => sets }));

const sets = [
  { setType: 'villain', setCode: 'rhino', setName: 'Rhino', packName: 'Core Set' },
  { setType: 'modular', setCode: 'bomb', setName: 'Bomb Scare', packName: 'Core Set' },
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

beforeEach(() => {
  vi.resetAllMocks();
  db.user.mockResolvedValue({ id: 'host' });
  db.findUnique.mockResolvedValue(room);
  db.lock.mockResolvedValue([{ id: 'lobby' }]);
  db.findUniqueOrThrow.mockResolvedValue(room);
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

it('sums reprints per pack and per owner, excluding paused collections', async () => {
  const card = {
    id: 'card',
    isUnique: false,
    packCodes: ['core', 'angel', 'jj'],
    packQuantities: { core: 1, angel: 2, jj: 3 },
    quantity: 1,
  };
  const shared = await computeSessionCollection({ ...room, collectionMode: 'duplicates' }, [card]);
  expect(shared.productCounts).toEqual({ core: 2, angel: 2, jj: 1 });
  expect(shared.cardQuantities).toEqual({ card: 9 });
  const single = await computeSessionCollection(
    { ...room, collectionMode: 'single', collectionOwnerId: 'host' },
    []
  );
  expect(single.productCounts).toEqual({ core: 1, angel: 1 });
  const paused = await computeSessionCollection(
    {
      ...room,
      collectionMode: 'combined',
      participants: participants.map((p) => ({
        ...p,
        user: { ...p.user, collectionTracking: false },
      })),
    },
    []
  );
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
