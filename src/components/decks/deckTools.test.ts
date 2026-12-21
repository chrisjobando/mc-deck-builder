import { afterEach, expect, it, vi } from 'vitest';

import { deckSwap, getDeckStats, highlightChanges } from '@/components/builder/deckAnalysis';
import { packPool, unpackPool } from '@/lib/builderPool';
import { groupPrintings } from '@/lib/cardPool';
import { parseImportSource, resolveImport } from '@/lib/deckImport';
import { createDeckCatalog } from '@/lib/deckInput';
import { deckCardList, filterDecks } from '@/lib/deckLibrary';

const card = {
  aspect: 'Justice',
  attack: null,
  attackConsequential: null,
  baseThreat: null,
  baseThreatFixed: false,
  baseThreatStar: false,
  cost: 2,
  deckLimit: 3,
  health: null,
  heroId: null,
  id: '01010',
  imageUrl: null,
  isPermanent: false,
  isUnique: false,
  name: 'Shared title',
  packCode: 'core',
  packName: 'Core',
  quantity: 3,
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
const hero = { id: '01001a', isMultiAspect: false, name: 'Hero' };
const pool = groupPrintings([
  card,
  { ...card, id: '01011', resourceEnergy: 2 },
  { ...card, id: '01012', heroId: hero.id, setType: 'hero', name: 'Signature' },
]);

afterEach(() => vi.unstubAllGlobals());

it('preserves card fields, alternate printing IDs and pack counts on the builder wire', () => {
  const catalog = groupPrintings([
    card,
    { ...card, id: 'reprint', packCode: 'other', quantity: 2 },
    { ...card, id: 'signature', heroId: hero.id, setType: 'hero', cost: null },
  ]);
  const decoded = unpackPool(JSON.parse(JSON.stringify(packPool(catalog))));
  expect(decoded).toStrictEqual(catalog);
  expect(createDeckCatalog(decoded, [hero]).cardLookup.get('reprint')?.packQuantities).toEqual({
    core: 3,
    other: 2,
  });
  expect(unpackPool(packPool([]))).toEqual([]);
});

it('combines name, hero and legality without excluding private decks or reordering results', () => {
  const deck = { name: 'Play it safe', hero: 'One', status: 'Legal', isPublic: false };
  const decks = [
    deck,
    { ...deck, hero: 'Two' },
    { ...deck, status: 'Draft' },
    { ...deck, name: 'Play it loud' },
    { ...deck, isPublic: true },
  ];
  expect(filterDecks(decks, { query: ' SAFE ', hero: 'One', status: 'Legal' })).toEqual([
    deck,
    decks[4],
  ]);
  expect(filterDecks(decks, { query: '', hero: '', status: '' })).toEqual(decks);
});

it('round-trips one pile by code despite duplicate titles, adding signatures exactly once', () => {
  const catalog = createDeckCatalog(pool, [hero]);
  const chosen = [{ cardId: card.id, quantity: 2 }];
  const source = parseImportSource(deckCardList(chosen));
  if (source.kind !== 'text') throw new Error('Expected a text list');
  const imported = resolveImport(source, { aspects: ['Justice'], heroCardId: hero.id }, catalog);
  expect(imported.data).toMatchObject({ cards: chosen, sideboard: [], isPublic: false });
  expect(imported.validation.totalCards).toBe(5);
});

it('keeps the shared pile and never replaces a deliberately unavailable draw with a new pile', () => {
  const { cardLookup } = createDeckCatalog(pool, [hero]);
  const chosen = [{ cardId: card.id, quantity: 1 }];
  const pile = [pool[0]];
  expect(getDeckStats(chosen, cardLookup, [], pile)?.pile).toBe(pile);
  expect(getDeckStats(chosen, cardLookup, [], null)?.pile).toBeNull();
  expect(getDeckStats(chosen, new Map(), [], pile)).toBeNull();
});

it('recognizes single-copy swaps, not reorders, quantity changes or wholesale replacements', () => {
  const one = { cardId: 'a', quantity: 1 };
  const two = { cardId: 'b', quantity: 2 };
  const before = [one, two];
  expect(
    deckSwap(before, [
      { ...one, quantity: 2 },
      { ...two, quantity: 1 },
    ])
  ).toEqual({
    from: 'b',
    to: 'a',
  });

  expect(deckSwap(before, [two, one])).toBeNull();
  expect(deckSwap(before, [two])).toBeNull();
  expect(deckSwap(before, [{ cardId: 'new', quantity: 3 }])).toBeNull();
});

it('skips change cues for reduced motion and cancels active cues on preference changes', () => {
  const media = Object.assign(new EventTarget(), { matches: true });
  const cancel = vi.fn();
  const animate = vi.fn(() => ({ cancel }));
  vi.stubGlobal('window', { matchMedia: () => media });
  vi.stubGlobal('Element', { prototype: { animate } });
  const row = { animate } as unknown as Element;
  highlightChanges([row]);
  expect(animate).not.toHaveBeenCalled();
  media.matches = false;
  const cleanup = highlightChanges([row]);
  media.matches = true;
  media.dispatchEvent(new Event('change'));
  expect(cancel).toHaveBeenCalledOnce();
  cleanup?.();
});
