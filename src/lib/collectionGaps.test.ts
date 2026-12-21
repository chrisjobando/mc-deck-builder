import { createContext } from 'astro/middleware';
import { expect, it, vi } from 'vitest';

import { collectionGaps } from '@/lib/collectionGaps';
import { GET } from '@/pages/api/user/collection-gaps';

const { cards, find } = vi.hoisted(() => ({ cards: vi.fn(), find: vi.fn() }));
vi.mock('@/lib/auth', () => ({ requireAuth: async () => ({ id: 'viewer' }) }));
vi.mock('@/lib/builder-data', () => ({ loadDeckCards: cards }));
vi.mock('@/lib/db', () => ({ prisma: { deck: { findFirst: find } } }));

it('combines printings for a private deck, caps gains by unmet copies and leaves sideboards out', async () => {
  const ctx = createContext({
    defaultLocale: 'en',
    request: new Request('http://localhost/api/user/collection-gaps?deck=mine'),
  });
  find.mockResolvedValueOnce(null).mockResolvedValueOnce({
    cards: [
      { cardId: 'a', quantity: 1 },
      { cardId: 'reprint', quantity: 2 },
      { cardId: 'b', quantity: 1 },
    ],
    sideboard: [{ cardId: 'extra', quantity: 1 }],
  });
  expect((await GET(ctx)).status).toBe(404);
  expect(cards).not.toHaveBeenCalled();
  expect(find.mock.lastCall?.[0].where).toEqual({ id: 'mine', userId: 'viewer' });
  cards.mockResolvedValueOnce([
    {
      id: 'a',
      name: 'Test A',
      allIds: ['a', 'reprint'],
      packQuantities: { core: 1, cap: 1, thor: 3 },
    },
    { id: 'b', name: 'Test B', allIds: ['b'], packQuantities: { cap: 1, thor: 3 } },
  ]);
  const response = await GET(ctx);
  expect(response.headers.get('cache-control')).toContain('no-store');
  const { cards: rows } = await response.json();
  expect(rows).toHaveLength(2);
  const gaps = collectionGaps(rows, new Set());
  expect(gaps.packs.map((p) => [p.code, p.copies])).toEqual([
    ['thor', 3],
    ['cap', 2],
  ]);
  expect(collectionGaps(rows, new Set(['cap'])).packs).toMatchObject([{ code: 'thor', copies: 1 }]);
  expect(collectionGaps(rows, new Set(['thor'])).missing).toEqual([]);
});
