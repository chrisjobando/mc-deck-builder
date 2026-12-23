import { beforeEach, expect, it, vi } from 'vitest';

import { handle } from '@/hooks.server';
import { loadDeckView } from '@/lib/builder-data';
import { DELETE, PUT } from '@/routes/api/decks/[id]/+server';
import { load as loadDeckPage } from '@/routes/decks/[id]/+page.server';
import { createRequestEvent } from '@/test/requestEvent';

const { findDeck, loadCards, remove, update } = vi.hoisted(() => ({
  findDeck: vi.fn(),
  loadCards: vi.fn(),
  remove: vi.fn(),
  update: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  getUser: async () => ({ id: 'creator' }),
  getUserOwnedPacks: async () => [],
  requireAuth: async () => ({ id: 'visitor' }),
}));
vi.mock('@/lib/db', () => ({
  rpc(name: string, args: Record<string, unknown>) {
    if (name === 'mc_deck_view') return findDeck(args);
    if (name === 'mc_deck_exists') return true;
    if (name === 'mc_owned_deck') return null;
    if (name === 'mc_cards') return loadCards(args);
    if (name === 'mc_delete_deck') return remove(args);
    if (name === 'mc_save_deck') return update(args);
    throw new Error(name);
  },
}));

beforeEach(() => {
  findDeck.mockReset();
  loadCards.mockReset();
  remove.mockClear();
  update.mockClear();
});

it('keeps a public deck read-only for a signed-in visitor', async () => {
  const ctx = (method: string) =>
    createRequestEvent({
      params: { id: 'saved' },
      request: new Request('http://localhost/api/decks/saved', {
        method,
        body: method === 'PUT' ? JSON.stringify({ isPublic: false }) : undefined,
      }),
    });
  expect((await PUT(ctx('PUT'))).status).toBe(403);
  expect((await DELETE(ctx('DELETE'))).status).toBe(403);
  expect(update).not.toHaveBeenCalled();
  expect(remove).toHaveBeenCalledExactlyOnceWith({ p_id: 'saved', p_owner: 'visitor' });
});

it('requires public visibility for anonymous readers before loading any card data', async () => {
  findDeck.mockResolvedValue(null);
  expect(await loadDeckView('private')).toBeNull();
  expect(findDeck).toHaveBeenCalledWith({ p_id: 'private', p_viewer: null });
  expect(loadCards).not.toHaveBeenCalled();
});

it('scopes reads to public or owned decks and keeps owner identifiers out of view props', async () => {
  const deck = {
    id: 'saved',
    owner: false,
    author: 'Player',
    isPublic: true,
    updatedAt: new Date(),
    name: 'Starter',
    heroCard: { id: '42001a', name: 'Angel', identities: [{ identityType: 'hero_1' }] },
    cards: [{ cardId: '42011', quantity: 1 }],
    sideboard: [],
    aspects: ['Protection'],
  };
  findDeck.mockResolvedValue(deck);
  loadCards.mockResolvedValue([]);
  const view = await loadDeckView('saved', 'visitor');
  expect(findDeck).toHaveBeenCalledWith({ p_id: 'saved', p_viewer: 'visitor' });
  expect(view).toMatchObject({ owner: false, author: 'Player', contents: { cards: deck.cards } });
  expect(view).not.toHaveProperty('userId');
  expect(view).not.toHaveProperty('user');
  findDeck.mockResolvedValue({ ...deck, owner: true, isPublic: false });
  expect(await loadDeckView('saved', 'creator')).toMatchObject({ owner: true, isPublic: false });
});

it('loads referenced alternatives for readers without adding them to the playable deck', async () => {
  const cards = [{ cardId: 'main', quantity: 1 }];
  findDeck.mockResolvedValue({
    id: 'guide',
    owner: false,
    author: 'Player',
    updatedAt: new Date(),
    isPublic: true,
    heroCard: { id: 'hero', name: 'Test', identities: [{ identityType: 'hero' }] },
    cards,
    sideboard: [],
    description: 'Try @[Alternate](other).',
    strategy: {
      substitutions: [{ from: 'main', to: 'other', note: 'Also try @[Another](extra).' }],
    },
  });
  loadCards.mockResolvedValue([]);
  const view = await loadDeckView('guide');
  expect(loadCards).toHaveBeenNthCalledWith(
    1,
    expect.objectContaining({ p_ids: ['main', 'other', 'extra'] })
  );
  expect(view).toMatchObject({
    owner: false,
    contents: { cards, sideboard: [] },
    strategy: { substitutions: [{ to: 'other' }] },
  });
});

it('loads equivalent printings for an owned reprint but excludes same-name variants', async () => {
  findDeck.mockResolvedValue({
    id: 'saved',
    owner: true,
    author: 'Player',
    updatedAt: new Date(),
    heroCard: { id: 'hero', name: 'Test', identities: [{ identityType: 'hero' }] },
    cards: [{ cardId: 'printed', quantity: 2 }],
    sideboard: [],
  });
  const card = { id: 'printed', name: 'Reprinted', quantity: 1, packCode: 'core' };
  loadCards.mockResolvedValueOnce([
    card,
    { ...card, id: 'other', packCode: 'jj', quantity: 2 },
    { ...card, id: 'different', resourceWild: 1 },
  ]);
  const view = await loadDeckView('saved', 'creator');
  expect(loadCards).toHaveBeenLastCalledWith({
    p_scope: 'deck',
    p_heroes: ['hero'],
    p_ids: ['printed'],
  });
  expect(view?.contents?.pool).toMatchObject([
    { allIds: ['printed', 'other'], packQuantities: { core: 1, jj: 2 } },
  ]);
});

it.each([
  { identities: [], sideboard: [] },
  { identities: [{ identityType: 'hero' }], sideboard: 'invalid' },
])(
  'keeps the unpublish option for an unavailable deck ($sideboard)',
  async ({ identities, sideboard }) => {
    findDeck.mockResolvedValue({
      id: 'legacy',
      owner: true,
      author: null,
      updatedAt: new Date(),
      isPublic: true,
      heroCard: { identities },
      cards: [],
      sideboard,
    });
    for (const isDataRequest of [false, true]) {
      const event = {
        ...createRequestEvent({ request: new Request('http://localhost/decks/legacy') }),
        depends: vi.fn(),
        isDataRequest,
        params: { id: 'legacy' },
        parent: async () => ({ currentPath: '/decks/legacy', user: null }),
        route: { id: '/decks/[id]' as const },
        setHeaders: vi.fn(),
        untrack: <T>(read: () => T) => read(),
      };
      const response = await handle({
        event,
        resolve: async () => Response.json(await loadDeckPage(event)),
      });
      expect(response?.status).toBe(isDataRequest ? 200 : 422);
      expect(await response?.json()).toMatchObject({
        deck: { id: 'legacy', owner: true, isPublic: true, contents: null },
      });
    }
    expect(loadCards).not.toHaveBeenCalled();
  }
);
