import { DeckInputError, isRecord } from '@/lib/deckInput';

import type { Aspect } from '@/lib/types';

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
