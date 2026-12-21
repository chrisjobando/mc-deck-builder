import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { EVENTS, notifySession } from '@/lib/realtime';

const request = vi.fn<typeof fetch>();
const room = '00000000-0000-4000-8000-000000000001';

beforeEach(() => {
  vi.stubEnv('PUBLIC_SUPABASE_URL', 'https://example.test');
  vi.stubEnv('SUPABASE_SECRET_KEY', 'server-fixture');
  vi.stubGlobal('fetch', request);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  request.mockReset();
});

it('sends an empty private Broadcast over HTTP without holding an open server channel', async () => {
  request.mockResolvedValueOnce(new Response(null, { status: 202 }));
  await notifySession(room, EVENTS.LOBBY_UPDATED);
  expect(request).toHaveBeenCalledOnce();
  const [input, init] = request.mock.calls[0];
  const sent = new Request(input, init);
  expect(sent.url).toBe(
    `https://example.test/realtime/v1/api/broadcast/mc-session-${room}/events/lobby-updated?private=true`
  );
  expect(sent.headers.get('apikey')).toBe('server-fixture');
  expect(await sent.json()).toEqual({});
});

it('reports notification failure without failing an already saved change or logging response details', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  request.mockResolvedValueOnce(Response.json({ error: 'internal response' }, { status: 403 }));
  await expect(notifySession(room, EVENTS.PARTICIPANT_UPDATED)).resolves.toBeUndefined();
  expect(log).toHaveBeenCalledOnce();
  expect(JSON.stringify(log.mock.calls)).not.toContain('internal response');
});
