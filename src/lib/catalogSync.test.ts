import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('dotenv/config', () => ({}));
vi.mock('node:fs', () => ({
  existsSync: () => true,
  readFileSync: () => artwork,
  writeFileSync: writeReport,
}));
vi.mock('postgres', () => ({
  default: () =>
    Object.assign(
      (input: unknown, ...values: unknown[]) =>
        Array.isArray(input) && 'raw' in input ? query(input.join('?').trim(), ...values) : input,
      { end: vi.fn() }
    ),
}));
vi.mock('@/lib/builder-data', () => ({ loadDeckCatalog: () => ({ cards: [] }) }));
vi.mock('@/lib/db', () => ({ prisma: { $disconnect: vi.fn(), $transaction: transaction } }));

const argv = process.argv;
let artwork = '';
const exitCode = process.exitCode;
const pack = { code: 'base', name: 'Base', position: 1, available: '', known: 1, total: 1 };
const query = vi.fn<(text: string, ...values: unknown[]) => unknown>();
const request = vi.fn<(url: string) => Response>();
const transaction = vi.fn();
const writeReport = vi.fn();

async function sync(...args: string[]) {
  vi.resetModules();
  process.argv = [...argv.slice(0, 2), ...args];
  await import('../../scripts/sync-cards');
  expect(process.exitCode).toBe(0);
}

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.stubGlobal('fetch', request);
  vi.stubEnv('DATABASE_URL', 'fixture');
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  process.exitCode = 0;
  artwork = '';
  query.mockReturnValue([]);
});

afterEach(() => {
  process.argv = argv;
  process.exitCode = exitCode;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('keeps partial pack visits additive without marking new or changed packs complete', async () => {
  const current = new Map<string, string>();
  const packs = [pack, { ...pack, code: 'other' }];
  const visited: string[] = [];
  request.mockImplementation((url) => {
    if (url.endsWith('/packs/')) return Response.json(packs);
    visited.push(url.split('/').at(-1)!);
    return Response.json([]);
  });
  query.mockImplementation((text, ...args) => {
    if (text.startsWith('SELECT code'))
      return [...current].map(([code, data_hash]) => ({ code, data_hash }));
    if (text.startsWith('INSERT INTO synced_packs')) current.set(String(args[0]), String(args[6]));
    return [];
  });
  await sync();
  visited.length = 0;
  packs[1].known++;
  packs.push({ ...pack, code: 'new' });
  await sync('--pack', 'base', '--only', 'deck');
  expect(visited.splice(0)).toEqual(['base', 'other', 'new']);
  await sync();
  expect(visited.splice(0)).toEqual(['other', 'new']);
  await sync();
  expect(visited).toEqual([]);
  await sync('--force');
  expect(visited).toEqual(['base', 'other', 'new']);
});

it('checks cleanup candidates in preview and resolves parents even when the hero phase is off', async () => {
  const card = {
    card_set_code: 'kit',
    card_set_parent_code: 'parent',
    card_set_type_name_code: 'hero_special',
    code: 'signature',
    faction_code: 'justice',
    name: 'Kit event',
    pack_code: pack.code,
    pack_name: pack.name,
    type_code: 'event',
  };
  const modular = { ...card, code: 'old', card_set_type_name_code: 'modular' };
  request.mockImplementation((url) =>
    Response.json(url.endsWith('/packs/') ? [pack] : [card, modular])
  );
  query.mockImplementation((text, ...args) => {
    if (text.includes('FROM hero_cards') && (args[1] as string[]).includes('parent'))
      return [{ id: 'hero-id', card_set_code: 'parent' }];
    if (args[0] === 'deck_cards' && (args[1] as string[]).includes('old'))
      return [{ id: 'old', data_hash: null }];
    return [];
  });
  await sync('--only', 'deck', '--dry-run');
  expect(query.mock.calls.every(([text]) => text.startsWith('SELECT'))).toBe(true);
  expect(console.log).toHaveBeenCalledWith(expect.stringContaining('Would remove 1'));
  await sync('--only', 'deck');
  const inserts = query.mock.calls.filter(([text]) => text.startsWith('INSERT'));
  expect(inserts).toHaveLength(1);
  expect(inserts[0]).toEqual(expect.arrayContaining(['signature', 'hero-id', 'Justice']));
});

it('revisits encounter labels, pack names and art without rewriting unchanged records', async () => {
  const card = {
    card_set_code: 'villain',
    card_set_name: '',
    card_set_type_name_code: 'villain',
    code: 'v',
    faction_code: 'encounter',
    imagesrc: '/old.jpg',
    name: 'Opponent',
    pack_code: pack.code,
    pack_name: pack.name,
    type_code: 'villain',
  };
  request.mockImplementation((url) =>
    Response.json(url.endsWith('/packs/') ? [pack] : [card, { ...card, faction_code: 'hero' }])
  );
  const rows: unknown[] = [];
  query.mockImplementation((text, row) => {
    if (text.startsWith('SELECT id, data_hash')) return rows.slice(-1);
    if (text.startsWith('INSERT INTO encounter_cards')) rows.push(row);
    if (text.startsWith('UPDATE')) return { count: 0 };
    return [];
  });
  await sync();
  card.card_set_name = 'Set';
  await sync();
  card.pack_name = 'Revised';
  await sync();
  card.imagesrc = '/new.jpg';
  await sync();
  await sync();
  expect(rows).toHaveLength(4);
  expect(rows[3]).toMatchObject({
    set_name: 'Set',
    pack_name: 'Revised',
    image_url: 'https://marvelcdb.com/new.jpg',
  });
  artwork = 'encounter_card | v | - | villain | Opponent | https://example.org/alternate.jpg';
  await sync();
  expect(rows[4]).toMatchObject({ image_url: 'https://example.org/alternate.jpg' });
});

it('groups overrides by target, keeps the last URL, and skips writes in images-only previews', async () => {
  artwork = [
    'deck_card | a | - | event | A | old',
    'deck_card | b | - | event | B | image',
    'deck_card | a | - | event | A | new',
    'hero_identity | c | - | hero | C | face',
    'other | d | - | hero | D | ignored',
  ].join('\n');
  query.mockReturnValue({ count: 1 });
  await sync('--images-only', '--dry-run');
  expect(query).not.toHaveBeenCalled();
  await sync('--images-only');
  expect(request).not.toHaveBeenCalled();
  expect(query).toHaveBeenCalledTimes(2);
  expect(query).toHaveBeenCalledWith(expect.stringContaining('IS DISTINCT FROM'), 'deck_cards', [
    ['a', 'new'],
    ['b', 'image'],
  ]);
  expect(console.log).toHaveBeenCalledWith(expect.stringContaining('Updated 2 differing'));
});

it('reports kit printings individually but lets general reprints share artwork', async () => {
  const card = { name: 'Sample', type: 'event', quantity: 1 };
  query.mockReturnValueOnce([
    { ...card, id: 'a', heroId: 'kit', imageUrl: 'image' },
    { ...card, id: 'b', heroId: 'kit' },
    { ...card, id: 'c', setType: 'special' },
    { ...card, id: 'd' },
    { ...card, id: 'e', imageUrl: 'image' },
  ]);
  await import('../../scripts/find-missing-images.mjs');
  const report = writeReport.mock.calls[0][1];
  expect(report).toContain('deck_card | b |');
  expect(report).toContain('deck_card | c |');
  expect(report).not.toContain('deck_card | d |');
});

it('reports all missing starter lists in preview, but aborts a write before its transaction', async () => {
  request.mockReturnValueOnce(new Response(null, { status: 404 }));
  request.mockImplementation(() => new Response(null, { status: 410 }));
  process.argv = [...argv.slice(0, 2), '--dry-run'];
  await import('../../scripts/sync-precons');
  expect(console.error).toHaveBeenCalledWith(expect.stringContaining('HTTP 404'));
  expect(console.error).toHaveBeenCalledWith(expect.stringContaining('HTTP 410'));
  expect(process.exitCode).toBe(1);
  vi.resetModules();
  process.argv = argv.slice(0, 2);
  await expect(import('../../scripts/sync-precons')).rejects.toThrow('HTTP 410');
  expect(transaction).not.toHaveBeenCalled();
});

it('still stops the entire preview on a long Retry-After', async () => {
  request.mockReturnValue(new Response(null, { status: 429, headers: { 'retry-after': '61' } }));
  process.argv = [...argv.slice(0, 2), '--dry-run'];
  await expect(import('../../scripts/sync-precons')).rejects.toThrow('retry after 61');
  expect(request).toHaveBeenCalledTimes(1);
  expect(transaction).not.toHaveBeenCalled();
});
