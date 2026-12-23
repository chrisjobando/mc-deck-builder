import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { handle } from '@/hooks.server';
import {
  getUser,
  getUserCollection,
  getUserOwnedPacks,
  getUserWithAdmin,
  requireAdmin,
} from '@/lib/auth';
import { callbackPath, formToken } from '@/lib/authConfig';
import { GET, POST } from '@/routes/api/auth/[...auth]/+server';
import { createRequestEvent } from '@/test/requestEvent';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/db', () => ({ rpc }));

const api = vi.fn();

async function callback(user: object, provider: 'google' | 'discord' = 'google') {
  const form = context('csrf');
  const csrfToken = formToken(form);
  const start = context(`signin/${provider}`, cookieHeader(form), {
    callbackUrl: '/build?deck=demo',
    csrfToken,
  });
  expect((await POST(start)).status).toBe(302);
  const finish = context(`callback/${provider}?code=fixture`, cookieHeader(start));
  api.mockResolvedValueOnce(Response.json(session())).mockResolvedValueOnce(Response.json(user));
  const response = await GET(finish);
  return { finish, response };
}

function context(action: string, cookie = '', body?: Record<string, string>) {
  return createRequestEvent({
    params: { auth: action.split('?')[0] },
    request: new Request(`https://app.example.org/api/auth/${action}`, {
      headers: { cookie, origin: 'https://app.example.org' },
      ...(body && { method: 'POST', body: new URLSearchParams(body) }),
    }),
  });
}

function cookieHeader(ctx: ReturnType<typeof context>) {
  return [...ctx.cookies.headers()].map((item) => item.split(';')[0]).join('; ');
}

const email = 'player@example.org';

function emailForm(action: string, fields: Record<string, string> = {}, signedIn = false) {
  const form = context('csrf');
  const csrfToken = formToken(form);
  const cookies = [cookieHeader(form)];
  if (signedIn) cookies.push(viewer().request.headers.get('cookie')!);
  return context(action, cookies.join('; '), {
    csrfToken,
    callbackUrl: '/sessions?join=ABC123',
    email,
    ...fields,
  });
}

function emailIdentity() {
  return {
    ...identity('auth-email'),
    identities: [{ provider: 'email', identity_data: { email } }],
    user_metadata: {
      display_name: '  Nova  ',
      email: 'other@example.org',
      is_admin: true,
      avatar_url: 'https://example.org/untrusted',
    },
  };
}

function identity(id: string, email = 'player@example.org', verified = true) {
  return {
    id,
    email,
    email_confirmed_at: '2026-12-01T00:00:00Z',
    identities: [
      {
        provider: 'google',
        identity_data: {
          email: 'player@example.org',
          email_verified: verified,
          full_name: 'Provider',
          avatar_url: 'https://example.org/photo',
        },
      },
    ],
    user_metadata: { is_admin: true, email_verified: true, avatar_url: 'https://example.org/fake' },
  };
}

const password = 'fixture-only passphrase';

function session(ttl = 3600) {
  return {
    access_token: 'fixture-access',
    refresh_token: 'fixture-refresh',
    expires_in: ttl,
    expires_at: Math.floor(Date.now() / 1000) + ttl,
    token_type: 'bearer',
    user: identity('untrusted-session-id'),
  };
}

function viewer(ttl = 3600) {
  const encoded = Buffer.from(JSON.stringify(session(ttl))).toString('base64url');
  return context('session', `__Host-mc-session=base64-${encoded}`);
}

beforeEach(() => {
  vi.stubGlobal('fetch', api);
  vi.stubEnv('PUBLIC_SUPABASE_URL', 'https://fixture.example.org');
  vi.stubEnv('PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'test-publishable');
  vi.stubEnv('PUBLIC_TURNSTILE_SITE_KEY', '');
});

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('sends only a validated display name and waits for confirmation before linking a signup', async () => {
  const form = emailForm('signup', { name: '  Nova  ', password, confirm: password });
  api.mockResolvedValueOnce(Response.json({ id: 'unconfirmed', identities: [] }));
  const response = await POST(form);
  const next = new URL(response.headers.get('location')!, form.url);
  expect(next.pathname).toBe('/account/verify');
  expect(next.searchParams.get('callbackUrl')).toBe('/sessions?join=ABC123');
  expect(next.searchParams.has('email')).toBe(false);
  expect(JSON.parse(api.mock.calls[0][1].body)).toMatchObject({
    email,
    password,
    data: { display_name: 'Nova' },
  });
  expect(cookieHeader(form)).not.toContain('mc-session');
  expect(rpc).not.toHaveBeenCalled();
});

it.each(['verify', 'signin/email'])(
  'resolves %s by Auth ID and only allows signup confirmation to create a link',
  async (action) => {
    const form = emailForm(action, { password, code: '01234567' });
    api
      .mockResolvedValueOnce(Response.json({ ...session(), user: emailIdentity() }))
      .mockResolvedValueOnce(Response.json(emailIdentity()));
    rpc.mockResolvedValueOnce({ id: 'legacy-player', name: 'Saved name', image: null });
    const response = await POST(form);
    expect(response.headers.get('location')).toBe('/sessions?join=ABC123');
    expect(JSON.parse(api.mock.calls[0][1].body)).toMatchObject(
      action === 'verify' ? { email, type: 'signup', token: '01234567' } : { email, password }
    );
    expect(rpc).toHaveBeenCalledExactlyOnceWith('mc_resolve_account', {
      p_auth_user_id: 'auth-email',
      p_email: action === 'verify' ? email : null,
      p_image: null,
      p_name: 'Nova',
    });
    expect(cookieHeader(form)).toContain('__Host-mc-session=');
  }
);

it('keeps a recovered social account on its existing link even without an email identity', async () => {
  const user = identity('auth-social');
  api
    .mockResolvedValueOnce(Response.json({ ...session(), user }))
    .mockResolvedValueOnce(Response.json(user));
  rpc.mockResolvedValueOnce({ id: 'legacy-player' });
  const response = await POST(emailForm('signin/email', { password }));
  expect(response.headers.get('location')).toBe('/sessions?join=ABC123');
  expect(rpc.mock.lastCall?.[1]).toMatchObject({ p_auth_user_id: user.id, p_email: null });
});

it('ends a password sign-in without a profile link instead of matching by email', async () => {
  const user = emailIdentity();
  api
    .mockResolvedValueOnce(Response.json({ ...session(), user }))
    .mockResolvedValueOnce(Response.json(user))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  rpc.mockResolvedValueOnce(null);
  const response = await POST(emailForm('signin/email', { password }));
  expect(response.headers.get('location')).toContain('error=Review');
  expect(rpc.mock.lastCall?.[1]).toMatchObject({ p_auth_user_id: user.id, p_email: null });
  expect(api.mock.lastCall?.[0]).toContain('/logout?scope=local');
});

it('resends signup codes without disclosing an already confirmed account', async () => {
  api
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(
      Response.json(
        { code: 'email_already_confirmed', message: 'confirmed' },
        { status: 400, headers: { 'x-supabase-api-version': '2024-01-01' } }
      )
    );
  const resend = async () => (await POST(emailForm('resend'))).headers.get('location');
  const sent = await resend();
  expect(sent).toContain('/account/verify?');
  expect(await resend()).toBe(sent);
  expect(api.mock.calls[0][0]).toContain('/auth/v1/resend');
  expect(JSON.parse(api.mock.calls[0][1].body)).toMatchObject({ type: 'signup', email });
  expect(rpc).not.toHaveBeenCalled();
});

it('never links an unconfirmed email even with forged profile metadata', async () => {
  const user = { ...emailIdentity(), email_confirmed_at: null };
  api
    .mockResolvedValueOnce(Response.json({ ...session(), user }))
    .mockResolvedValueOnce(Response.json(user))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  const response = await POST(emailForm('signin/email', { password }));
  expect(response.headers.get('location')).toContain('error=Review');
  expect(rpc).not.toHaveBeenCalled();
});

it('keeps recovery delivery responses private and honors throttling and CAPTCHA', async () => {
  const request = () =>
    POST(emailForm('forgot-password', { 'cf-turnstile-response': 'fixture-proof' }));
  vi.stubEnv('PUBLIC_TURNSTILE_SITE_KEY', 'fixture');
  expect((await POST(emailForm('signup'))).headers.get('location')).toContain('error=captcha');
  expect(api).not.toHaveBeenCalled();
  api
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(
      Response.json(
        { code: 'user_not_found', message: 'unknown' },
        { status: 400, headers: { 'x-supabase-api-version': '2024-01-01' } }
      )
    )
    .mockResolvedValueOnce(Response.json({ message: 'slow down' }, { status: 429 }));
  const success = (await request()).headers.get('location');
  expect(success).toContain('/account/reset-password');
  expect((await request()).headers.get('location')).toBe(success);
  expect((await request()).headers.get('location')).toContain('error=limit');
  expect(JSON.parse(api.mock.calls[0][1].body)).toMatchObject({
    gotrue_meta_security: { captcha_token: 'fixture-proof' },
  });
});

it('changes a password only after a valid recovery code without issuing browser credentials', async () => {
  const form = emailForm('reset-password', { password, confirm: password, code: '12345678' });
  api
    .mockResolvedValueOnce(Response.json({ ...session(), user: emailIdentity() }))
    .mockResolvedValueOnce(Response.json(emailIdentity()))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  expect((await POST(form)).headers.get('location')).toContain('notice=changed');
  expect(JSON.parse(api.mock.calls[0][1].body)).toMatchObject({
    type: 'recovery',
    token: '12345678',
    email,
  });
  expect(api.mock.calls[1][1].method).toBe('PUT');
  expect(JSON.parse(api.mock.calls[1][1].body)).toMatchObject({ password });
  expect(cookieHeader(form)).not.toContain('mc-session');
  expect(rpc).not.toHaveBeenCalled();
});

it('does not use a current browser session as a substitute for a recovery code', async () => {
  const form = emailForm('reset-password', { password, confirm: password, code: '12345678' }, true);
  api.mockResolvedValueOnce(Response.json({ message: 'expired' }, { status: 403 }));
  expect((await POST(form)).headers.get('location')).toContain('error=code');
  expect(api).toHaveBeenCalledOnce();
  expect(cookieHeader(form)).not.toContain('mc-session');
});

it('requires the current account password and ignores submitted email on profile changes', async () => {
  const form = emailForm(
    'change-password',
    { email: 'other@example.org', password, confirm: password, current: 'fixture-old' },
    true
  );
  api
    .mockResolvedValueOnce(Response.json(emailIdentity()))
    .mockResolvedValueOnce(Response.json({ ...session(), user: emailIdentity() }))
    .mockResolvedValueOnce(Response.json(emailIdentity()));
  const response = await POST(form);
  expect(response.headers.get('location')).toBe('/profile?password=changed');
  expect(JSON.parse(api.mock.calls[1][1].body)).toMatchObject({ email, password: 'fixture-old' });
  expect(JSON.parse(api.mock.calls[2][1].body)).toMatchObject({
    current_password: 'fixture-old',
    password,
  });
});

it('does not consume a code or attempt a signup for invalid form data', async () => {
  for (const [action, fields] of [
    ['signup', { name: '', password, confirm: password }],
    ['signup', { name: 'Player', password: 'short', confirm: 'short' }],
    ['reset-password', { password, confirm: 'typo', code: '12345678' }],
    ['verify', { code: 'not a code' }],
  ] as const) {
    const response = await POST(emailForm(action, fields));
    expect(response.headers.get('location')).toContain('error=');
  }
  expect(api).not.toHaveBeenCalled();
});

it('shares verified reads within one request and uses only saved admin and collection settings', async () => {
  const first = viewer();
  api
    .mockResolvedValueOnce(Response.json(identity('auth-a')))
    .mockResolvedValueOnce(Response.json(identity('auth-b')))
    .mockResolvedValueOnce(Response.json({ message: 'invalid' }, { status: 401 }));
  rpc
    .mockResolvedValueOnce({
      id: 'a',
      isAdmin: true,
      name: 'Saved',
      image: null,
      ownedPacks: ['cap'],
      collectionTracking: true,
    })
    .mockResolvedValueOnce({
      id: 'b',
      isAdmin: false,
      ownedPacks: ['thor'],
      collectionTracking: false,
    });
  const [user, menu, collection, admin] = await Promise.all([
    getUser(first),
    getUserWithAdmin(first),
    getUserCollection(first),
    requireAdmin(first),
  ]);
  expect(api).toHaveBeenCalledTimes(1);
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(user?.image).toBe('https://example.org/photo');
  expect(menu).toMatchObject({ name: 'Saved', image: null });
  expect(collection).toEqual({ collectionTracking: true, ownedPacks: ['cap'] });
  expect(admin?.id).toBe('a');
  const second = viewer();
  expect(await requireAdmin(second)).toBeNull();
  expect(await getUserOwnedPacks(second)).toEqual([]);
  expect(rpc.mock.lastCall?.[1]).toMatchObject({ p_auth_user_id: 'auth-b', p_email: null });
  expect(await getUserWithAdmin(viewer())).toBeNull();
  expect(rpc).toHaveBeenCalledTimes(2);
});

it('uses the verified callback identity to seed a profile and keeps the return path in an HttpOnly cookie', async () => {
  rpc.mockResolvedValueOnce({ id: 'legacy-player', image: null, name: 'Saved' });
  const { finish, response } = await callback(identity('auth-player'));
  expect(api.mock.calls[0][0]).toContain('/token?grant_type=pkce');
  expect(api.mock.calls[1][0]).toContain('/auth/v1/user');
  expect(rpc).toHaveBeenCalledWith('mc_resolve_account', {
    p_auth_user_id: 'auth-player',
    p_email: 'player@example.org',
    p_image: 'https://example.org/photo',
    p_name: 'Provider',
  });
  expect(response.headers.get('location')).toBe('/build?deck=demo');
  expect([...finish.cookies.headers()]).toContainEqual(
    expect.stringMatching(/^__Host-mc-session=.*HttpOnly.*Secure/)
  );
});

it('uses the Discord identity on a Discord return even when Google is listed first', async () => {
  const user = identity('linked-account');
  const google = user.identities[0];
  user.identities.push({
    provider: 'discord',
    identity_data: { ...google.identity_data, full_name: 'Discord player' },
  });
  rpc.mockResolvedValueOnce({ id: 'legacy-player' });
  const { response } = await callback(user, 'discord');
  expect(response.headers.get('location')).toBe('/build?deck=demo');
  expect(rpc).toHaveBeenCalledWith(
    'mc_resolve_account',
    expect.objectContaining({ p_auth_user_id: user.id, p_name: 'Discord player' })
  );
});

it.each([
  identity('auth-player', 'changed@example.org'),
  identity('auth-player', undefined, false),
])('requires an explicit link if the OAuth email differs or is unverified', async (user) => {
  rpc.mockResolvedValueOnce(null);
  api.mockResolvedValue(new Response(null, { status: 204 }));
  const { response } = await callback(user);
  expect(rpc.mock.lastCall?.[1]).toMatchObject({ p_auth_user_id: 'auth-player', p_email: null });
  expect(response.headers.get('location')).toContain('error=Review');
  expect(api.mock.lastCall?.[0]).toContain('/logout?scope=local');
});

it('does not resolve unconfirmed users, even if editable metadata says otherwise', async () => {
  api.mockResolvedValueOnce(Response.json({ ...identity('a'), email_confirmed_at: null }));
  expect(await getUser(viewer())).toBeNull();
  expect(rpc).not.toHaveBeenCalled();
});

it('rejects missing flow cookies or PKCE verifiers before any exchange', async () => {
  const action = 'callback/google?code=fixture';
  for (const cookie of ['', '__Host-mc-return=google%3A%2Fheroes']) {
    const response = await GET(context(action, cookie));
    expect(response.headers.get('location')).toMatch(/^\/account\/error/);
  }
  expect(api).not.toHaveBeenCalled();
  expect(rpc).not.toHaveBeenCalled();
});

it('propagates refreshed cookies with private headers and never returns credentials', async () => {
  const request = viewer(-60);
  api
    .mockResolvedValueOnce(Response.json(session()))
    .mockResolvedValueOnce(Response.json(identity('a')));
  rpc.mockResolvedValueOnce({ id: 'legacy-player', isAdmin: true });
  const response = await handle({ event: request, resolve: async () => GET(request) });
  expect(api.mock.calls[0][0]).toContain('/token?grant_type=refresh_token');
  expect(response?.headers.get('cache-control')).toMatch(/private.*no-store/);
  expect(response?.headers.get('pragma')).toBe('no-cache');
  expect([...request.cookies.headers()]).toContainEqual(
    expect.stringMatching(/^__Host-mc-session=.*HttpOnly/)
  );
  expect(await response?.json()).toEqual({
    user: {
      id: 'legacy-player',
      email: 'player@example.org',
      name: 'Provider',
      image: 'https://example.org/photo',
    },
  });
});

it.each([
  'https://example.org',
  '//example.org',
  '/\\example.org',
  '/..//example.org',
  'blob:https://app.example.org/id',
])('rejects non-local return URLs: %s', (path) =>
  expect(callbackPath(path, new URL('https://app.example.org/signin'))).toBe('/')
);
