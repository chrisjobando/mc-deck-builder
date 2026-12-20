import { createContext } from 'astro/middleware';
import { beforeEach, expect, it, vi } from 'vitest';

import { loadDeckView } from '@/lib/builder-data';
import { DELETE, PUT } from '@/pages/api/decks/[id]';

const { findDeck, loadCards, remove, update } = vi.hoisted(() => ({
  findDeck: vi.fn(),
  loadCards: vi.fn(),
  remove: vi.fn(),
  update: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({ requireAuth: async () => ({ id: 'visitor' }) }));
vi.mock('@/lib/db', () => ({
  prisma: {
    deck: {
      delete: remove,
      findFirst: findDeck,
      findUnique: async () => ({ id: 'saved', userId: 'creator', isPublic: true }),
      update,
    },
    deckCard: { findMany: loadCards },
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
    createContext({
      defaultLocale: 'en',
      params: { id: 'saved' },
      request: new Request('http://localhost/api/decks/saved', {
        method,
        body: method === 'PUT' ? JSON.stringify({ isPublic: false }) : undefined,
      }),
    });
  expect((await PUT(ctx('PUT'))).status).toBe(403);
  expect((await DELETE(ctx('DELETE'))).status).toBe(403);
  expect(update).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
});

it('requires public visibility for anonymous readers before loading any card data', async () => {
  findDeck.mockResolvedValue(null);
  expect(await loadDeckView('private')).toBeNull();
  expect(findDeck).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: 'private', isPublic: true },
    })
  );
  expect(loadCards).not.toHaveBeenCalled();
});

it('scopes reads to public or owned decks and keeps owner identifiers out of view props', async () => {
  const deck = {
    id: 'saved',
    userId: 'creator',
    user: { name: 'Player' },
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
  expect(findDeck).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: 'saved', OR: [{ userId: 'visitor' }, { isPublic: true }] },
      select: expect.objectContaining({ user: { select: { name: true } } }),
    })
  );
  expect(view).toMatchObject({ owner: false, author: 'Player', contents: { cards: deck.cards } });
  expect(view).not.toHaveProperty('userId');
  expect(view).not.toHaveProperty('user');
  findDeck.mockResolvedValue({ ...deck, isPublic: false });
  expect(await loadDeckView('saved', 'creator')).toMatchObject({ owner: true, isPublic: false });
});

it('loads referenced alternatives for readers without adding them to the playable deck', async () => {
  const cards = [{ cardId: 'main', quantity: 1 }];
  findDeck.mockResolvedValue({
    id: 'guide',
    userId: 'owner',
    user: { name: 'Player' },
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
    expect.objectContaining({ where: { id: { in: ['main', 'other', 'extra'] } } })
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
    userId: 'creator',
    user: { name: 'Player' },
    updatedAt: new Date(),
    heroCard: { id: 'hero', name: 'Test', identities: [{ identityType: 'hero' }] },
    cards: [{ cardId: 'printed', quantity: 2 }],
    sideboard: [],
  });
  const card = { id: 'printed', name: 'Reprinted', quantity: 1, packCode: 'core' };
  loadCards
    .mockResolvedValueOnce([{ name: card.name }])
    .mockResolvedValueOnce([
      card,
      { ...card, id: 'other', packCode: 'jj', quantity: 2 },
      { ...card, id: 'different', resourceWild: 1 },
    ]);
  const view = await loadDeckView('saved', 'creator');
  expect(loadCards).toHaveBeenLastCalledWith(
    expect.objectContaining({
      where: { OR: expect.arrayContaining([{ name: { in: [card.name] } }]) },
    })
  );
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
      userId: 'creator',
      user: { name: null },
      updatedAt: new Date(),
      isPublic: true,
      heroCard: { identities },
      cards: [],
      sideboard,
    });
    expect(await loadDeckView('legacy', 'creator')).toMatchObject({
      owner: true,
      isPublic: true,
      contents: null,
    });
    expect(loadCards).not.toHaveBeenCalled();
  }
);
