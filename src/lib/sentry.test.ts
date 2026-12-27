import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { createRequestEvent } from '@/test/requestEvent';

const dsn = 'https://fixture@o0.ingest.us.sentry.io/100';
const navigation = {
  params: { code: 'ABC123' },
  route: { id: '/sessions/[code]' },
  url: new URL('https://example.test/sessions/ABC123?token=private#other'),
} as const;
const send = vi.fn<typeof fetch>();
const waitUntil = vi.hoisted(() => vi.fn<(report: Promise<void>) => void>());

vi.mock('$app/state', () => ({ page: navigation }));
vi.mock('@vercel/functions', () => ({ waitUntil }));

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('PROD', true);
  vi.stubEnv('PUBLIC_SENTRY_DSN', dsn);
  vi.stubGlobal('fetch', send.mockResolvedValue(Response.json({})));
  vi.stubGlobal('window', new EventTarget());
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function report(index: number) {
  const [url, options] = send.mock.calls[index];
  const endpoint = new URL(String(url));
  expect(endpoint.origin + endpoint.pathname).toBe(
    'https://o0.ingest.us.sentry.io/api/100/envelope/'
  );
  expect(Object.fromEntries(endpoint.searchParams)).toEqual({
    sentry_key: 'fixture',
    sentry_version: '7',
  });
  expect(options).toMatchObject({
    credentials: 'omit',
    method: 'POST',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
  });
  expect(options?.headers).toBeUndefined();
  const lines = String(options?.body).split('\n');
  expect(lines).toHaveLength(3);
  const [header, item, event] = lines.map((line) => JSON.parse(line));
  expect(header).toEqual({ event_id: event.event_id, sent_at: expect.any(String) });
  expect(item).toEqual({ type: 'event' });
  return event;
}

function request() {
  return Object.assign(
    createRequestEvent({
      params: navigation.params,
      request: new Request(navigation.url, {
        body: new URLSearchParams({ password: 'private form', email: 'ada@example.test' }),
        headers: { authorization: 'Bearer secret', cookie: 'session=private' },
        method: 'POST',
      }),
    }),
    { route: navigation.route }
  );
}

it('sends only allowlisted fields for unexpected Kit errors on both sides', async () => {
  const client = await import('@/hooks.client');
  const server = await import('@/hooks.server');
  const error = Object.assign(new TypeError('ada@example.test', { cause: 'private form' }), {
    name: 'Bearer secret',
    stack: `at ${navigation.url}`,
    extra: { body: 'private form' },
  });
  expect(client.handleError({ kind: 'unknown', error, event: navigation })).toBeUndefined();
  expect(server.handleError({ kind: 'unknown', error, event: request() })).toBeUndefined();
  expect(waitUntil).toHaveBeenCalledOnce();
  await waitUntil.mock.calls[0][0];
  expect(send).toHaveBeenCalledTimes(2);
  for (const [index, runtime] of ['client', 'server'].entries()) {
    expect(report(index)).toEqual({
      event_id: expect.stringMatching(/^[a-f0-9]{32}$/),
      timestamp: expect.any(Number),
      level: 'error',
      platform: runtime === 'server' ? 'node' : 'javascript',
      exception: {
        values: [{ type: 'TypeError', value: `Unexpected ${runtime} error on /sessions/[code]` }],
      },
      fingerprint: [runtime, '/sessions/[code]', 'TypeError'],
      tags: { route: '/sessions/[code]', runtime, source: runtime },
    });
  }
});

it('reports browser errors outside navigation without sending rejection values or addresses', async () => {
  const { init } = await import('@/hooks.client');
  await init();
  window.dispatchEvent(new Event('error'));
  window.dispatchEvent(Object.assign(new Event('error'), { error: new Error('ABC123') }));
  window.dispatchEvent(
    Object.assign(new Event('unhandledrejection'), { reason: { email: 'ada@example.test' } })
  );
  expect(send).toHaveBeenCalledTimes(2);
  expect(report(0).tags.source).toBe('window.error');
  expect(report(1).tags.source).toBe('window.unhandledrejection');
  expect(JSON.stringify(send.mock.calls)).not.toMatch(/ABC123|ada@example|private/);
});

it('leaves app errors, framework failures and invalid form submissions to Kit', async () => {
  const client = await import('@/hooks.client');
  const server = await import('@/hooks.server');
  const error = { status: 400, message: 'private form' };
  for (const kind of ['app', 'framework'] as const) {
    expect(client.handleError({ kind, error, event: navigation })).toBeUndefined();
    expect(server.handleError({ kind, error, event: request() })).toBeUndefined();
  }
  server.handleError({ kind: 'validation', error, event: request(), issues: [] });
  expect(send).not.toHaveBeenCalled();
  expect(waitUntil).not.toHaveBeenCalled();
});

it.each([
  [true, ''],
  [false, dsn],
  [true, 'https://fixture:private@o0.ingest.us.sentry.io/100'],
] as const)(
  'stays offline without valid production configuration (production: %s)',
  async (prod, value) => {
    vi.stubEnv('PROD', prod);
    vi.stubEnv('PUBLIC_SENTRY_DSN', value);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const client = await import('@/hooks.client');
    const server = await import('@/hooks.server');
    await client.init();
    client.handleError({ kind: 'unknown', error: new Error(), event: navigation });
    server.handleError({ kind: 'unknown', error: new Error(), event: request() });
    window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: 'private' }));
    expect(send).not.toHaveBeenCalled();
    expect(waitUntil).not.toHaveBeenCalled();
    expect(JSON.stringify(logged.mock.calls)).not.toContain('private');
  }
);

it('contains failed uploads without logging transport details or changing Kit responses', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  send.mockRejectedValueOnce(new Error('private network details'));
  const { handleError } = await import('@/hooks.server');
  expect(handleError({ kind: 'unknown', error: new Error(), event: request() })).toBeUndefined();
  await expect(waitUntil.mock.calls[0][0]).resolves.toBeUndefined();
  expect(warn).toHaveBeenCalled();
  expect(JSON.stringify(warn.mock.calls)).not.toContain('private');
  expect(send).toHaveBeenCalledOnce();
});
