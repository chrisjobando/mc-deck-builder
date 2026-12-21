import { DeckInputError, isRecord } from '@/lib/deckInput';
import { isAspect, isDeckJson } from '@/lib/deckRules';

import type { PickChange, PickSetup } from '@/lib/changePick';
import type { BuilderImport, ImportChoices, ImportPreview } from '@/lib/deckImport';
import type { Aspect } from '@/lib/types';

export const builderImports = {
  async apply(input: BuilderImport) {
    const result = await importRequest('/api/builder/import', input);
    if (
      typeof result.deckId !== 'string' ||
      !result.deckId ||
      typeof result.version !== 'string' ||
      !result.version ||
      (input.mode !== 'copy' && input.currentId && result.deckId !== input.currentId)
    )
      throw new DeckInputError('Import was not confirmed. Check My decks before retrying.');
    return { deckId: result.deckId, version: result.version };
  },
  async choices(): Promise<ImportChoices> {
    const result = await importRequest('/api/builder/import');
    if (
      !Array.isArray(result.heroes) ||
      !Array.isArray(result.decks) ||
      !result.decks.every(
        (deck) =>
          isRecord(deck) &&
          typeof deck.id === 'string' &&
          Array.isArray(deck.aspects) &&
          deck.aspects.every(isAspect)
      )
    )
      throw new DeckInputError('Could not load your decks.');
    return { heroes: result.heroes, decks: result.decks };
  },
  async preview(
    input: ImportRequest | { sourceDeckId: string } | { change: PickChange }
  ): Promise<ImportPreview> {
    const result = await importRequest('/api/decks/import', { ...input, preview: true });
    const { heroCardId, aspects, name, cards, sideboard, totalCards, valid } = result;
    if (
      typeof heroCardId !== 'string' ||
      !Array.isArray(aspects) ||
      !aspects.every(isAspect) ||
      typeof name !== 'string' ||
      !isDeckJson(cards) ||
      !isDeckJson(sideboard) ||
      typeof totalCards !== 'number' ||
      typeof valid !== 'boolean'
    )
      throw new DeckInputError('Could not verify the import preview.');
    return { heroCardId, aspects, name, cards, sideboard, totalCards, valid };
  },
  async setup(heroId: string): Promise<PickSetup> {
    const response = await request(`/api/builder/import?hero=${encodeURIComponent(heroId)}`, {});
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json'))
      throw new DeckInputError('Could not load this hero. Try again.');
    const setup: PickSetup = await response.json();
    if (
      setup?.hero?.id !== heroId ||
      !setup.hero.identities?.length ||
      !Array.isArray(setup.kit) ||
      setup.kit.some((card) => card.heroId !== heroId)
    )
      throw new DeckInputError('Could not verify the new hero’s cards.');
    return setup;
  },
};

export type ImportRequest = {
  aspects?: Aspect[];
  heroCardId?: string;
  input: string;
};

export async function deleteDeck(id: string) {
  const response = await request(`/api/decks/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (response.status !== 204) {
    throw new DeckInputError(
      response.status === 404
        ? 'Deck not found. Refresh the page to update your library.'
        : 'Deletion was not confirmed. Refresh your library before retrying.'
    );
  }
}

export async function importDeck(input: ImportRequest) {
  const response = await request('/api/decks/import', {
    body: JSON.stringify(input),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  });
  const body: unknown = response.headers.get('content-type')?.includes('application/json')
    ? await response.json()
    : null;
  if (isRecord(body)) {
    if (response.status === 201 && typeof body.deckId === 'string' && body.deckId)
      return body.deckId;
    if (!response.ok && typeof body.error === 'string') {
      throw new DeckInputError(body.error, body, response.status);
    }
  }
  throw new DeckInputError('Import was not confirmed. Check your library before importing again.');
}

async function importRequest(url: string, input?: object) {
  const response = await request(
    url,
    input
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        }
      : { cache: 'no-store' }
  );
  const body: unknown = response.headers.get('content-type')?.includes('application/json')
    ? await response.json()
    : null;
  if (!isRecord(body)) throw new DeckInputError('Could not verify the server response.');
  if (!response.ok)
    throw new DeckInputError(
      typeof body.error === 'string' ? body.error : 'Import failed.',
      body,
      response.status
    );
  return body;
}

export async function setDeckVisibility(id: string, isPublic: boolean) {
  const response = await request(`/api/decks/${encodeURIComponent(id)}`, {
    body: JSON.stringify({ isPublic }),
    headers: { 'Content-Type': 'application/json' },
    method: 'PUT',
  });
  if (response.status === 204) return;
  if (response.status === 400 && isPublic) {
    throw new DeckInputError('Fix the deck errors in the builder before making it public.');
  }
  throw new DeckInputError(
    'Visibility change not confirmed. Refresh to check the current setting.'
  );
}

async function request(url: string, init: RequestInit) {
  const response = await fetch(url, { ...init, redirect: 'manual' });
  if (
    response.type === 'opaqueredirect' ||
    response.redirected ||
    response.status === 302 ||
    response.status === 401
  ) {
    throw new DeckInputError(
      'Your session expired. Sign in in another tab, then retry here.',
      {},
      401
    );
  }
  return response;
}
