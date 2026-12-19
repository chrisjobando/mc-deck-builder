import { describe, expect, it } from 'vitest';

import { countOwned, groupPrintings } from '@/lib/cardPool';
import { parseImportSource, parseMarvelDeck, resolveImport } from '@/lib/deckImport';
import { createDeckCatalog, DeckInputError, prepareDeck, prepareDeckUpdate } from '@/lib/deckInput';
import { deckOwnership, summarizeDecks } from '@/lib/deckLibrary';

import type { Aspect } from '@/lib/db';

const card = {
  aspect: 'Justice',
  attack: null,
  attackConsequential: null,
  baseThreat: null,
  baseThreatFixed: false,
  baseThreatStar: false,
  cost: 1,
  deckLimit: 3,
  health: null,
  heroId: null,
  id: 'a',
  imageUrl: null,
  isPermanent: false,
  isUnique: false,
  name: 'Clear the Area',
  packCode: 'core',
  packName: 'Core',
  quantity: 1,
  resourceEnergy: 1,
  resourceMental: null,
  resourcePhysical: null,
  resourceWild: null,
  setPosition: null,
  setType: null,
  text: null,
  thwart: null,
  thwartConsequential: null,
  traits: null,
  type: 'event',
};
const hero = { id: '01001a', name: 'Spider-Man', isMultiAspect: false };
const options = { heroCardId: hero.id, aspects: ['Justice'] satisfies Aspect[], name: 'Test' };
const pool = groupPrintings([
  card,
  { ...card, id: 'b', packCode: 'other', quantity: 2 },
  { ...card, id: 'c', name: 'Backflip', heroId: hero.id, setType: 'hero', quantity: 2 },
  { ...card, id: 'd', name: 'Ally', isUnique: true },
  { ...card, id: 'e', name: 'Ally', resourceEnergy: 0, resourceWild: 1 },
]);
const catalog = createDeckCatalog(pool, [hero]);

it('checks the hero kit and combined deck and sideboard copies without changing legality', () => {
  const library = {
    cards: pool,
    decks: [
      {
        ...options,
        id: 'saved',
        isPublic: false,
        updatedAt: new Date(),
        cards: [{ cardId: 'a', quantity: 1 }],
        sideboard: [{ cardId: 'b', quantity: 2 }],
      },
    ],
    heroes: [
      { ...hero, aliases: [], imageUrl: null, packCode: 'other', packName: 'Other', slug: 'test' },
    ],
  };
  expect(summarizeDecks(library)[0].ownership).toBeNull();
  expect(summarizeDecks(library, new Set(['core']))[0]).toMatchObject({
    status: 'Draft',
    ownership: {
      missingHero: { name: hero.name, pack: 'Other' },
      missing: [
        {
          name: card.name,
          owned: 1,
          quantity: 3,
          products: [
            { name: 'Core Set', copies: 1, owned: true },
            { name: 'other', copies: 2, owned: false },
          ],
        },
      ],
    },
  });
  expect(summarizeDecks(library, new Set(['other']))[0]).toMatchObject({
    status: 'Draft',
    ownership: { missing: [], missingHero: null },
  });
  expect(
    deckOwnership(
      library.heroes[0],
      [{ cardId: 'unknown', quantity: 1 }],
      catalog.cardLookup,
      new Set(['other'])
    )
  ).toEqual({ unavailable: true });
});

it('allows unpublishing a legacy deck but validates its cards before publishing again', async () => {
  const deck = { ...options, cards: [{ cardId: 'unknown', quantity: 1 }] };
  const load = async () => catalog;
  await expect(
    prepareDeckUpdate(deck, { isPublic: false, userId: 'other' }, load)
  ).resolves.toEqual({ isPublic: false });
  await expect(prepareDeckUpdate(deck, { isPublic: true }, load)).rejects.toThrow(DeckInputError);
  await expect(
    prepareDeckUpdate(deck, { isPublic: false, cards: deck.cards }, load)
  ).rejects.toThrow(DeckInputError);
});

describe('deck imports', () => {
  it('distinguishes an unavailable source hero from a missing choice', () => {
    const list = parseMarvelDeck({ id: 1, hero_code: 'unknown', slots: { a: 1 } }, 1);
    expect(() => resolveImport(list, options, catalog)).toThrow(/not available/);
    const missing = parseMarvelDeck(
      { id: 1, hero_code: '', meta: { aspect: 'leadership' }, slots: { a: 1 } },
      1
    );
    expect(resolveImport(missing, options, catalog).data).toMatchObject(options);
  });

  it('summarizes a private import with its kit once, excluding sideboard and set-aside cards', () => {
    const { data } = resolveImport(
      parseMarvelDeck({ id: 1, slots: { a: 1, b: 2, c: 2 } }, 1),
      options,
      catalog
    );
    const deck = {
      ...data,
      id: 'saved',
      updatedAt: new Date(),
      sideboard: [{ cardId: 'd', quantity: 1 }],
    };
    const summaries = summarizeDecks({
      cards: [...pool, { ...pool[1], id: 'extra', allIds: ['extra'], isPermanent: true }],
      decks: [
        deck,
        { ...deck, id: 'old', isPublic: true, cards: [{ cardId: 'missing', quantity: 1 }] },
        { ...deck, id: 'bad', cards: null },
      ],
      heroes: [
        {
          ...hero,
          aliases: [],
          slug: 'spider-man',
          imageUrl: null,
          packCode: 'core',
          packName: 'Core',
        },
      ],
    });
    expect(summaries).toMatchObject([
      { id: 'saved', total: 5, status: 'Draft', isPublic: false },
      { id: 'old', total: 3, status: 'Needs edits', isPublic: true },
      { id: 'bad', total: undefined, status: 'Unavailable' },
    ]);
  });

  it.each([
    ['42', 'decklist'],
    ['https://marvelcdb.com/decklist/view/42/example-1.0', 'decklist'],
    ['https://www.marvelcdb.com/deck/view/42?share=true', 'deck'],
  ])('maps %s to a fixed MarvelCDB public endpoint', (input, kind) => {
    expect(parseImportSource(input)).toMatchObject({
      url: `https://marvelcdb.com/api/public/${kind}/42`,
    });
  });

  it('rejects other hosts and mismatched deck responses', () => {
    expect(() => parseImportSource('https://example.org/deck/view/42')).toThrow(DeckInputError);
    expect(() => parseMarvelDeck({ id: 41, slots: { a: 1 } }, 42)).toThrow(DeckInputError);
  });

  it('accepts missing aspect choices on retry for a multi-aspect list', () => {
    const multi = createDeckCatalog(pool, [{ ...hero, isMultiAspect: true }]);
    const list = parseMarvelDeck(
      { id: 1, hero_code: hero.id, meta: { aspect: 'justice' }, slots: { c: 2 } },
      1
    );
    expect(() => resolveImport(list, {}, multi)).toThrow(/Choose a hero and aspects/);
    const aspects = ['Justice', 'Leadership'];
    expect(resolveImport(list, { aspects }, multi).data.aspects).toEqual(aspects);
  });

  it('collapses reprints without losing per-pack quantities or storing signature cards', () => {
    const list = parseMarvelDeck(
      {
        id: 1,
        name: 'Sample',
        hero_code: hero.id,
        meta: '{"aspect":"justice"}',
        slots: { a: 1, b: 2, c: 2 },
      },
      1
    );
    const { data, validation } = resolveImport(list, { isPublic: true }, catalog);
    expect(data).toMatchObject({
      cards: [{ cardId: 'a', quantity: 3 }],
      isPublic: false,
      name: 'Sample',
    });
    expect(validation.totalCards).toBe(5);
    expect(countOwned(pool[0], new Set())).toBe(1);
    expect(countOwned(pool[0], new Set(['core', 'other']))).toBe(3);
  });

  it.each([
    '3x Clear the Area',
    'clear the area x3',
    '3 Clear the Area',
    'Clear the Area\n2x Clear the Area',
  ])('accepts %s', (text) => {
    const list = parseImportSource(text);
    if (list.kind === 'remote') throw new Error('Expected text');
    expect(resolveImport(list, options, catalog).data.cards).toEqual([
      { cardId: 'a', quantity: 3 },
    ]);
  });

  it('reports all ambiguous and unknown names, and requires missing hero/aspect choices', () => {
    const list = parseImportSource('1x Ally\n1x Missing');
    if (list.kind === 'remote') throw new Error('Expected text');
    expect(() => resolveImport(list, {}, catalog)).toThrow(/Choose a hero/);
    expect(() => resolveImport(list, options, catalog)).toThrow(
      expect.objectContaining({
        details: { unresolved: ['Missing'], ambiguous: [{ name: 'Ally', candidates: ['d', 'e'] }] },
      })
    );
  });

  it.each(
    [
      [
        { cardId: 'a', quantity: 2 },
        { cardId: 'b', quantity: 2 },
      ],
      [{ cardId: 'c', quantity: 1 }],
      [{ cardId: 'd', quantity: 2 }],
      [{ cardId: 'missing', quantity: 1 }],
      [{ cardId: 'a', quantity: -1 }],
      [{ cardId: 'a', quantity: 1.5 }],
    ].map((cards) => ({ cards }))
  )('rejects illegal entries on both save paths: $cards', ({ cards }) => {
    expect(() => prepareDeck({ ...options, cards }, catalog)).toThrow(DeckInputError);
    expect(() => prepareDeck({ ...options, sideboard: cards }, catalog)).toThrow(DeckInputError);
  });
});
