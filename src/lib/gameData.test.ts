import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import { gameActions } from '@/components/games/requests';
import { loadCampaigns } from '@/lib/campaignData';
import { testDatabase } from '@/lib/db/testDatabase';
import { loadGameHistory, loadGameOptions, loadGames, loadGamesHub } from '@/lib/gameData';
import { EVENTS, notifySession } from '@/lib/realtime';
import { getSessionByCode, sessionWrite } from '@/lib/sessions';
import {
  DELETE as deleteCampaign,
  PATCH as updateCampaign,
} from '@/routes/api/campaigns/[id]/+server';
import {
  PATCH as applyBrowserArchives,
  POST as createCampaign,
} from '@/routes/api/campaigns/+server';
import { DELETE as deleteGame, GET as readGame } from '@/routes/api/games/[id]/+server';
import { POST as logGame } from '@/routes/api/games/+server';
import { GET as history } from '@/routes/api/games/history/+server';
import { GET as options } from '@/routes/api/games/options/+server';
import { POST as createSession } from '@/routes/api/sessions/+server';
import { GET as sessionOptions } from '@/routes/api/sessions/options/+server';
import { createRequestEvent } from '@/test/requestEvent';

let actor = 'me';
let beforeRecord: string | undefined;
const { call, db, migrate } = testDatabase();
const result = {
  playedOn: '2026-01-28',
  won: true,
  villainSetCode: 'rhino',
  modularSetCodes: ['standard_iii', 'expert_ii', 'bomb'],
  players: [{ heroCardId: 'mine', aspects: ['Justice'] }],
};

vi.mock('@/lib/auth', () => ({
  getUserOwnedPacks: async () => ['deadpool'],
  requireAuth: async () => ({ id: actor }),
}));
vi.mock('@/lib/db', () => ({
  rpc: async (name: string, args: Record<string, unknown> = {}) => {
    if (name === 'mc_game_record' && beforeRecord) {
      await db.exec(beforeRecord);
      beforeRecord = undefined;
    }
    return call(name, args);
  },
}));
vi.mock('@/lib/realtime', async () => ({
  ...(await import('@/lib/realtimeEvents')),
  notifySession: vi.fn(),
}));

function context(method: string, body?: unknown, id = '', search = '') {
  return createRequestEvent({
    params: { id },
    request: new Request(`http://localhost/api/games/${id}?${search}`, {
      method,
      body: JSON.stringify(body),
    }),
  });
}

function log(changes = {}) {
  return logGame(context('POST', { ...result, ...changes }));
}

beforeAll(async () => {
  await migrate();
  await db.exec(`
    insert into users (id, email) values ('me', 'me@example.test'), ('other', 'other@example.test');
    insert into hero_cards (id, name, health) values ('mine', 'Hero', 10), ('theirs', 'Partner', 10);
    insert into hero_identities (id, name, hero_id, identity_type)
      select id, name, id, 'hero' from hero_cards;
    insert into encounter_cards (id, name, type, set_code, set_type, set_name)
      select code, code, 'villain', code, 'villain', initcap(code) from unnest(array[
        'rhino', 'klaw', 'ultron', 'bullseye', 'electro', 'hammerhead', 'purple_man', 'typhoid_mary', 'kingpin'
      ]) code;
    insert into encounter_cards (id, name, type, set_code, set_type, set_name)
      values ('bomb', 'Bomb', 'treachery', 'bomb', 'modular', 'Bomb Scare');
    insert into deck_cards (id, name, hero_id, type, set_type, quantity)
      select id, name, id, 'event', 'hero', 15 from hero_cards;
    insert into deck_cards (id, name, type, aspect) values
      ('card', 'Action', 'event', 'Justice'), ('side', 'Private', 'event', 'Justice');
    insert into decks (id, user_id, name, hero_card_id, aspects, cards, sideboard, updated_at) values
      ('saved', 'me', 'My deck', 'mine', '{Justice}', '[{"cardId":"card","quantity":3}]',
       '[{"cardId":"side","quantity":1}]', '2026-01-01'),
      ('hidden-deck', 'other', 'Ally', 'theirs', '{Leadership}', '[]', '[]', '2026-01-02');
    insert into campaigns (id, owner_id, name, pack_code, scenarios) values
      ('run', 'me', 'Box', 'core', '{rhino,klaw}'),
      ('hidden-run', 'other', 'Hidden name', 'core', '{rhino,klaw}');
    insert into sessions (id, host_id, name, invite_code, status, villain_set_code, updated_at)
      values ('room', 'me', 'Co-op', 'ABC123', 'completed', 'rhino', '2026-01-03');
    insert into session_participants
      (id, session_id, user_id, deck_id, hero_card_id, aspects, is_locked, joined_at) values
      ('b', 'room', 'other', 'hidden-deck', 'theirs', '{Leadership}', true, '2026-01-02'),
      ('a', 'room', 'me', 'saved', 'mine', '{Justice}', true, '2026-01-01');
  `);
}, 30000);

beforeEach(async () => {
  actor = 'me';
  beforeRecord = undefined;
  vi.mocked(notifySession).mockClear();
  await db.exec('begin');
});
afterEach(async () => {
  await db.exec('rollback');
});
afterAll(async () => {
  await db.close();
});

it('pages exact ties, retains all facet choices and scopes older session links to the viewer', async () => {
  await db.exec(`
    insert into games (id, played_on, recorder_id, campaign_id, session_id, won, expert,
                       villain_set_code, villain_name, modular_set_codes, created_at)
    select 'g' || lpad((100-i)::text, 3, '0'), '2026-03-01', 'other', 'hidden-run',
           case when i = 43 then 'room' end, i % 4 = 0, i % 2 = 0, 'rhino', 'Rhino',
           '{standard,bomb}'::text[], '2026-03-01' from generate_series(0, 44) i;
    insert into game_players (game_id, seat, user_id, hero_card_id, hero_name, aspects, deck_id, deck_name)
    select id, 0, 'other', 'theirs', 'Partner', '{Justice}'::"Aspect"[], 'hidden-deck', 'Ally' from games
    union all select id, 1, 'me', 'mine', 'Hero', '{Leadership}', 'saved', 'My deck' from games
    union all select id, 2, 'me', 'managed', 'Extra', '{Aggression}', 'extra', 'Second' from games;
  `);
  const params = new URLSearchParams('Hero=mine&Month=2026-03&Deck=saved&Difficulty=expert');
  const first = await loadGameHistory('me', params);
  expect(first?.items).toHaveLength(20);
  expect(first?.totals).toEqual({ wins: 12, losses: 11, rate: 52 });
  expect(first?.groups.Hero).toEqual([{ id: 'mine', label: 'Hero', wins: 12, losses: 11 }]);
  expect(first?.groups.Month[0].label).toBe('March 2026');
  expect(first?.groups.Difficulty).toContainEqual({
    id: 'standard',
    label: 'Standard',
    wins: 0,
    losses: 0,
  });
  expect(first?.nextCursor).toBe('g060');
  params.set('cursor', first!.nextCursor!);
  const last = await loadGameHistory('me', params);
  expect(last?.items.map((row) => row.id)).toEqual(['g060', 'g058', 'g056']);
  expect(last?.totals).toEqual(first?.totals);
  expect(last?.previousCursor).toBe('g100');
  expect(last?.nextCursor).toBeNull();
  params.set('cursor', 'missing');
  expect((await loadGameHistory('me', params))?.start).toBe(0);
  const response = await history(context('GET', undefined, '', 'session=ABC123'));
  expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  const page = await response.json();
  expect(page.items).toHaveLength(5);
  expect(page.items[3]).toMatchObject({
    sessionCode: 'ABC123',
    canRemove: false,
    campaignId: null,
    campaignName: null,
    playedOn: '2026-03-01',
    moduleNames: ['Standard', 'Bomb Scare'],
    players: [
      { mine: false, deckId: null },
      { mine: true, deckId: 'saved' },
      { mine: false, deckId: 'extra' },
    ],
  });
  expect(JSON.stringify(page)).not.toMatch(/hidden-|Hidden name|userId|recorderId|"cards"/);
  const stranger = await loadGameHistory('stranger', new URLSearchParams('session=ABC123'));
  expect(stranger?.items).toEqual([]);
});

it('creates a validated campaign route for the signed-in owner only', async () => {
  const draft = { packCode: 'fne', name: ' Friday ', ownerId: 'other' };
  for (const route of [[], ['rhino'], ['kingpin'], ['electro', 'electro']])
    expect((await createCampaign(context('POST', { ...draft, route }))).status).toBe(400);
  const response = await createCampaign(
    context('POST', { ...draft, route: ['electro', 'bullseye'] })
  );
  expect(response.status).toBe(201);
  const { id } = await response.json();
  const index = await loadGames('me', new URLSearchParams('campaigns'));
  if (!('campaigns' in index)) throw new Error('Expected the campaign index');
  expect(index.campaigns).toHaveLength(2);
  expect(index.campaigns).toContainEqual({
    id,
    archived: null,
    name: 'Friday',
    packCode: 'fne',
    scenarios: ['electro', 'bullseye', 'kingpin'],
    next: 'electro',
    version: expect.any(String),
    wins: 0,
    losses: 0,
  });
  expect(index.sets.some((set) => set.setCode === 'bomb')).toBe(false);
  expect(await loadGameHistory('other', new URLSearchParams(`campaign=${id}`))).toBeNull();
});

it('requires owner and current version to rename or archive without changing progress', async () => {
  expect((await log({ campaignId: 'run' })).status).toBe(201);
  const [run] = await loadCampaigns('me');
  const patch = (changes: object) =>
    updateCampaign(context('PATCH', { version: run.version, ...changes }, run.id));
  for (const changes of [
    { name: '  ' },
    { name: 'x'.repeat(81) },
    { archived: 'false' },
    { name: 'Both', archived: true },
    { archived: true, version: undefined },
    { action: 'delete' },
  ])
    expect((await patch(changes)).status).toBe(400);
  actor = 'other';
  expect((await patch({ name: 'Not mine' })).status).toBe(404);
  expect((await patch({ archived: true })).status).toBe(404);
  actor = 'me';
  const renamed = await (await patch({ name: '  Friday  ' })).json();
  expect(renamed).toEqual({
    id: run.id,
    name: 'Friday',
    archived: null,
    version: expect.any(String),
  });
  expect((await patch({ archived: true })).status).toBe(409);
  const archive = await patch({ archived: true, version: renamed.version });
  expect(archive.status).toBe(200);
  const archived = await archive.json();
  expect(archived).toMatchObject({ name: 'Friday', archived: true });
  expect(await loadGamesHub('me', new URLSearchParams())).toMatchObject({
    campaigns: [{ ...archived, next: 'klaw', wins: 1 }],
  });
  expect(await loadGameHistory('me', new URLSearchParams('campaign=run'))).toMatchObject({
    campaign: { name: 'Friday', next: 'klaw' },
    items: [{ campaignName: 'Friday' }],
  });
});

it('imports only owned browser archives once and never overwrites an explicit restore', async () => {
  const sync = () =>
    applyBrowserArchives(context('PATCH', { archiveIds: ['run', 'run', 'hidden-run', 'gone'] }));
  expect((await applyBrowserArchives(context('PATCH', { archiveIds: ['run', 2] }))).status).toBe(
    400
  );
  const first = await (await sync()).json();
  expect(first).toMatchObject({ imported: 1, campaigns: [{ id: 'run', archived: true }] });
  expect(await loadCampaigns('other')).toMatchObject([{ id: 'hidden-run', archived: null }]);
  expect(await (await sync()).json()).toEqual({ ...first, imported: 0 });
  const version = first.campaigns[0].version;
  const restored = await updateCampaign(context('PATCH', { archived: false, version }, 'run'));
  expect(restored.status).toBe(200);
  expect(await (await sync()).json()).toMatchObject({
    imported: 0,
    campaigns: [{ ...(await restored.json()), archived: false }],
  });
});

it('unlinks only the owner’s campaign while preserving rooms, game history and deck snapshots', async () => {
  await db.exec(`update sessions set campaign_id = 'run' where id = 'room'`);
  const [original] = await loadCampaigns('me');
  const archive = await updateCampaign(
    context('PATCH', { version: original.version, archived: true }, original.id)
  );
  expect(archive.status).toBe(200);
  const {
    campaigns: [run],
    sessions: [{ code, version }],
  } = await loadGameOptions('me');
  expect(run.archived).toBe(true);
  const play = await log({ campaignId: run.id, sessionCode: code, version, notes: 'Keep me' });
  expect(play.status).toBe(201);
  const { id } = await play.json();
  const remove = (version: string) => deleteCampaign(context('DELETE', { version }, run.id));
  actor = 'other';
  expect((await remove(run.version)).status).toBe(404);
  actor = 'me';
  expect((await remove(original.version)).status).toBe(409);
  expect(notifySession).not.toHaveBeenCalled();
  expect((await getSessionByCode(code))?.campaignId).toBe(run.id);
  expect((await remove(run.version)).status).toBe(204);
  expect((await remove(run.version)).status).toBe(404);
  expect(notifySession).toHaveBeenCalledExactlyOnceWith('room', EVENTS.LOBBY_UPDATED);
  expect(await loadCampaigns('me')).toEqual([]);
  expect(await getSessionByCode(code)).toMatchObject({
    campaignId: null,
    name: 'Co-op',
    participants: [{ deckId: 'saved' }, { deckId: 'hidden-deck' }],
  });
  expect((await history(context('GET', undefined, '', 'campaign=run'))).status).toBe(404);
  expect(await loadGames('me', new URLSearchParams('campaign=run'))).toMatchObject({
    campaigns: [],
  });
  for (const user of ['me', 'other']) {
    const page = await loadGameHistory(user, new URLSearchParams());
    expect(page?.items).toMatchObject([
      { id, campaignId: null, campaignName: null, sessionCode: code, notes: 'Keep me' },
    ]);
  }
  const snapshot = await readGame(context('GET', undefined, id));
  expect((await snapshot.json()).cards).toContainEqual(expect.objectContaining({ cardId: 'card' }));
});

it('keeps campaign actions unconfirmed on a mismatched response or lost sign-in', async () => {
  const [run] = await loadCampaigns('me');
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ ...run, archived: true }))
    .mockResolvedValueOnce(Response.json({ campaigns: [], imported: 1 }))
    .mockResolvedValueOnce(Response.json(null))
    .mockResolvedValueOnce(new Response(null, { status: 302 }));
  vi.stubGlobal('fetch', request);
  try {
    await expect(gameActions.updateCampaign(run, { archived: true })).rejects.toThrow(
      'Change was not confirmed'
    );
    await expect(gameActions.importCampaignArchives([run.id])).rejects.toThrow(
      'Import was not confirmed'
    );
    await expect(gameActions.deleteCampaign(run)).rejects.toThrow('Deletion was not confirmed');
    await expect(gameActions.deleteCampaign(run)).rejects.toMatchObject({ status: 401 });
  } finally {
    vi.unstubAllGlobals();
  }
});

it('lists only the viewer’s sessions and campaigns on Games, not while viewing a campaign', async () => {
  const hub = await loadGamesHub('me', new URLSearchParams('join=ABC123'));
  expect(hub?.initialCode).toBe('ABC123');
  expect(hub?.sessions.map((room) => room.inviteCode)).toEqual(['ABC123']);
  expect(hub?.campaigns.map((campaign) => campaign.id)).toEqual(['run']);
  expect((await loadGamesHub('stranger', new URLSearchParams()))?.sessions).toEqual([]);
  expect(await loadGamesHub('me', new URLSearchParams('campaign=run'))).toBeNull();
  expect(await loadGamesHub('me', new URLSearchParams('campaigns'))).toBeNull();
});

it('starts a campaign with its own resumable first session, not another run of the same villain', async () => {
  const name = 'Private campaign name';
  const request = vi.fn((_path: string, init: RequestInit) =>
    createSession(context('POST', JSON.parse(String(init.body))))
  );
  vi.stubGlobal('fetch', request);
  let code: string;
  try {
    code = await gameActions.createCampaignSession({ name, packCode: 'core', route: [] });
  } finally {
    vi.unstubAllGlobals();
  }
  expect(request).toHaveBeenCalledExactlyOnceWith('/api/sessions', expect.anything());
  const campaign = (await loadCampaigns('me')).find((c) => c.name === name)!;
  const session = (await getSessionByCode(code))!;
  expect(session).toMatchObject({
    campaignId: campaign.id,
    hostId: 'me',
    status: 'draft',
    villainSetCode: 'rhino',
    modularSetCodes: ['standard'],
  });
  expect(session.name).not.toContain(name);
  const params = new URLSearchParams({ campaign: campaign.id });
  expect(await loadGames('me', params)).toMatchObject({
    activeSession: { inviteCode: code, status: 'draft' },
  });
  expect(
    await call('mc_session_host', {
      ...sessionWrite(session, 'me'),
      p_action: 'status',
      p_data: { status: 'drafting' },
    })
  ).toBe(true);
  expect(await loadGames('me', params)).toMatchObject({
    activeSession: { inviteCode: code, status: 'drafting' },
  });
  expect(await loadGames('me', new URLSearchParams('campaign=run'))).toMatchObject({
    activeSession: null,
  });
  expect(JSON.stringify(await loadGames('other', params))).not.toContain(code);
  expect((await log({ campaignId: campaign.id })).status).toBe(201);
  expect(await loadGames('me', params)).toMatchObject({
    history: { campaign: { next: 'klaw' } },
    activeSession: null,
  });
});

it('tracks a custom order across boxes and suggests the latest personal pick without locking it', async () => {
  const draft = { packCode: 'custom', name: '  My route  ' };
  for (const route of [[], ['rhino', 'rhino'], ['bomb'], ['missing'], [null]]) {
    expect((await createCampaign(context('POST', { ...draft, route }))).status).toBe(400);
  }
  const route = ['rhino', 'bullseye', 'klaw'];
  const created = await createCampaign(context('POST', { ...draft, route }));
  expect(created.status).toBe(201);
  const { id } = await created.json();
  const query = `campaign=${id}`;
  const setup = () => sessionOptions(context('GET', undefined, '', query));
  const first = await setup();
  expect(first.headers.get('cache-control')).toBe('private, no-store');
  const choices = await first.json();
  expect(choices.previous).toBeNull();
  expect(choices.decks.map((deck: { id: string }) => deck.id)).toEqual(['saved']);
  expect(choices.ownedPacks).toEqual(expect.arrayContaining(['core', 'deadpool']));
  expect(JSON.stringify(choices)).not.toMatch(/hidden-deck|sideboard|notes|strategy|sessionCode/);
  const lost = await log({
    campaignId: id,
    deckId: 'saved',
    version: choices.decks[0].version,
    won: false,
    notes: 'Private notes',
  });
  expect(lost.status).toBe(201);
  const retry = await (await setup()).json();
  expect(retry.previous).toMatchObject({
    heroCardId: 'mine',
    deckId: 'saved',
    aspects: ['Justice'],
  });
  expect(JSON.stringify(retry)).not.toContain('Private notes');
  const changed = { heroCardId: 'theirs', aspects: ['Leadership'] };
  expect((await log({ campaignId: id, players: [changed], playedOn: '2026-01-29' })).status).toBe(
    201
  );
  expect((await (await setup()).json()).previous).toMatchObject({ ...changed, deckId: null });
  const history = await loadGameHistory('me', new URLSearchParams(query));
  expect(history?.campaign).toMatchObject({
    name: 'My route',
    scenarios: route,
    next: 'bullseye',
    wins: 1,
    losses: 1,
  });
  expect(history?.items[1].players[0]).toMatchObject({ heroCardId: 'mine', deckId: 'saved' });
  const game = await readGame(context('GET', undefined, (await lost.json()).id));
  expect((await game.json()).cards).toContainEqual(
    expect.objectContaining({ cardId: 'card', quantity: 3 })
  );
  actor = 'other';
  expect((await setup()).status).toBe(404);
});

it('serializes campaign retries, completion and undo independently of history filters', async () => {
  const attempt = (villainSetCode: string, won = true) =>
    log({ campaignId: 'run', villainSetCode, won });
  expect((await log({ campaignId: 'hidden-run' })).status).toBe(404);
  expect((await attempt('klaw')).status).toBe(409);
  expect((await attempt('rhino', false)).status).toBe(201);
  const { id } = await (await attempt('rhino')).json();
  expect((await attempt('rhino')).status).toBe(409);
  expect((await attempt('klaw', false)).status).toBe(201);
  const params = new URLSearchParams('campaign=run&Villain=klaw');
  const page = await loadGameHistory('me', params);
  expect(page?.campaign).toMatchObject({
    next: 'klaw',
    wins: 1,
    losses: 2,
    steps: [
      { wins: 1, losses: 1 },
      { label: 'Klaw', losses: 1 },
    ],
  });
  expect(page?.totals).toEqual({ wins: 0, losses: 1, rate: 0 });
  expect((await deleteGame(context('DELETE', undefined, id))).status).toBe(409);
  const win = await (await attempt('klaw')).json();
  expect((await attempt('klaw')).status).toBe(409);
  params.set('Hero', 'unplayed');
  const complete = await loadGameHistory('me', params);
  expect(complete?.campaign).toMatchObject({ next: null, wins: 2, losses: 2 });
  expect(complete?.items).toEqual([]);
  expect(complete?.totals.rate).toBeNull();
  expect((await deleteGame(context('DELETE', undefined, win.id))).status).toBe(204);
  expect(await loadCampaigns('me')).toMatchObject([{ wins: 1, losses: 2, next: 'klaw' }]);
});

it('rejects invalid results and logs a manual game without accepting extra user or deck IDs', async () => {
  for (const bad of [
    { playedOn: '2026-02-29' },
    { won: 'win' },
    { villainSetCode: 'bomb' },
    { players: [...result.players, ...result.players] },
    { players: [{ heroCardId: 'mine', aspects: ['Basic'] }] },
  ])
    expect((await log(bad)).status).toBe(400);
  const response = await log({
    players: [
      ...result.players,
      { heroCardId: 'theirs', aspects: ['Leadership'], userId: 'other', deckId: 'hidden-deck' },
    ],
  });
  expect(response.status).toBe(201);
  const page = await loadGameHistory('me', new URLSearchParams());
  expect(page?.items).toMatchObject([
    { expert: true, players: [{ mine: true }, { mine: false, deckId: null, deckName: null }] },
  ]);
  expect((await loadGameHistory('other', new URLSearchParams()))?.items).toEqual([]);
});

it('checks deck ownership and revisions again at commit, then preserves only the main snapshot', async () => {
  const response = await options(context('GET'));
  expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  const choices = await response.json();
  expect(choices.decks).toMatchObject([{ id: 'saved', version: '2026-01-01T00:00:00.000Z' }]);
  const version = choices.decks[0].version;
  expect((await log({ deckId: 'hidden-deck', version })).status).toBe(404);
  expect((await log({ deckId: 'saved', version: 'stale' })).status).toBe(409);
  beforeRecord = "update decks set name = 'Changed' where id = 'saved'";
  expect((await log({ deckId: 'saved', version })).status).toBe(409);
  const latest = (await loadGameOptions('me')).decks[0];
  const { id } = await (await log({ deckId: latest.id, version: latest.version })).json();
  await db.exec(`update decks set cards = '[]' where id = 'saved'`);
  const snapshot = await readGame(context('GET', undefined, id));
  expect(snapshot.headers.get('Cache-Control')).toBe('private, no-store');
  expect((await snapshot.json()).cards).toMatchObject([
    { cardId: 'mine', signature: true, quantity: 15 },
    { cardId: 'card', quantity: 3, signature: false },
  ]);
  actor = 'other';
  expect((await readGame(context('GET', undefined, id))).status).toBe(404);
  expect((await deleteGame(context('DELETE', undefined, id))).status).toBe(404);
});

it('records only the current locked roster once, with private snapshots per seat', async () => {
  const session = (await loadGameOptions('me')).sessions[0];
  expect(session.version).toBe(
    '2026-01-03T00:00:00.000Z|2026-01-01T00:00:00.000Z|2026-01-02T00:00:00.000Z'
  );
  expect((await loadGameOptions('other')).sessions).toEqual([]);
  const play = () => log({ sessionCode: session.code, players: [], version: session.version });
  actor = 'other';
  expect((await play()).status).toBe(403);
  actor = 'me';
  beforeRecord = "update session_participants set is_locked = false where id = 'b'";
  expect((await play()).status).toBe(409);
  await db.exec("update session_participants set is_locked = true where id = 'b'");
  beforeRecord = "update decks set name = 'Changed' where id = 'hidden-deck'";
  expect((await play()).status).toBe(409);
  expect((await play()).status).toBe(409);
  session.version = (await loadGameOptions('me')).sessions[0].version;
  const { id } = await (await play()).json();
  expect((await play()).status).toBe(409);
  expect((await loadGameOptions('me')).sessions).toEqual([]);
  actor = 'other';
  expect((await readGame(context('GET', undefined, id, 'hero=mine'))).status).toBe(404);
  const snapshot = await readGame(context('GET', undefined, id, 'hero=theirs'));
  expect((await snapshot.json()).cards).toMatchObject([{ cardId: 'theirs', signature: true }]);
  expect((await deleteGame(context('DELETE', undefined, id))).status).toBe(404);
  expect((await loadGameHistory('other', new URLSearchParams()))?.items).toMatchObject([
    {
      players: [
        { mine: false, deckId: null },
        { mine: true, deckId: 'hidden-deck' },
      ],
    },
  ]);
});

it('lets a host inspect each managed snapshot without counting a second personal result', async () => {
  await db.exec(`
    update decks set user_id = 'me' where id = 'hidden-deck';
    update session_participants set user_id = 'me', managed_name = 'Seat 2' where id = 'b';
  `);
  const { code, version } = (await loadGameOptions('me')).sessions[0];
  const { id } = await (await log({ sessionCode: code, version })).json();
  const first = await readGame(context('GET', undefined, id));
  const second = await readGame(context('GET', undefined, id, 'hero=theirs'));
  expect((await first.json()).cards[0].cardId).toBe('mine');
  expect((await second.json()).cards[0].cardId).toBe('theirs');
  const page = await loadGameHistory('me', new URLSearchParams());
  expect(page?.groups.Hero).toMatchObject([{ id: 'mine', wins: 1 }]);
  expect(page?.totals.wins).toBe(1);
});

it('keeps the finished campaign session available to log until a loss opens a retry', async () => {
  await db.exec(`update sessions set campaign_id = 'run' where id = 'room'`);
  const params = new URLSearchParams('campaign=run');
  const { code, version } = (await loadGameOptions('me')).sessions[0];
  expect(await loadGames('me', params)).toMatchObject({
    activeSession: { inviteCode: code, status: 'completed' },
  });
  expect((await log({ sessionCode: code, version, campaignId: 'run', won: false })).status).toBe(
    201
  );
  expect(await loadGames('me', params)).toMatchObject({
    activeSession: null,
    history: { campaign: { next: 'rhino', losses: 1 } },
  });
  const finished = (await getSessionByCode(code))!;
  expect(
    await call('mc_session_host', {
      ...sessionWrite(finished, 'me'),
      p_action: 'status',
      p_data: { status: 'building' },
    })
  ).toBe(true);
  expect(await loadGames('me', params)).toMatchObject({ activeSession: null });
});

it('permits a standalone result for an older campaign session only after the route moves on', async () => {
  await db.exec(`update sessions set campaign_id = 'run' where id = 'room'`);
  const { code, version } = (await loadGameOptions('me')).sessions[0];
  const play = (campaignId?: string) => log({ sessionCode: code, version, campaignId });
  expect((await play('hidden-run')).status).toBe(409);
  expect((await play()).status).toBe(409);
  expect((await log({ campaignId: 'run' })).status).toBe(201);
  expect((await play('run')).status).toBe(409);
  expect((await play()).status).toBe(201);
  expect(await loadCampaigns('me')).toMatchObject([{ wins: 1, losses: 0, next: 'klaw' }]);
});
