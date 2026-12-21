import { describe, expect, it } from 'vitest';

import { countOwned, groupPrintings } from '@/lib/cardPool';
import { previewPickChange } from '@/lib/changePick';
import {
  parseImportSource,
  parseMarvelDeck,
  resolveBuilderImport,
  resolveImport,
} from '@/lib/deckImport';
import {
  createDeckCatalog,
  DeckInputError,
  parseStrategy,
  prepareDeck,
  prepareDeckUpdate,
} from '@/lib/deckInput';
import { deckOwnership, summarizeDecks } from '@/lib/deckLibrary';
import {
  hasStrategy,
  strategyCards,
  strategyIds,
  strategyOdds,
  substitutionStatus,
} from '@/lib/deckStrategy';
import { drawPile } from '@/lib/openingHand';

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

describe('changing hero or aspects', () => {
  const basic = { ...card, id: 'basic', name: 'Basic card', aspect: 'Basic' };
  const second = { ...card, id: 'second', name: 'Second card', aspect: 'Leadership' };
  const cards = [
    { cardId: 'a', quantity: 3 },
    { cardId: 'second', quantity: 2 },
    { cardId: 'basic', quantity: 2 },
  ];
  const destination = createDeckCatalog([...pool, ...groupPrintings([basic, second])], [hero]);

  it('keeps compatible cards in both piles without mutating the original or storing signatures', () => {
    const input = { ...options, cards, sideboard: cards };
    const result = previewPickChange(input, destination);
    expect(result.cards).toEqual([cards[0], cards[2]]);
    expect(result.sideboard).toEqual(result.cards);
    expect(result.totalCards).toBe(7);
    expect(input.cards).toHaveLength(3);
    expect(() => previewPickChange({ ...input, aspects: [] }, destination)).toThrow(
      /required aspects/
    );
  });

  it('balances only the main deck and applies a new hero’s copy limit to both piles', () => {
    const dual = { ...hero, id: '04031a', isMultiAspect: true };
    const warlock = { ...hero, id: '21031a', isMultiAspect: true };
    const heroes = createDeckCatalog(destination.cards, [dual, warlock]);
    const input = {
      ...options,
      heroCardId: dual.id,
      aspects: ['Justice', 'Leadership'],
      cards,
      sideboard: [cards[0]],
    };
    const result = previewPickChange(input, heroes);
    expect(result.cards).toEqual([{ cardId: 'a', quantity: 2 }, cards[1], cards[2]]);
    expect(result.sideboard).toEqual([cards[0]]);
    const changed = previewPickChange(
      { ...input, heroCardId: warlock.id, aspects: [...input.aspects, 'Protection', 'Aggression'] },
      heroes
    );
    expect(changed.cards).toEqual([{ cardId: 'basic', quantity: 1 }]);
    expect(changed.sideboard).toEqual([{ cardId: 'a', quantity: 1 }]);
  });

  it('keeps the first six eligible off-aspect events per pile for Gamora', () => {
    const gamora = { ...hero, id: '18001a' };
    const events = groupPrintings(
      ['one', 'two', 'three'].map((id) => ({ ...card, id, name: id, traits: 'Attack.' }))
    );
    const entries = events.map(({ id }) => ({ cardId: id, quantity: 3 }));
    const result = previewPickChange(
      {
        ...options,
        heroCardId: gamora.id,
        aspects: ['Protection'],
        cards: entries,
        sideboard: entries,
      },
      createDeckCatalog(events, [gamora])
    );
    expect(result.cards).toEqual(entries.slice(0, 2));
    expect(result.sideboard).toEqual(result.cards);
  });
});

describe('deck strategy', () => {
  const cards = [
    { cardId: 'a', quantity: 2 },
    { cardId: 'd', quantity: 1 },
  ];
  const input = {
    aspects: options.aspects,
    hero,
    heroCardCount: 2,
    cardLookup: catalog.cardLookup,
    deck: cards,
    handSize: 2,
    pile: drawPile(cards, catalog.cardLookup, [pool[1]]),
  };
  it('saves guide metadata separately and preserves it on unrelated edits', async () => {
    const guide = {
      description: 'Use @[Clear the Area](b).',
      strategy: parseStrategy({
        archetypes: ['Control'],
        priorities: ['b'],
        multiplayer: 'Work together.',
        combos: [{ cards: ['b', 'c'], note: 'Follow with @[Ally](d).' }],
        substitutions: [{ from: 'a', to: 'e', note: 'An alternative.' }],
      }),
    };
    const { data } = prepareDeck({ ...options, cards, ...guide }, catalog);
    expect(data).toMatchObject({ ...guide, cards, sideboard: [] });
    expect(strategyIds(guide.description, guide.strategy).sort()).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
    ]);
    const load = async () => catalog;
    expect(await prepareDeckUpdate(data, { cards }, load)).toEqual({ cards });
    expect(await prepareDeckUpdate(data, { strategy: {}, description: null }, load)).toEqual({
      strategy: parseStrategy(),
      description: null,
    });
    expect(hasStrategy({ description: null, strategy: parseStrategy() })).toBe(false);
    expect(hasStrategy({ description: 'Legacy overview', strategy: parseStrategy() })).toBe(true);
  });

  it.each([
    { priorities: ['a', 'a'] },
    { combos: [{ cards: ['a'], note: '' }] },
    { substitutions: [{ from: 'a', to: 'a', note: '' }] },
    { early: 42 },
    { archetypes: ['invalid'] },
  ])('rejects malformed guide data on both save paths: %j', async (strategy) => {
    expect(() => prepareDeck({ ...options, cards, strategy }, catalog)).toThrow(DeckInputError);
    await expect(prepareDeckUpdate(options, { strategy }, async () => catalog)).rejects.toThrow(
      DeckInputError
    );
  });

  it('checks the combined reference limit even when only one guide field is updated', async () => {
    const description = Array.from({ length: 150 }, (_, i) => `@[Card](${i})`).join(' ');
    const strategy = { priorities: ['a'] };
    await expect(
      prepareDeckUpdate({ ...options, description }, { strategy }, async () => catalog)
    ).rejects.toThrow(/150/);
    await expect(
      prepareDeckUpdate({ ...options, strategy }, { description }, async () => catalog)
    ).rejects.toThrow(/150/);
    expect(
      await prepareDeckUpdate(
        { ...options, description },
        { description: null, strategy },
        async () => catalog
      )
    ).toMatchObject({ description: null, strategy });
  });

  it('keeps main deck references available without draw odds for an oversized draft', () => {
    const draft = {
      ...input,
      deck: [{ cardId: 'b', quantity: 49 }],
      sideboard: [{ cardId: 'd', quantity: 1 }],
      pile: null,
    };
    expect(
      strategyCards(draft)
        .map((card) => card.id)
        .sort()
    ).toEqual(['a', 'c']);
    expect(strategyOdds(draft, ['a'], 'any')).toBeNull();
  });

  it('uses the actual pile for any-priority and all-combo odds, including reprints and signatures', () => {
    expect(strategyOdds(input, ['b', 'c'], 'any')).toBe(1);
    expect(strategyOdds(input, ['b', 'c'], 'all')).toBeCloseTo(4 / 10);
    expect(strategyOdds(input, ['unknown'], 'any')).toBeNull();
    expect(strategyOdds(input, ['e'], 'all')).toBeNull();
  });

  it('checks one swap at a time, including copies in the sideboard for ownership only', () => {
    const withCollection = {
      ...input,
      ownedPacks: new Set(['core']),
      sideboard: [{ cardId: 'e', quantity: 1 }],
    };
    expect(substitutionStatus(withCollection, 'b', 'e')).toMatchObject({
      error: undefined,
      owned: 1,
      needed: 2,
    });
    expect(substitutionStatus(input, 'a', 'e').owned).toBeNull();
    expect(substitutionStatus(input, 'a', 'd').error).toMatch(/limit/);
    expect(substitutionStatus(input, 'a', 'c').error).toMatch(/cannot be added/);
    expect(substitutionStatus(input, 'e', 'a').error).toMatch(/no longer/);
    expect(substitutionStatus(input, 'a', 'b').error).toMatch(/different/);
    expect(cards[0].quantity).toBe(2);
  });
});

it('checks the hero kit and combined deck and sideboard copies without changing legality', () => {
  const library = {
    cards: pool,
    decks: [
      {
        ...options,
        id: 'saved',
        isPublic: false,
        updatedAt: new Date().toISOString(),
        cards: [{ cardId: 'a', quantity: 1 }],
        sideboard: [{ cardId: 'b', quantity: 2 }],
      },
    ],
    heroes: [
      {
        ...hero,
        aliases: [],
        imageUrl: null,
        packCode: 'other',
        packName: 'Other',
        slug: 'test',
        starter: false,
      },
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
      updatedAt: new Date().toISOString(),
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
          starter: false,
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

  it('suggests a matching hero and aspect for pasted cards without changing library imports', () => {
    const input = parseImportSource('1x Backflip\n2x Clear the Area');
    if (input.kind === 'remote') throw new Error('Expected a card list');
    const other = { ...hero, id: 'different', name: 'Other' };
    const choices = { heroCardId: other.id, aspects: ['Aggression'] };
    const heroes = createDeckCatalog(pool, [hero, other]);
    expect(() => resolveImport(input, choices, heroes)).toThrow();
    expect(resolveBuilderImport(input, choices, heroes).data).toMatchObject({
      heroCardId: hero.id,
      aspects: ['Justice'],
      cards: [{ cardId: 'a', quantity: 2 }],
    });
    expect(() =>
      resolveBuilderImport(
        { ...input, entries: [...input.entries, { key: 'Missing', quantity: 1 }] },
        choices,
        heroes
      )
    ).toThrow(/missing or ambiguous/);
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
