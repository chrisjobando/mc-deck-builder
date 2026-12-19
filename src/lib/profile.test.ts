import { createContext } from 'astro/middleware';
import { afterEach, expect, it, vi } from 'vitest';

import { saveCollection, saveProfile } from '@/components/account/settings';
import { authConfig } from '@/lib/authConfig';
import { activePacks } from '@/lib/packs';
import { initials } from '@/lib/profile';
import { PUT as updateCollection } from '@/pages/api/user/collection';
import { PUT as updateProfile } from '@/pages/api/user/profile';

const { update, upsert } = vi.hoisted(() => ({
  update: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  requireAuth: async () => ({ id: 'player', image: 'https://example.org/photo' }),
}));
vi.mock('@/lib/db', () => ({ prisma: { user: { update, upsert } } }));

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

function context(body: unknown) {
  return createContext({
    defaultLocale: 'en',
    request: new Request('http://localhost/api/user', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
}

it('does not overwrite profile choices when the provider signs the player in again', async () => {
  upsert.mockResolvedValue({ id: 'player' });
  const token = await authConfig.callbacks.jwt({
    token: { email: 'player@example.org' },
    user: { name: 'Provider name', image: 'https://example.org/photo' },
    account: null,
  });
  expect(token.dbUserId).toBe('player');
  expect(upsert).toHaveBeenCalledWith(
    expect.objectContaining({
      update: {},
      create: {
        email: 'player@example.org',
        name: 'Provider name',
        image: 'https://example.org/photo',
      },
    })
  );
});

it('allows initials and the signed-in photo without accepting a supplied image or account ID', async () => {
  update.mockImplementation(async ({ data }) => data);
  const edits = { name: '  Nova  Pilot  ', id: 'another', image: 'https://example.org/other' };
  const result = await updateProfile(context({ ...edits, avatar: 'initials' }));
  expect(await result.json()).toEqual({ name: 'Nova  Pilot', image: null });
  expect(initials(edits.name)).toBe('NP');
  await updateProfile(context({ ...edits, avatar: 'provider' }));
  expect(update).toHaveBeenLastCalledWith(
    expect.objectContaining({
      where: { id: 'player' },
      data: { name: 'Nova  Pilot', image: 'https://example.org/photo' },
    })
  );
  await updateProfile(context({ name: 'Renamed' }));
  expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ data: { name: 'Renamed' } }));
});

it('rejects blank names and unsupported avatar choices before writing', async () => {
  expect((await updateProfile(context({ name: '  ' }))).status).toBe(400);
  expect((await updateProfile(context({ name: 'Nova', avatar: '42001a' }))).status).toBe(400);
  expect(update).not.toHaveBeenCalled();
});

it.each([
  { input: [], expected: [] },
  { input: ['core'], expected: ['core'] },
  { input: ['core', 'jj', 'jj', 'fne'], expected: ['fne', 'jj'] },
])('saves the collection $input without duplicating products', async ({ input, expected }) => {
  update.mockImplementation(async ({ data }) => data);
  const response = await updateCollection(context(input));
  expect(await response.json()).toEqual({ ownedPacks: expected });
});

it('keeps the saved products while tracking is off and restores them when enabled', async () => {
  update.mockImplementation(async ({ data }) => data);
  const settings = { collectionTracking: false, ownedPacks: ['jj'] };
  const response = await updateCollection(context({ ...settings, id: 'another' }));
  expect(await response.json()).toEqual(settings);
  expect(update).toHaveBeenCalledWith(
    expect.objectContaining({ where: { id: 'player' }, data: settings })
  );
  expect(activePacks(settings)).toEqual([]);
  expect(activePacks({ ...settings, collectionTracking: true })).toEqual(['jj']);
});

it('rejects unknown products instead of dropping them silently', async () => {
  expect(
    (await updateCollection(context({ collectionTracking: 'false', ownedPacks: [] }))).status
  ).toBe(400);
  expect((await updateCollection(context(['core', 'unknown']))).status).toBe(400);
  expect(update).not.toHaveBeenCalled();
});

it('does not treat redirects or HTML as a successful settings save', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 302 }))
      .mockResolvedValueOnce(new Response('<html>Sign in</html>'))
  );
  await expect(saveProfile({ name: 'Nova' })).rejects.toMatchObject({ status: 401 });
  await expect(saveCollection({ collectionTracking: true, ownedPacks: ['core'] })).rejects.toThrow(
    /not confirmed/
  );
});
