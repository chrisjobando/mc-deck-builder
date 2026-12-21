import { DeckInputError, isRecord, prepareDeck } from '@/lib/deckInput';
import { getMaxAspects, isAspect, isCardLegalForDeck, SELECTABLE_ASPECTS } from '@/lib/deckRules';
import { displayHeroName } from '@/lib/heroForms';

import type { PickChange } from '@/lib/changePick';
import type { DeckCatalog } from '@/lib/deckInput';
import type { Guide } from '@/lib/deckStrategy';
import type { Aspect, DeckJson } from '@/lib/types';

export type BuilderImport = {
  currentId?: string;
  deck: PickChange;
  guide?: Guide;
  mode: 'copy' | 'replace' | 'switch';
  seatId?: string;
  sessionCode?: string;
  sourceDeckId?: string;
  version?: string;
};

export type ImportChoices = {
  decks: {
    aspects: Aspect[];
    heroCardId: string;
    id: string;
    isPublic: boolean;
    name: string;
  }[];
  heroes: {
    id: string;
    isMultiAspect: boolean;
    name: string;
    packCode: string | null;
    packName: string | null;
  }[];
};

type ImportEntry = { key: string; quantity: number };
type ImportList = {
  aspects?: string[];
  entries: ImportEntry[];
  heroCardId?: string;
  kind: 'codes' | 'text';
  name?: string;
};
export type ImportPreview = {
  aspects: Aspect[];
  cards: DeckJson;
  heroCardId: string;
  name: string;
  sideboard: DeckJson;
  totalCards: number;
  valid: boolean;
};
type ImportSource = ImportList | { id: number; kind: 'remote'; url: string };

export function importPreview({ data, validation }: ReturnType<typeof prepareDeck>): ImportPreview {
  const { aspects, cards, heroCardId, name, sideboard } = data;
  return {
    aspects,
    cards,
    heroCardId,
    name,
    sideboard,
    totalCards: validation.totalCards,
    valid: validation.valid,
  };
}

export function parseImportSource(input: unknown): ImportSource {
  if (typeof input !== 'string' || !input.trim())
    throw new DeckInputError('Paste a deck link, ID or card list.');
  const text = input.trim();
  const link = text.match(
    /^https?:\/\/(?:www\.)?marvelcdb\.com\/(decklist|deck)\/view\/(\d+)(?:[/?#]\S*)?$/i
  );
  if (link || /^\d+$/.test(text)) {
    const id = Number(link?.[2] ?? text);
    if (!Number.isSafeInteger(id) || id < 1) throw new DeckInputError('Invalid MarvelCDB deck ID.');
    const kind = link?.[1].toLowerCase() ?? 'decklist';
    return { id, kind: 'remote', url: `https://marvelcdb.com/api/public/${kind}/${id}` };
  }
  if (text.includes('://')) throw new DeckInputError('Use a MarvelCDB deck or decklist link.');
  const entries = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const prefix = line.match(/^(\d+)\s*[x×]?\s+(.+)$/i);
      const suffix = line.match(/^(.+?)\s+[x×]\s*(\d+)$/i);
      const quantity = Number(prefix?.[1] ?? suffix?.[2] ?? 1);
      const key = (prefix?.[2] ?? suffix?.[1] ?? line).trim();
      if (!Number.isSafeInteger(quantity) || quantity < 1)
        throw new DeckInputError(`Invalid quantity: ${line}`);
      return { key, quantity };
    });
  return { entries, kind: 'text' };
}

export function parseMarvelDeck(value: unknown, expectedId: number): ImportList {
  if (
    !isRecord(value) ||
    value.id !== expectedId ||
    !isRecord(value.slots) ||
    !Object.keys(value.slots).length
  ) {
    throw new DeckInputError('MarvelCDB did not return a shared deck with cards.');
  }
  const entries = Object.entries(value.slots).map(([key, quantity]) => {
    if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 1) {
      throw new DeckInputError(`Invalid MarvelCDB quantity for ${key}.`);
    }
    return { key, quantity };
  });
  let meta: unknown = value.meta;
  if (typeof meta === 'string' && meta) {
    try {
      meta = JSON.parse(meta);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      throw new DeckInputError('MarvelCDB returned invalid deck metadata.');
    }
  }
  const aspects: string[] = [];
  if (isRecord(meta)) {
    for (const [field, raw] of Object.entries(meta)) {
      if (!/^aspect\d*$/.test(field) || !raw) continue;
      const aspect = SELECTABLE_ASPECTS.find((a) => a.toLowerCase() === String(raw).toLowerCase());
      if (!aspect) throw new DeckInputError(`Unsupported aspect: ${raw}.`);
      aspects.push(aspect);
    }
  }
  return {
    aspects: aspects.length ? aspects : undefined,
    entries,
    heroCardId:
      typeof value.hero_code === 'string' ? value.hero_code.trim() || undefined : undefined,
    kind: 'codes',
    name: typeof value.name === 'string' ? value.name : undefined,
  };
}

// A pasted list can identify a different hero by signature cards. Only suggest
// an alternative when every required aspect is unambiguous and the list validates.
export function resolveBuilderImport(
  list: ImportList,
  options: Record<string, unknown>,
  catalog: DeckCatalog
) {
  try {
    return resolveImport(list, options, catalog);
  } catch (error) {
    if (!(error instanceof DeckInputError) || list.kind !== 'text') throw error;
    const names = new Map<string, DeckCatalog['cards'][number] | null>();
    for (const card of catalog.cards) {
      const name = card.name.toLowerCase();
      names.set(name, names.has(name) ? null : card);
    }
    const matches = list.entries.map(
      ({ key }) => catalog.cardLookup.get(key) ?? names.get(key.toLowerCase())
    );
    const heroIds = new Set(matches.flatMap((card) => (card?.heroId ? [card.heroId] : [])));
    const heroCardId = heroIds.size === 1 ? [...heroIds][0] : options.heroCardId;
    const hero = typeof heroCardId === 'string' && catalog.heroes.get(heroCardId);
    if (!hero || heroIds.size > 1) throw error;
    const needed = new Set(
      matches.flatMap((card) =>
        card && isAspect(card.aspect) && !isCardLegalForDeck(card, { heroId: hero.id, aspects: [] })
          ? [card.aspect]
          : []
      )
    );
    const aspects = needed.size === getMaxAspects(hero) ? [...needed] : options.aspects;
    if (hero.id === options.heroCardId && aspects === options.aspects) throw error;
    return resolveImport(list, { ...options, heroCardId, aspects }, catalog);
  }
}

export function resolveImport(
  list: ImportList,
  options: Record<string, unknown>,
  catalog: DeckCatalog
) {
  const heroCardId = list.heroCardId ?? options.heroCardId;
  const hero = typeof heroCardId === 'string' && catalog.heroes.get(heroCardId);
  if (list.heroCardId && !hero) {
    throw new DeckInputError(`MarvelCDB hero ${list.heroCardId} is not available in this catalog.`);
  }
  const required = hero ? getMaxAspects(hero) : 0;
  // When a source has no hero, the import form asks for both choices together.
  const useSource = list.heroCardId || options.aspects === undefined;
  const aspects = useSource && list.aspects?.length === required ? list.aspects : options.aspects;
  if (!hero || !Array.isArray(aspects) || aspects.length !== required || !aspects.every(isAspect)) {
    throw new DeckInputError('Choose a hero and aspects to import this deck.', {
      heroCardId: hero ? hero.id : null,
      aspects: list.aspects ?? [],
    });
  }
  const cards: DeckJson = [];
  const unresolved: string[] = [];
  const ambiguous: { candidates: string[]; name: string }[] = [];
  const byName = new Map<string, DeckCatalog['cards']>();
  if (list.kind === 'text') {
    for (const card of catalog.cards) {
      if (!isCardLegalForDeck(card, { heroId: hero.id, aspects })) continue;
      const name = card.name.toLowerCase();
      const group = byName.get(name);
      if (group) group.push(card);
      else byName.set(name, [card]);
    }
  }
  for (const { key, quantity } of list.entries) {
    let card = catalog.cardLookup.get(key);
    if (!card && list.kind === 'text') {
      const matches = byName.get(key.toLowerCase()) ?? [];
      if (matches.length > 1) {
        if (matches.every((c) => c.heroId === hero.id)) continue;
        ambiguous.push({ name: key, candidates: matches.map((c) => c.id) });
        continue;
      }
      card = matches[0];
    }
    if (!card) unresolved.push(key);
    else if (card.heroId !== hero.id) cards.push({ cardId: card.id, quantity });
  }
  if (unresolved.length || ambiguous.length) {
    throw new DeckInputError('Resolve missing or ambiguous cards before importing.', {
      unresolved,
      ambiguous,
    });
  }
  return prepareDeck(
    {
      name: options.name ?? list.name ?? `${displayHeroName(hero)} deck`,
      heroCardId,
      aspects,
      cards,
      isPublic: false,
    },
    catalog
  );
}
