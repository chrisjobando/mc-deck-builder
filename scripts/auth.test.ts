import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';

import { dev } from 'astro';

function authForm(html: string, action: string) {
  const form = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/gi)].find(([tag]) =>
    tag.includes(`action="${action}"`)
  );
  assert.ok(form, `Missing ${action} form`);
  const fields = new Map<string, string>();
  for (const [tag] of form[0].matchAll(/<input\b[^>]*>/gi)) {
    const name = tag.match(/\bname="([^"]+)"/)?.[1];
    const value = tag.match(/\bvalue="([^"]*)"/)?.[1];
    if (name && value !== undefined) fields.set(name, value);
  }
  const csrfToken = fields.get('csrfToken');
  assert.ok(csrfToken, `Missing form token for ${action}`);
  return { callbackUrl: fields.get('callbackUrl'), csrfToken };
}

test('Astro serves the Auth.js routes without a database connection', async (t) => {
  Object.assign(process.env, {
    AUTH_DISCORD_ID: 'test-discord',
    AUTH_DISCORD_SECRET: randomUUID(),
    AUTH_GOOGLE_ID: 'test-google',
    AUTH_GOOGLE_SECRET: randomUUID(),
    AUTH_SECRET: randomUUID(),
    AUTH_TRUST_HOST: 'true',
    DATABASE_URL: 'postgresql://localhost:1/unused',
  });
  const server = await dev({ logLevel: 'error', server: { host: '127.0.0.1', port: 0 } });
  t.after(() => server.stop());
  const origin = `http://127.0.0.1:${server.address.port}`;
  const base = `${origin}/api/auth`;

  const providerResponse = await fetch(`${base}/providers`);
  const providers = await providerResponse.json();
  for (const id of ['google', 'discord']) {
    assert.equal(providers[id].signinUrl, `${base}/signin/${id}`);
    assert.equal(providers[id].callbackUrl, `${base}/callback/${id}`);
  }

  const loginRedirect = await fetch(`${base}/signin?callbackUrl=%2Fheroes`, { redirect: 'manual' });
  assert.equal(loginRedirect.status, 302);
  const loginPage = new URL(loginRedirect.headers.get('location') ?? '', origin);
  assert.equal(loginPage.pathname, '/account/signin');
  const signIn = await fetch(loginPage);
  assert.equal(signIn.status, 200);
  const cookies = signIn.headers.getSetCookie();
  assert.ok(cookies.some((value) => value.startsWith('authjs.csrf-token=')));
  const callback = encodeURIComponent(`${origin}/heroes`);
  assert.ok(cookies.some((value) => value.startsWith(`authjs.callback-url=${callback};`)));
  const html = await signIn.text();
  for (const id of ['google', 'discord'])
    assert.equal(authForm(html, `/api/auth/signin/${id}`).callbackUrl, '/heroes');
  const external = await fetch(`${origin}/account/signin?callbackUrl=https://example.org/`);
  assert.equal(authForm(await external.text(), '/api/auth/signin/google').callbackUrl, '/');
  const retry = await fetch(`${origin}/account/error?callbackUrl=%2Fbuild%3Fdeck%3Ddemo`);
  assert.match(
    await retry.text(),
    /href="\/api\/auth\/signin\?callbackUrl=%2Fbuild%3Fdeck%3Ddemo"/
  );

  const session = await fetch(`${base}/session`);
  assert.equal(await session.json(), null);
  assert.equal((await fetch(`${origin}/admin/design`, { redirect: 'manual' })).status, 404);
  for (const [method, path] of [
    ['POST', '/api/sessions'],
    ['GET', '/api/sessions/ABC123'],
    ['PATCH', '/api/sessions/ABC123'],
    ['POST', '/api/sessions/ABC123/join'],
    ['PATCH', '/api/sessions/ABC123/participant'],
    ['POST', '/api/sessions/ABC123/save-deck'],
    ['POST', '/api/sessions/ABC123/seats'],
    ['PATCH', '/api/sessions/ABC123/status'],
    ['POST', '/api/builder/save'],
    ['GET', '/api/builder/recommendations'],
    ['GET', '/api/builder/import'],
    ['POST', '/api/builder/import'],
    ['POST', '/api/decks/import'],
    ['POST', '/api/campaigns'],
    ['POST', '/api/games'],
    ['GET', '/api/games/history'],
    ['GET', '/api/games/options'],
    ['GET', '/api/games/example'],
    ['DELETE', '/api/games/example'],
    ['PUT', '/api/decks/example'],
    ['DELETE', '/api/decks/example'],
    ['PUT', '/api/user/profile'],
    ['PUT', '/api/user/collection'],
    ['GET', '/api/user/collection-gaps'],
  ]) {
    const response = await fetch(`${origin}${path}`, { method, redirect: 'manual' });
    assert.equal(response.status, 302, `${method} ${path}`);
    assert.equal(response.headers.get('location'), '/api/auth/signin');
  }

  for (const path of [
    '/build',
    '/build?hero=01001a',
    '/build?deck=example',
    '/build?session=ABC123',
    '/decks',
    '/games',
    '/profile',
    '/collection',
    '/sessions',
    '/sessions?join=ABC123',
    '/sessions/ABC123',
  ]) {
    const page = await fetch(`${origin}${path}`, { redirect: 'manual' });
    assert.equal(page.status, 302);
    const login = new URL(page.headers.get('location') ?? '', origin);
    assert.equal(login.pathname, '/api/auth/signin');
    assert.equal(login.searchParams.get('callbackUrl'), path);
  }

  const signOut = await fetch(`${base}/signout`);
  const { csrfToken } = authForm(await signOut.text(), '/api/auth/signout');
  const cookie = signOut.headers
    .getSetCookie()
    .map((item) => item.split(';')[0])
    .join('; ');
  const result = await fetch(`${base}/signout`, {
    method: 'POST',
    headers: { cookie, origin },
    body: new URLSearchParams({ csrfToken, callbackUrl: '/heroes' }),
    redirect: 'manual',
  });
  assert.equal(result.status, 302);
  assert.equal(result.headers.get('location'), `${origin}/heroes`);
});
