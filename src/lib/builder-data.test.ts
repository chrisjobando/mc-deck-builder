import { beforeEach, expect, it, vi } from 'vitest';

import { defaultFilters, filterBrowseCards } from '@/components/browse/filters';
import {
  loadBrowseCards,
  loadBuilderHero,
  loadCollectionCards,
  loadCollectionHeroes,
  loadDeckCatalog,
  loadHeroGrid,
} from '@/lib/builder-data';
import { resolveImport } from '@/lib/deckImport';
import { DeckInputError, prepareDeck } from '@/lib/deckInput';
import { GET } from '@/routes/api/browse/heroes/+server';
import { POST } from '@/routes/api/builder/save/+server';
import { PUT } from '@/routes/api/decks/[id]/+server';
import { createRequestEvent } from '@/test/requestEvent';

import type { BrowseCard } from '@/lib/builder-data';
import type { DeckCatalog } from '@/lib/deckInput';

const db = vi.hoisted(() => ({
  cards: vi.fn(),
  create: vi.fn(),
  deck: vi.fn(),
  hero: vi.fn(),
  heroes: vi.fn(),
  update: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({ requireAuth: async () => ({ id: 'owner' }) }));
vi.mock('@/lib/db', () => ({
  rpc(name: string, args: Record<string, unknown> = {}) {
    if (name === 'mc_cards') return db.cards(args);
    if (name === 'mc_owned_deck') return db.deck(args);
    if (name === 'mc_hero') return db.hero(args);
    if (name === 'mc_save_deck') return args.p_id ? db.update(args) : db.create(args);
    if (name === 'mc_heroes') return db.heroes(args);
    if (name === 'mc_browse_facets')
      return {
        heroPacks: ['Hero pack'],
        heroTypes: ['upgrade'],
        releases: [
          { code: 'core', name: 'Core' },
          { code: 'a', name: 'Another' },
          { code: 'kit', name: 'Hero pack' },
        ],
      };
    throw new Error(name);
  },
}));

const base = {
  aspect: 'Justice',
  cost: 1,
  deckLimit: 3,
  heroId: null,
  id: 'a',
  imageUrl: null,
  isPermanent: false,
  isUnique: false,
  name: 'Title',
  packCode: 'core',
  packName: 'Core',
  quantity: 3,
  resourceEnergy: 1,
  resourceMental: null,
  resourcePhysical: null,
  resourceWild: null,
  setPosition: null,
  setType: null,
  text: 'Remove threat.',
  traits: 'Thwart.',
  type: 'event',
};
const draft = {
  heroCardId: 'dual',
  name: 'First',
  aspects: ['Justice', 'Leadership'],
  cards: [
    { cardId: 'a', quantity: 1 },
    { cardId: 'b', quantity: 1 },
    { cardId: 'lead', quantity: 2 },
  ],
  sideboard: [{ cardId: 'side', quantity: 1 }],
};
const general = [
  base,
  { ...base, id: 'b', packCode: 'a', packName: 'Another', quantity: 2, imageUrl: 'art' },
  { ...base, id: 'variant', resourceEnergy: 2 },
  { ...base, id: 'lead', name: 'Lead', aspect: 'Leadership' },
  { ...base, id: 'side', name: 'Side', aspect: 'Basic' },
  { ...base, id: 'attack', name: 'Attack', aspect: 'Aggression', traits: 'Attack.' },
];
const kit = {
  ...base,
  id: 'kit',
  heroId: 'dual',
  name: 'Heroic',
  packCode: 'kit',
  packName: 'Hero pack',
  quantity: 1,
  setPosition: 1,
  setType: 'hero',
  type: 'upgrade',
};
const heroRows = [
  kit,
  { ...kit, id: 'copy', setPosition: 2, resourceEnergy: 0, resourceWild: 1 },
  { ...kit, id: 'extra', name: 'Set aside', isPermanent: true },
  { ...kit, id: 'other', heroId: 'other', name: 'Other' },
];
const rows = [...general, ...heroRows, { ...base, id: 'orphan', setType: 'Invocation' }];

function context(method: string, body?: unknown) {
  return createRequestEvent({
    params: { id: 'saved' },
    request: new Request('http://localhost/', { method, body: JSON.stringify(body) }),
  });
}

function result(input: Record<string, unknown>, catalog: DeckCatalog) {
  try {
    return prepareDeck(input, catalog);
  } catch (error) {
    if (!(error instanceof DeckInputError)) throw error;
    return { message: error.message, status: error.status, details: error.details };
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  db.heroes.mockResolvedValue([
    { id: 'dual', name: 'Dual', isMultiAspect: true },
    { id: '18001a', name: 'Exception', isMultiAspect: false },
  ]);
  db.cards.mockImplementation(({ p_scope, p_ids = [], p_heroes = [] }) => {
    if (p_scope === 'heroes') return heroRows;
    if (p_scope === 'general') return general;
    if (p_scope === 'deck') {
      const names = rows.filter((row) => p_ids.includes(row.id)).map((row) => row.name);
      return rows.filter((row) => p_heroes.includes(row.heroId) || names.includes(row.name));
    }
    return [...general, ...heroRows.filter((row) => p_heroes.includes(row.heroId))];
  });
});

it.each([
  { handSize: 6, identityType: 'hero', imageUrl: 'hero-art' },
  { handsize: 6, identitytype: 'hero', imageurl: 'hero-art' },
])('normalizes catalog identity aliases without changing the hero or starter', async (identity) => {
  db.hero.mockResolvedValue({
    id: 'hero',
    name: 'Hero',
    identities: [{ id: 'face', name: 'Hero', ...identity }],
    precon: { aspects: ['Justice'], cards: [{ cardId: 'a', quantity: 1 }] },
  });
  const setup = await loadBuilderHero('hero');
  expect(setup?.hero.identities).toEqual([
    { id: 'face', name: 'Hero', handSize: 6, identityType: 'hero', imageUrl: 'hero-art' },
  ]);
  expect(setup?.precon).toEqual({
    aspects: ['Justice'],
    cards: [{ cardId: 'a', quantity: 1 }],
  });
});

it('reports malformed catalog identities instead of rendering a broken hero', async () => {
  db.hero.mockResolvedValue({
    id: 'hero',
    name: 'Hero',
    identities: [{ id: 'face', handsize: null, imageurl: null }],
    precon: null,
  });
  await expect(loadBuilderHero('hero')).rejects.toThrow('invalid identity');
});

it('loads general rows and complete pack facets first, then restores hero stacks without changing reprint quantities', async () => {
  const { cards, heroPacks, heroTypes } = await loadBrowseCards();
  expect(db.cards).toHaveBeenCalledExactlyOnceWith({ p_scope: 'general' });
  expect(heroPacks).toEqual(['Hero pack']);
  expect(heroTypes).toEqual(['upgrade']);
  expect(cards[0]).toMatchObject({
    id: 'b',
    packs: ['Core', 'Another'],
    quantitiesByPack: { Core: 3, Another: 2 },
  });
  expect(cards[0]).not.toHaveProperty('allIds');
  const response = await GET(context('GET'));
  expect(response.headers.get('cache-control')).toBe('no-store');
  const heroes: BrowseCard[] = await response.json();
  expect(heroes.map(({ id }) => id)).toEqual(['kit', 'copy', 'extra', 'other']);
  const owned = new Set(['Another']);
  const choices = { ...defaultFilters(), ownedOnly: true, packs: new Set(['Another']) };
  const selected = filterBrowseCards(cards, heroes, owned, choices);
  expect(selected.map((stack) => stack.length)).toEqual([2]);
  const filters = { ...defaultFilters(), aspects: new Set(['Leadership']), search: ' heroic ' };
  expect(filterBrowseCards(cards, heroes, owned, filters)).toEqual([]);
  const included = { ...filters, includeHeroes: true };
  expect(filterBrowseCards(cards, heroes, owned, included)[0].map(({ id }) => id)).toEqual([
    'kit',
    'copy',
  ]);
  expect(filterBrowseCards(cards, heroes, owned, { ...included, ownedOnly: true })).toEqual([]);
  const collection = await loadCollectionCards();
  expect(collection[0]).toEqual({ id: 'b', name: 'Title', packCodes: ['a', 'core'] });
  expect(collection[1].id).toBe('variant');
});

it('keeps aliases, Core ownership and starter presence separate from hero eligibility', async () => {
  db.heroes.mockResolvedValue([
    {
      id: '31001a',
      name: 'Suit',
      packCode: 'spdr',
      starter: true,
      identities: [
        { identityType: 'hero_1', name: 'Suit', imageUrl: 'suit' },
        { identityType: 'alter_ego', name: 'Peni Parker', imageUrl: 'peni' },
      ],
    },
    { id: 'core', name: 'Core hero', packCode: 'core', identities: [], starter: false },
  ]);
  expect(await loadHeroGrid(['other'])).toMatchObject([
    { name: 'SP//dr', owned: false, starter: true, imageUrl: 'suit' },
    { owned: true, starter: false },
  ]);
  expect((await loadHeroGrid([]))[0]).not.toHaveProperty('owned');
  expect((await loadCollectionHeroes())[0]).toEqual({
    name: 'SP//dr',
    aliases: ['Suit', 'Peni Parker'],
    imageUrl: 'suit',
    packCode: 'spdr',
  });
});

it('matches full-catalog validation and errors, including aliases, signatures and off-aspect rules', async () => {
  const full = await loadDeckCatalog('dual');
  const scoped = await loadDeckCatalog('dual', draft);
  expect(scoped.cardLookup.has('variant')).toBe(false);
  expect(scoped.cardLookup.get('a')?.allIds).toEqual(['a', 'b']);
  expect(prepareDeck(draft, scoped).validation.totalCards).toBe(6);
  expect(() =>
    resolveImport({ kind: 'text', entries: [{ key: 'Title', quantity: 1 }] }, draft, full)
  ).toThrow(/ambiguous/);
  for (const patch of [
    {},
    { sideboard: 'invalid' },
    { cards: [{ cardId: 'lead', quantity: 0 }] },
    { cards: draft.cards.slice(1) },
    ...['kit', 'extra', 'other', 'orphan', 'unknown', 'attack', 'a'].map((cardId) => ({
      sideboard: [{ cardId, quantity: 4 }],
    })),
  ]) {
    const input = { ...draft, ...patch };
    expect(result(input, await loadDeckCatalog('dual', input))).toEqual(result(input, full));
  }
  const exception = {
    ...draft,
    heroCardId: '18001a',
    aspects: ['Justice'],
    cards: [{ cardId: 'attack', quantity: 1 }],
  };
  expect(prepareDeck(exception, await loadDeckCatalog('18001a', exception))).toEqual(
    prepareDeck(exception, await loadDeckCatalog('18001a'))
  );
});

it('scopes create and merged publication reads and skips card work for metadata edits', async () => {
  const updatedAt = new Date('2026-01-01').toISOString();
  db.create.mockResolvedValue({ id: 'saved', updatedAt });
  db.deck.mockResolvedValue({ ...draft, userId: 'owner', updatedAt });
  db.update.mockResolvedValue({ updatedAt });
  expect((await POST(context('POST', draft))).status).toBe(201);
  expect(db.create.mock.calls[0][0].p_data.cards).toEqual([
    { cardId: 'b', quantity: 2 },
    draft.cards[2],
  ]);
  expect((await PUT(context('PUT', { isPublic: true }))).status).toBe(204);
  const ids = db.cards.mock.calls.map(([{ p_ids }]) => p_ids);
  expect(ids).toEqual([
    ['a', 'b', 'lead', 'side'],
    ['a', 'b', 'lead', 'side'],
  ]);
  db.cards.mockClear();
  expect((await PUT(context('PUT', { name: 'Edited' }))).status).toBe(204);
  expect(db.cards).not.toHaveBeenCalled();
});
