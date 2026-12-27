import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import { testDatabase } from '@/lib/db/testDatabase';
import { ROOM_CHANGED } from '@/lib/sessionConstants';
import { GET as readDeck } from '@/routes/api/decks/[id]/+server';
import { POST as saveDeck } from '@/routes/api/sessions/[code]/save-deck/+server';
import { createRequestEvent } from '@/test/requestEvent';

type Stored = { name: string; updatedAt: string };

const notify = vi.hoisted(() => vi.fn());
const { call, db, migrate } = testDatabase();
// Each entry runs once, just before the next write, so a test can land another
// request between the route's read of the room and its write.
const races: (() => Promise<unknown>)[] = [];
const pool = [
  ...['host', 'guest'].map((id) => ({
    id,
    allIds: [id],
    heroId: id,
    isPermanent: false,
    name: `${id} signature`,
    packQuantities: {},
    quantity: 15,
    setType: 'hero',
  })),
  ...Array.from({ length: 9 }, (_, i) => ({
    id: `card${i}`,
    allIds: [`card${i}`, `reprint${i}`],
    aspect: 'Justice',
    deckLimit: 3,
    heroId: null,
    isUnique: i === 0,
    name: `Card ${i}`,
    packQuantities: { core: 3 },
  })),
];
const draft = {
  name: 'Host deck',
  aspects: ['Justice'],
  cards: Array.from({ length: 9 }, (_, i) => ({
    cardId: `reprint${i}`,
    quantity: i === 0 ? 1 : 3,
  })),
  heroCardId: 'host',
  sideboard: [],
};
let actor = 'host';
let saveCalls = 0;

vi.mock('@/lib/auth', () => ({ requireAuth: async () => ({ id: actor }) }));
vi.mock('@/lib/builder-data', () => ({
  loadDeckCards: async () => pool,
  loadDeckCatalog: vi.fn(),
}));
vi.mock('@/lib/db', () => ({
  rpc: async (name: string, args: Record<string, unknown> = {}) => {
    if (name === 'mc_session_save') {
      saveCalls++;
      await races.shift()?.();
    }
    return call(name, args);
  },
}));
vi.mock('@/lib/realtime', () => ({
  EVENTS: { PARTICIPANT_UPDATED: 'pick' },
  notifySession: notify,
}));

beforeAll(async () => {
  await migrate();
  await db.exec(`
    insert into users (id, email) values ('host', 'host@example.test'), ('guest', 'guest@example.test');
    insert into hero_cards (id, name, health) values ('host', 'Host hero', 10), ('guest', 'Guest hero', 10);
    insert into hero_identities (id, name, hero_id, identity_type)
      select id, name, id, 'hero' from hero_cards;
    insert into decks (id, user_id, name, hero_card_id, aspects, cards, sideboard, updated_at) values
      ('host-deck', 'host', 'Old host deck', 'host', '{Justice}', '[{"cardId":"card1","quantity":3}]', '[]', '2026-01-01'),
      ('guest-deck', 'guest', 'Old guest deck', 'guest', '{Justice}', '[{"cardId":"card1","quantity":3}]', '[]', '2026-01-02');
    insert into sessions (id, host_id, name, invite_code, status, updated_at)
      values ('room', 'host', 'Co-op', 'ABC123', 'building', '2026-01-03');
    insert into session_participants
      (id, session_id, user_id, deck_id, hero_card_id, aspects, is_locked, joined_at) values
      ('host-seat', 'room', 'host', 'host-deck', 'host', '{Justice}', true, '2026-01-01'),
      ('guest-seat', 'room', 'guest', 'guest-deck', 'guest', '{Justice}', true, '2026-01-02');
  `);
}, 30000);

beforeEach(async () => {
  actor = 'host';
  races.length = 0;
  saveCalls = 0;
  notify.mockClear();
  await db.exec('begin');
});
afterEach(async () => {
  await db.exec('rollback');
});
afterAll(async () => {
  await db.close();
});

function deck(id: string, owner: string) {
  return call<Stored>('mc_owned_deck', { p_id: id, p_owner: owner });
}

async function hostSave() {
  const stored = await deck('host-deck', 'host');
  return post({ ...draft, deckId: 'host-deck', version: stored?.updatedAt });
}

function post(body: Record<string, unknown>) {
  return saveDeck(
    createRequestEvent({
      params: { code: 'abc123' },
      request: new Request('http://localhost/api/sessions/abc123/save-deck', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    })
  );
}

function read(id: string) {
  return readDeck(
    createRequestEvent({
      params: { id },
      request: new Request(`http://localhost/api/decks/${id}`),
    })
  );
}

// A teammate saving their own deck moves the room revision but not the host's deck.
async function teammateSaves() {
  const room = await call<{ revision: unknown[] }>('mc_session', { p_code: 'ABC123' });
  const saved = await call('mc_session_save', {
    p_code: 'ABC123',
    p_actor: 'guest',
    p_mode: 'save',
    p_revision: room.revision,
    p_seat: 'guest-seat',
    p_data: { name: 'Teammate edit', aspects: ['Justice'], heroCardId: 'guest' },
  });
  expect(saved).not.toBeNull();
}

it('writes again against the fresh room when a teammate saved their own deck mid-save', async () => {
  races.push(teammateSaves);
  const response = await hostSave();
  expect(response.status).toBe(200);
  expect(saveCalls).toBe(2);
  const { version } = await response.json();
  expect(await deck('host-deck', 'host')).toMatchObject({ name: 'Host deck', updatedAt: version });
  expect(await deck('guest-deck', 'guest')).toMatchObject({ name: 'Teammate edit' });
  expect(notify).toHaveBeenCalledOnce();
});

it('gives up on a room that keeps moving, as a room change and not a deck conflict', async () => {
  races.push(teammateSaves, teammateSaves, teammateSaves);
  const response = await hostSave();
  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({ code: ROOM_CHANGED });
  expect(saveCalls).toBe(3);
  expect(await deck('host-deck', 'host')).toMatchObject({ name: 'Old host deck' });
  expect(notify).not.toHaveBeenCalled();
});

it('still rejects a genuine conflict on the edited deck without retrying', async () => {
  races.push(() => db.exec(`update decks set name = 'Edited elsewhere' where id = 'host-deck'`));
  const response = await hostSave();
  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({
    error: 'This deck changed elsewhere. Reload before editing further.',
  });
  expect(saveCalls).toBe(1);
  expect(await deck('host-deck', 'host')).toMatchObject({ name: 'Edited elsewhere' });
  expect(notify).not.toHaveBeenCalled();
});

it('reports a genuine conflict found on the last attempt as one, not as a retryable room change', async () => {
  const edited = () => db.exec(`update decks set name = 'Edited elsewhere' where id = 'host-deck'`);
  races.push(teammateSaves, teammateSaves, edited);
  const response = await hostSave();
  expect(response.status).toBe(409);
  expect(await response.json()).not.toHaveProperty('code');
  expect(saveCalls).toBe(3);
  expect(notify).not.toHaveBeenCalled();
});

it.each([
  ['the phase moved on', `update sessions set status = 'drafting' where id = 'room'`],
  [
    'the seat was unlocked',
    `update session_participants set is_locked = false where id = 'host-seat'`,
  ],
])('never retries into a room where %s', async (_, change) => {
  races.push(() => db.exec(change));
  const response = await hostSave();
  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({ error: 'This session is not open for building.' });
  expect(saveCalls).toBe(1);
  expect(await deck('host-deck', 'host')).toMatchObject({ name: 'Old host deck' });
  expect(notify).not.toHaveBeenCalled();
});

it('rejects a non-participant before writing anything', async () => {
  actor = 'stranger';
  expect((await hostSave()).status).toBe(403);
  expect(saveCalls).toBe(0);
  expect(notify).not.toHaveBeenCalled();
});

it('creates the first deck for a seat once, even when a teammate saved mid-save', async () => {
  await db.exec(`update session_participants set deck_id = null where id = 'host-seat'`);
  races.push(teammateSaves);
  const response = await post(draft);
  expect(response.status).toBe(201);
  const { deckId } = await response.json();
  expect(saveCalls).toBe(2);
  expect(
    (await db.query(`select 1 from decks where name = 'Host deck' and user_id = 'host'`)).rows
  ).toHaveLength(1);
  expect(
    (await db.query(`select deck_id from session_participants where id = 'host-seat'`)).rows
  ).toEqual([{ deck_id: deckId }]);
});

it.each([
  [
    'the seat already got a deck',
    `update session_participants set deck_id = 'host-deck' where id = 'host-seat'`,
  ],
  [
    'the seat was replaced',
    `delete from session_participants where id = 'host-seat';
     insert into session_participants (id, session_id, user_id, hero_card_id, aspects, is_locked, joined_at)
       values ('new-seat', 'room', 'host', 'host', '{Justice}', true, '2026-01-01')`,
  ],
])('does not retry a first save when %s', async (_, change) => {
  await db.exec(`update session_participants set deck_id = null where id = 'host-seat'`);
  races.push(() => db.exec(change));
  const response = await post(draft);
  expect(response.status).toBe(409);
  expect(await response.json()).not.toHaveProperty('code');
  expect(saveCalls).toBe(1);
  expect((await db.query(`select 1 from decks where name = 'Host deck'`)).rows).toHaveLength(0);
  expect(notify).not.toHaveBeenCalled();
});

it('lets an owner read only the editable fields and the exact version a save accepts', async () => {
  const response = await read('host-deck');
  expect(response.status).toBe(200);
  expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  const stored = await response.json();
  expect(Object.keys(stored).sort()).toEqual(['deckId', 'draft', 'version']);
  expect(Object.keys(stored.draft).sort()).toEqual([
    'aspects',
    'cards',
    'description',
    'heroCardId',
    'name',
    'sideboard',
    'strategy',
  ]);
  const saved = await (
    await post({ ...draft, deckId: 'host-deck', version: stored.version })
  ).json();
  expect(await (await read('host-deck')).json()).toMatchObject({
    deckId: 'host-deck',
    draft: { name: 'Host deck' },
    version: saved.version,
  });
  actor = 'guest';
  expect((await read('host-deck')).status).toBe(403);
  expect((await read('missing')).status).toBe(404);
});
