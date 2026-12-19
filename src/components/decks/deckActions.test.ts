import { afterEach, expect, it, vi } from 'vitest';

import { deleteDeck, importDeck, setDeckVisibility } from '@/components/decks/deckActions';

import type { ImportRequest } from '@/components/decks/deckActions';

afterEach(() => vi.unstubAllGlobals());

it('changes only visibility and requires explicit confirmation from the update endpoint', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 400 }))
    .mockResolvedValueOnce(new Response(null, { status: 302 }))
    .mockResolvedValueOnce(new Response('<html>Sign in</html>'))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', request);
  await expect(setDeckVisibility('saved', true)).rejects.toThrow(/deck errors/);
  await expect(setDeckVisibility('saved', false)).rejects.toMatchObject({ status: 401 });
  await expect(setDeckVisibility('saved', false)).rejects.toThrow(/not confirmed/);
  await expect(setDeckVisibility('saved', false)).resolves.toBeUndefined();
  expect(request).toHaveBeenLastCalledWith(
    '/api/decks/saved',
    expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ isPublic: false }),
      redirect: 'manual',
    })
  );
});

it('returns an imported deck ID only after creation and preserves corrections on failure', async () => {
  const details = { error: 'Choose a hero and aspects.', heroCardId: '01001a', aspects: [] };
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json(details, { status: 400 }))
    .mockResolvedValueOnce(Response.json({ deckId: 'imported' }, { status: 201 }));
  vi.stubGlobal('fetch', request);
  await expect(importDeck({ input: '42' })).rejects.toMatchObject({ details });
  const corrected: ImportRequest = { input: '42', aspects: ['Justice'], heroCardId: '01001a' };
  await expect(importDeck(corrected)).resolves.toBe('imported');
  expect(request).toHaveBeenLastCalledWith(
    '/api/decks/import',
    expect.objectContaining({
      body: JSON.stringify(corrected),
      method: 'POST',
      redirect: 'manual',
    })
  );
});

it('does not mistake an auth redirect or an HTML sign-in page for a successful mutation', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 302 }))
    .mockResolvedValueOnce(new Response('<html>Sign in</html>'))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', request);
  await expect(importDeck({ input: '42' })).rejects.toMatchObject({ status: 401 });
  await expect(deleteDeck('saved')).rejects.toThrow(/not confirmed/);
  await expect(deleteDeck('saved')).resolves.toBeUndefined();
  expect(request).toHaveBeenLastCalledWith('/api/decks/saved', {
    method: 'DELETE',
    redirect: 'manual',
  });
});
