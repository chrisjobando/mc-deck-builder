import { createContext } from 'astro/middleware';
import { beforeEach, expect, it, vi } from 'vitest';

import { joinLobby } from '@/components/sessions/requests';
import { lobbySettings } from '@/lib/lobby';
import { computeSessionCollection, joinSession } from '@/lib/sessions';
import { GET, PATCH } from '@/pages/api/sessions/[code]';
import { POST as join } from '@/pages/api/sessions/[code]/join';
import { POST as create } from '@/pages/api/sessions/index';

const db = vi.hoisted(() => ({
  create: vi.fn(),
  findUnique: vi.fn(),
  findUniqueOrThrow: vi.fn(),
  insert: vi.fn(),
  lock: vi.fn(),
  notify: vi.fn(),
  updateMany: vi.fn(),
  user: vi.fn(),
}));
vi.mock('@/lib/auth', () => ({ requireAuth: db.user }));
vi.mock('@/lib/db', () => ({
  prisma: {
    session: db,
    $transaction: (fn: (client: unknown) => unknown) =>
      fn({ $queryRaw: db.lock, session: db, sessionParticipant: { create: db.insert } }),
  },
}));
vi.mock('@/lib/pusher', () => ({
  EVENTS: { PARTICIPANT_JOINED: 'join', LOBBY_UPDATED: 'update' },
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
