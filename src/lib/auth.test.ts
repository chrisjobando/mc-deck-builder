import { createContext } from 'astro/middleware';
import { expect, it, vi } from 'vitest';

import {
  getUser,
  getUserCollection,
  getUserOwnedPacks,
  getUserWithAdmin,
  requireAdmin,
} from '@/lib/auth';

const { profile, session } = vi.hoisted(() => ({ profile: vi.fn(), session: vi.fn() }));
vi.mock('@auth/core', () => ({ Auth: session }));
vi.mock('@/lib/authConfig', () => ({ authConfig: { basePath: '/api/auth' } }));
vi.mock('@/lib/db', () => ({ prisma: { user: { findUnique: profile } } }));

it('shares the page and header reads within a request, never across viewers or retries', async () => {
  const request = () =>
    createContext({ defaultLocale: 'en', request: new Request('http://localhost/profile') });
  const first = request();
  session
    .mockResolvedValueOnce(Response.json({ user: { id: 'a', image: 'provider' } }))
    .mockResolvedValueOnce(Response.json({ user: { id: 'b' } }))
    .mockResolvedValueOnce(Response.json(null));
  profile
    .mockResolvedValueOnce({
      isAdmin: true,
      name: 'Saved',
      image: null,
      ownedPacks: ['cap'],
      collectionTracking: true,
    })
    .mockResolvedValueOnce({ isAdmin: false, ownedPacks: ['thor'], collectionTracking: false });
  const [user, menu, collection, admin] = await Promise.all([
    getUser(first),
    getUserWithAdmin(first),
    getUserCollection(first),
    requireAdmin(first),
  ]);
  expect(session).toHaveBeenCalledTimes(1);
  expect(profile).toHaveBeenCalledTimes(1);
  expect(user?.image).toBe('provider');
  expect(menu?.image).toBeNull();
  expect(collection).toEqual({ collectionTracking: true, ownedPacks: ['cap'] });
  expect(admin?.id).toBe('a');
  const second = request();
  expect(await requireAdmin(second)).toBeNull();
  expect(await getUserOwnedPacks(second)).toEqual([]);
  expect(profile.mock.lastCall?.[0].where).toEqual({ id: 'b' });
  expect(await getUserWithAdmin(request())).toBeNull();
  expect(profile).toHaveBeenCalledTimes(2);
});
