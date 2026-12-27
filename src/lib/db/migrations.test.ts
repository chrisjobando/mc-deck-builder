import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';

import { testDatabase } from '@/lib/db/testDatabase';

import type { Deck, DeckCard } from '@/lib/db';
import type { SavedDeck } from '@/lib/deckRequest';

const { call, db, migrate } = testDatabase();
const draft = {
  name: 'Test deck',
  heroCardId: 'h1',
  aspects: ['Justice'],
  cards: [{ cardId: 'c1', quantity: 1 }],
  sideboard: [{ cardId: 'c2', quantity: 2 }],
  description: 'Private notes',
};

beforeAll(async () => {
  await migrate(`
    insert into public.users(id,email,name,updated_at,"ownedPacks",is_admin) values
      ('legacy','owner@example.test','Kept name',now(),'{core,cap}',false),
      ('admin','admin@example.test','Admin',now(),'{}',true),
      ('case1','dup@example.test','One',now(),'{}',false),
      ('case2','DUP@example.test','Two',now(),'{}',false);
    insert into public.hero_cards(id,name,health) values ('h1','Test hero',10),('h2','Another hero',11);
    insert into public.hero_identities(id,hero_id,identity_type,name) values
      ('face','h1','hero','Test hero'),('face2','h2','hero','Another hero');
    insert into public.decks(id,name,hero_card_id,user_id,updated_at) values
      ('existing','Retained','h1','legacy',now());
    insert into public.campaigns(id,owner_id,name,pack_code,scenarios) values
      ('run','legacy','Existing campaign','core','{rhino,klaw}');
    insert into public.rules_documents(id,title,content) values ('rules','Rules','Preserve');
    insert into public.document_chunks(id,content,chunk_index,document_id,embedding)
      values ('chunk','Text',0,'rules',array_fill(1::real, array[768])::vector);
    insert into auth.users values ('00000000-0000-4000-8000-000000000001'),
      ('00000000-0000-4000-8000-000000000002');
    insert into realtime.messages values ('broadcast'), ('presence');
  `);
  await db.exec(`
    insert into public.users(id,email) values ('guest','guest@example.test');
  `);
}, 30000);

beforeEach(async () => {
  await db.exec('begin');
});
afterEach(async () => {
  await db.exec('rollback');
});
afterAll(async () => db.close());

it('creates one non-admin profile on confirmation and reuses it by Auth ID alone', async () => {
  const resolve = (email: string | null) =>
    call('mc_resolve_account', {
      p_auth_user_id: '00000000-0000-4000-8000-000000000001',
      p_email: email,
      p_name: 'Nova',
      p_image: null,
    });
  expect(await resolve(null)).toBeNull();
  const created = await resolve('Nova@Example.test');
  expect(created).toMatchObject({
    id: expect.any(String),
    email: 'nova@example.test',
    name: 'Nova',
    isAdmin: false,
    ownedPacks: [],
    collectionTracking: true,
  });
  expect(await resolve(null)).toEqual(created);
  expect(await resolve('nova@example.test')).toEqual(created);
});

it('preserves legacy IDs, data and vectors; rejects ambiguous, privileged and conflicting links', async () => {
  const link = (email: string | null, id = 1) =>
    call('mc_resolve_account', {
      p_auth_user_id: `00000000-0000-4000-8000-00000000000${id}`,
      p_email: email,
      p_name: 'Provider',
      p_image: null,
    });
  expect(await link(null)).toBeNull();
  expect(await link('dup@example.test')).toBeNull();
  expect(await link('admin@example.test')).toBeNull();
  expect(await link('Owner@Example.test')).toMatchObject({
    id: 'legacy',
    name: 'Kept name',
    ownedPacks: ['core', 'cap'],
  });
  expect(await link('changed@example.test')).toMatchObject({ id: 'legacy' });
  expect(await link('owner@example.test', 2)).toBeNull();
  expect(await call('mc_owned_deck', { p_id: 'existing', p_owner: 'legacy' })).toMatchObject({
    name: 'Retained',
  });
  expect(await call('mc_campaigns', { p_owner: 'legacy' })).toMatchObject([
    { id: 'run', archived: null, version: expect.any(String), next: 'rhino' },
  ]);
  expect(
    (await db.query('select vector_dims(embedding) as dims from document_chunks')).rows
  ).toEqual([{ dims: 768 }]);
});

it('keeps application RPCs and tables server-only and limits browser messages to invalidations', async () => {
  const exposed = await db.query(`
    select proname from pg_proc where pronamespace = 'public'::regnamespace and proname like 'mc\\_%'
      and (prosecdef or not coalesce(proconfig @> array['search_path=""'], false)
        or has_function_privilege('anon',oid,'execute') or has_function_privilege('authenticated',oid,'execute'))
    union all
    select relname from pg_class where relnamespace = 'public'::regnamespace and relkind='r'
      and (not relrowsecurity or has_table_privilege('anon',oid,'select,insert,update,delete')
        or has_table_privilege('authenticated',oid,'select,insert,update,delete'))
  `);
  expect(exposed.rows).toEqual([]);
  await db.exec('set local role anon');
  await db.exec(`set local realtime.topic='mc-session-ABC123'`);
  expect((await db.query('select * from realtime.messages')).rows).toEqual([]);
  await db.exec(`set local realtime.topic='mc-session-00000000-0000-4000-8000-000000000001'`);
  expect((await db.query('select * from realtime.messages')).rows).toEqual([
    { extension: 'broadcast' },
  ]);
  await expect(db.exec("insert into realtime.messages values ('broadcast')")).rejects.toMatchObject(
    { code: '42501' }
  );
});

it('returns complete catalogs beyond one API page and finds reprints without including unrelated cards', async () => {
  await db.exec(`
    insert into deck_cards(id,name,type,pack_code,quantity)
      select 'c'||n, 'Card '||n, 'event','core',1 from generate_series(1,1001) n;
    insert into deck_cards(id,name,type,pack_code,quantity) values ('alt','Card 1','event','cap',2);
  `);
  expect(await call('mc_cards', { p_scope: 'general' })).toHaveLength(1002);
  const matches = await call<DeckCard[]>('mc_cards', { p_scope: 'deck', p_ids: ['c1'] });
  expect(matches.map((c) => [c.id, c.packCode, c.quantity])).toEqual([
    ['alt', 'cap', 2],
    ['c1', 'core', 1],
  ]);
  expect(await call('mc_hero', { p_id: 'h1' })).toMatchObject({
    identities: [{ identityType: 'hero' }],
  });
});

it('updates starters atomically and exposes the same IDs to training and deck creation', async () => {
  const starter = {
    heroId: 'h1',
    aspects: draft.aspects,
    cards: draft.cards,
    sourceDecklistId: 12,
  };
  await call('mc_sync_starters', { p_rows: [starter] });
  expect(await call('mc_precon', { p_id: 'h1' })).toMatchObject(starter);
  expect(await call('mc_training_starters')).toMatchObject([
    { heroId: 'h1', aspects: draft.aspects, cards: draft.cards },
  ]);
  await db.exec('savepoint before_missing_hero');
  await expect(
    call('mc_sync_starters', {
      p_rows: [
        { ...starter, cards: [] },
        { ...starter, heroId: 'missing' },
      ],
    })
  ).rejects.toMatchObject({ code: '23503' });
  await db.exec('rollback to before_missing_hero');
  expect(await call('mc_hero', { p_id: 'h1' })).toMatchObject({ precon: { cards: draft.cards } });
});

it('guards deck visibility, owner changes, stale updates and deletes in SQL', async () => {
  const saved = await call<SavedDeck>('mc_save_deck', { p_owner: 'legacy', p_data: draft });
  const change = { p_id: saved.id, p_version: saved.updatedAt, p_data: { isPublic: true } };
  const view = (p_viewer: string | null) => call('mc_deck_view', { p_id: saved.id, p_viewer });
  expect(await view(null)).toBeNull();
  expect(await view('guest')).toBeNull();
  expect(await call('mc_save_deck', { ...change, p_owner: 'guest' })).toBeNull();
  const updated = await call<SavedDeck>('mc_save_deck', { ...change, p_owner: 'legacy' });
  expect(updated.updatedAt > saved.updatedAt).toBe(true);
  expect(await call('mc_save_deck', { ...change, p_owner: 'legacy' })).toBeNull();
  const visible = await view('guest');
  expect(visible).toMatchObject({ owner: false, author: 'Kept name', cards: draft.cards });
  expect(visible).not.toHaveProperty('userId');
  expect(await call('mc_delete_deck', { p_owner: 'guest', p_id: saved.id })).toBe(false);
});

it('rechecks roster revisions and hands off a private main-only copy with host approval', async () => {
  const code = 'ABC123';
  const session = () =>
    call<{
      participants: { deckId: string | null; id: string; managedName: string | null }[];
      revision: unknown[];
    }>('mc_session', { p_code: code });
  const created = await call<{ id: string }>('mc_session_create', {
    p_host: 'legacy',
    p_code: code,
    p_settings: { name: 'Room', collectionMode: 'combined', modularSetCodes: [] },
  });
  const initial = (await session()).revision;
  const write = async (p_actor = 'legacy') => ({
    p_code: code,
    p_actor,
    p_revision: (await session()).revision,
  });
  expect(
    await call('mc_session_seat', { ...(await write()), p_action: 'add', p_data: { name: 'Sam' } })
  ).toBe(true);
  const change = { p_action: 'status', p_data: { status: 'drafting' } };
  expect(
    await call('mc_session_host', { ...(await write()), ...change, p_revision: initial })
  ).toBe(false);
  expect(await call('mc_session_host', { ...(await write('guest')), ...change })).toBe(false);
  expect(await call('mc_session_host', { ...(await write()), ...change })).toBe(true);
  const build = { p_action: 'status', p_data: { status: 'building' } };
  expect(await call('mc_session_host', { ...(await write()), ...build })).toBe(false);
  const host = (await session()).participants.find((p) => p.managedName === null)!.id;
  expect(
    await call('mc_session_pick', {
      ...(await write()),
      p_seat: host,
      p_data: { heroCardId: 'h2', aspects: ['Justice'], isLocked: true },
    })
  ).toBe(200);
  const seat = (await session()).participants.find((p) => p.managedName === 'Sam')!.id;
  const target = { p_seat: seat };
  expect(
    await call('mc_session_pick', {
      ...(await write()),
      ...target,
      p_data: { heroCardId: 'h1', aspects: draft.aspects, isLocked: true },
    })
  ).toBe(200);
  expect(await call('mc_session_host', { ...(await write()), ...build })).toBe(true);
  const before = await write();
  const save = { ...before, ...target, p_mode: 'save', p_data: draft };
  const original = await call<SavedDeck>('mc_session_save', save);
  expect(await call('mc_session_save', save)).toBeNull();
  expect(
    await call('mc_save_deck', {
      p_id: original.id,
      p_version: original.updatedAt,
      p_owner: 'legacy',
      p_data: { aspects: ['Protection'] },
    })
  ).toBeNull();
  expect(
    await call('mc_session_seat', { ...(await write('guest')), ...target, p_action: 'request' })
  ).toBe(true);
  const approve = {
    ...target,
    p_action: 'approve',
    p_data: { cards: draft.cards, name: draft.name },
  };
  expect(await call('mc_session_seat', { ...(await write('guest')), ...approve })).toBe(false);
  expect(await call('mc_session_seat', { ...(await write()), ...approve })).toBe(true);
  const copy = (await session()).participants.find((p) => p.id === seat)!.deckId;
  expect(copy).not.toEqual(original.id);
  expect(await call<Deck>('mc_owned_deck', { p_owner: 'guest', p_id: copy })).toMatchObject({
    cards: draft.cards,
    sideboard: [],
    description: null,
    strategy: {},
    isPublic: false,
  });
  expect(await call('mc_owned_deck', { p_owner: 'legacy', p_id: original.id })).toMatchObject(
    draft
  );
  expect(await call('mc_session_list', { p_actor: 'guest' })).toMatchObject([{ inviteCode: code }]);
  expect(created.id).toBeTruthy();
});
