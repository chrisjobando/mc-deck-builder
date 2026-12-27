import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { createServer } from 'vite';

import type { TestContext } from 'node:test';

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

async function serve(t: TestContext, configFile?: string) {
  const cacheDir = await mkdtemp(join(tmpdir(), 'mc-auth-test-'));
  const server = await createServer({
    cacheDir,
    configFile,
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0 },
  });
  t.after(async () => {
    await server.close();
    await rm(cacheDir, { recursive: true, force: true });
  });
  await server.listen();
  const address = server.httpServer?.address();
  assert.ok(address && typeof address !== 'string');
  return `http://127.0.0.1:${address.port}`;
}

test('SvelteKit serves the account routes without a Supabase connection', async (t) => {
  Object.assign(process.env, {
    PUBLIC_SUPABASE_URL: 'http://127.0.0.1:1',
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable',
    SUPABASE_SECRET_KEY: 'test-secret',
    PUBLIC_TURNSTILE_SITE_KEY: '',
  });
  const origin = await serve(t);
  const base = `${origin}/api/auth`;

  const sample = await fetch(`${base}/session`, { headers: { cookie: 'mc-demo-player=ada' } });
  assert.equal(await sample.json(), null);
  const documentRequest = {
    headers: { 'Sec-Fetch-Dest': 'document' },
    redirect: 'manual',
  } as const;
  const preview = await fetch(`${origin}/account/signin?callbackUrl=%2Fheroes`, documentRequest);
  assert.equal(preview.status, 200);
  assert.match(preview.headers.get('cache-control') ?? '', /no-store/);
  const shell = await preview.text();
  assert.match(shell, /<div\b[^>]*data-ob-preview-shell/);
  assert.equal(shell.match(/<iframe\b[^>]*data-preview-frame/g)?.length, 1);
  assert.doesNotMatch(
    shell,
    /<form\b|name="csrfToken"|name="mc-demo-app"|<[a-z][^<>]*\sdata-preview-(?:tools|controls)\b/
  );
  const bookmark = await fetch(`${origin}/preview`, documentRequest);
  assert.equal(bookmark.headers.get('location'), '/browse');

  const providerResponse = await fetch(`${base}/providers`, documentRequest);
  const providers = await providerResponse.json();
  for (const id of ['google', 'discord']) {
    assert.equal(providers[id].signinUrl, `${base}/signin/${id}`);
    assert.equal(providers[id].callbackUrl, `${base}/callback/${id}`);
  }

  const loginRedirect = await fetch(`${base}/signin?callbackUrl=%2Fheroes`, { redirect: 'manual' });
  assert.equal(loginRedirect.status, 302);
  const loginPage = new URL(loginRedirect.headers.get('location') ?? '', origin);
  assert.equal(loginPage.pathname, '/account/signin');
  const signIn = await fetch(loginPage, { headers: { 'Sec-Fetch-Dest': 'iframe' } });
  assert.equal(signIn.status, 200);
  const cookies = signIn.headers.getSetCookie();
  assert.ok(cookies.some((value) => /^mc-csrf=.*HttpOnly/i.test(value)));
  assert.match(signIn.headers.get('cache-control') ?? '', /no-store/);
  const html = await signIn.text();
  assert.doesNotMatch(html, /data-preview-frame/);
  assert.match(html, /href="\/privacy"[^>]*>Privacy policy<\/a>/);
  assert.match(html, /href="\/terms"[^>]*>Terms of use<\/a>/);
  assert.equal(authForm(html, '/api/auth/signin/email').callbackUrl, '/heroes');
  for (const action of ['signup', 'verify', 'forgot-password', 'reset-password']) {
    const page = await fetch(`${origin}/account/${action}?callbackUrl=%2Fdecks`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('cache-control') ?? '', /no-store/);
    const accountHtml = await page.text();
    assert.match(accountHtml, /href="\/privacy"[^>]*>Privacy policy<\/a>/);
    assert.match(accountHtml, /href="\/terms"[^>]*>Terms of use<\/a>/);
    assert.equal(authForm(accountHtml, `/api/auth/${action}`).callbackUrl, '/decks');
    if (action === 'verify' || action === 'reset-password')
      assert.match(accountHtml, /pattern="\[0-9\]\{6,10\}"/);
  }
  const privacy = await fetch(`${origin}/privacy`, {
    headers: { 'Sec-Fetch-Dest': 'iframe' },
    redirect: 'manual',
  });
  assert.equal(privacy.status, 200);
  assert.equal(privacy.headers.get('location'), null);
  const policy = (await privacy.text()).replace(/\s+/g, ' ');
  assert.match(policy, /<h1\b[^>]*>Privacy policy<\/h1>/);
  assert.match(policy, /<footer\b[^>]*>[\s\S]*href="\/privacy"/);
  const githubLinks = policy.match(/<a\b[^>]*href="https:\/\/github\.com\/[^"]+"[^>]*>/g);
  assert.ok(githubLinks);
  for (const link of githubLinks) assert.match(link, /\btarget="_top"/);
  assert.match(policy, /<footer\b[^>]*>[\s\S]*href="\/terms"/);
  assert.match(policy, /href="mailto:obando-app-support@googlegroups\.com"/);
  assert.match(policy, /no self-service account-deletion control/);
  assert.match(
    policy,
    /Contacting support does not automatically delete your account or shared content\./
  );
  assert.doesNotMatch(
    policy,
    /<form\b|challenges\.cloudflare\.com|no dedicated private privacy-request/
  );
  const terms = await fetch(`${origin}/terms`, { redirect: 'manual' });
  assert.equal(terms.status, 200);
  assert.equal(terms.headers.get('location'), null);
  const conditions = await terms.text();
  assert.match(conditions, /<h1\b[^>]*>Terms of use<\/h1>/);
  assert.match(conditions, /href="\/privacy"[^>]*>Privacy policy<\/a>/);
  assert.match(conditions, /href="mailto:obando-app-support@googlegroups\.com"/);
  assert.doesNotMatch(conditions, /<form\b|challenges\.cloudflare\.com/);
  for (const action of [
    'signup',
    'signin/email',
    'verify',
    'resend',
    'forgot-password',
    'reset-password',
    'change-password',
  ]) {
    const denied = await fetch(`${base}/${action}`, {
      method: 'POST',
      headers: { origin },
      body: new URLSearchParams({ csrfToken: 'invalid' }),
      redirect: 'manual',
    });
    assert.equal(denied.status, 403, action);
  }
  for (const id of ['google', 'discord']) {
    const form = authForm(html, `/api/auth/signin/${id}`);
    assert.equal(form.callbackUrl, '/heroes');
    const response = await fetch(`${base}/signin/${id}`, {
      method: 'POST',
      headers: { cookie: cookies.map((value) => value.split(';')[0]).join('; '), origin },
      body: new URLSearchParams({ csrfToken: form.csrfToken, callbackUrl: form.callbackUrl }),
      redirect: 'manual',
    });
    assert.equal(response.status, 302);
    const authorize = new URL(response.headers.get('location') ?? '');
    assert.equal(authorize.origin, process.env.PUBLIC_SUPABASE_URL);
    assert.equal(authorize.searchParams.get('provider'), id);
    assert.equal(authorize.searchParams.get('redirect_to'), `${base}/callback/${id}`);
    assert.ok(authorize.searchParams.get('code_challenge'));
    assert.equal(authorize.searchParams.get('code_challenge_method')?.toLowerCase(), 's256');
    assert.ok(
      response.headers.getSetCookie().some((value) => /code-verifier=.*HttpOnly/i.test(value))
    );
    const destination = response.headers
      .getSetCookie()
      .find((value) => value.startsWith('mc-return='));
    assert.ok(destination);
    assert.equal(decodeURIComponent(destination.split(';')[0]), `mc-return=${id}:/heroes`);
    assert.match(destination, /;\s*HttpOnly/i);
    assert.match(response.headers.get('cache-control') ?? '', /no-store/);
  }
  const external = await fetch(`${origin}/account/signin?callbackUrl=https://example.org/`);
  assert.equal(authForm(await external.text(), '/api/auth/signin/google').callbackUrl, '/');
  const retry = await fetch(`${origin}/account/error?callbackUrl=%2Fbuild%3Fdeck%3Ddemo`);
  assert.match(
    await retry.text(),
    /href="\/api\/auth\/signin\?callbackUrl=%2Fbuild%3Fdeck%3Ddemo"/
  );

  const session = await fetch(`${base}/session`);
  assert.equal(await session.json(), null);
  assert.match(session.headers.get('cache-control') ?? '', /private.*no-store/);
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
    ['PATCH', '/api/campaigns'],
    ['PATCH', '/api/campaigns/example'],
    ['DELETE', '/api/campaigns/example'],
    ['POST', '/api/games'],
    ['GET', '/api/games/history'],
    ['GET', '/api/games/options'],
    ['GET', '/api/sessions/options'],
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
    '/games?join=ABC123',
    '/games?newSession=example',
    '/profile',
    '/account/change-password',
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
  for (const [source, token] of [
    [origin, 'bad'],
    ['https://example.org', csrfToken],
  ]) {
    const denied = await fetch(`${base}/signout`, {
      method: 'POST',
      headers: { cookie, origin: source },
      body: new URLSearchParams({ csrfToken: token }),
      redirect: 'manual',
    });
    assert.equal(denied.status, 403);
  }
  const result = await fetch(`${base}/signout`, {
    method: 'POST',
    headers: { cookie, origin },
    body: new URLSearchParams({ csrfToken, callbackUrl: '/heroes' }),
    redirect: 'manual',
  });
  assert.equal(result.status, 302);
  assert.equal(result.headers.get('location'), `${origin}/heroes`);
});

test('the local demo switches players without sharing private decks or enabling real sign-in', async (t) => {
  const origin = await serve(t, join('scripts', 'demo', 'vite.demo.ts'));
  const change = (player: string, returnTo: string, source = origin) =>
    fetch(`${origin}/_preview/player`, {
      method: 'POST',
      headers: { origin: source },
      body: new URLSearchParams({ player, returnTo }),
      redirect: 'manual',
    });
  const switchTo = async (player: string, returnTo = '/decks', expected = returnTo) => {
    const response = await change(player, returnTo);
    assert.equal(response.status, 303);
    assert.equal(response.headers.get('location'), expected);
    const [cookie] = response.headers.getSetCookie();
    assert.match(cookie, /^mc-demo-player=.*HttpOnly.*SameSite=Strict/i);
    return cookie.split(';')[0];
  };
  const session = async (cookie = '') =>
    (await fetch(`${origin}/api/auth/session`, { headers: { cookie } })).json();
  const write = (path: string, body: object, cookie = '', method = 'POST') =>
    fetch(origin + path, {
      method,
      redirect: 'manual',
      headers: { origin, cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  assert.equal((await session()).user.id, 'ada');
  const wrapper = await fetch(`${origin}/decks`, { headers: { 'Sec-Fetch-Dest': 'document' } });
  assert.equal(wrapper.status, 200);
  const shell = await wrapper.text();
  assert.match(shell, /<div\b[^>]*data-ob-preview-shell/);
  assert.equal(shell.match(/<iframe\b/g)?.length, 1);
  assert.match(shell, /<iframe\b[^>]*name="mc-demo-app"/);
  assert.equal(shell.match(/<[a-z][^<>]*\sdata-preview-tools\b/g)?.length, 1);
  assert.match(
    shell,
    /<header\b[\s\S]*?Local preview[\s\S]*?data-preview-tools[\s\S]*?<\/header>[\s\S]*?<iframe\b[^>]*data-preview-frame/
  );
  assert.doesNotMatch(shell, /<details\b[\s\S]*?data-preview-tools/);
  assert.doesNotMatch(shell, /Night Watch|ada@example\.invalid/);
  const library = await fetch(`${origin}/decks`, { headers: { 'Sec-Fetch-Dest': 'iframe' } });
  assert.equal(library.status, 200);
  const app = await library.text();
  assert.match(app, /Night Watch/);
  assert.doesNotMatch(app, /data-preview-controls|data-preview-tools|id="preview-player"/);
  for (const [path, target] of [
    ['/sessions', '/games'],
    ['/sessions?join=ABC123', '/games?join=ABC123'],
    ['/sessions?campaign=my%20run', '/games?newSession=my%20run'],
  ]) {
    const legacy = await fetch(origin + path, { redirect: 'manual' });
    assert.equal(legacy.status, 307);
    assert.equal(legacy.headers.get('location'), target);
  }
  const choices = await fetch(`${origin}/api/sessions/options`);
  assert.match(choices.headers.get('cache-control') ?? '', /no-store/);
  assert.deepEqual(
    (await choices.json()).decks.map((deck: { name: string }) => deck.name),
    ['Night Watch']
  );
  assert.equal((await change('unknown', '/')).status, 400);
  assert.equal((await change('ben', '/', 'https://example.org')).status, 403);
  assert.equal((await write('/api/auth/signin/google', {})).status, 403);
  assert.equal((await write('/api/decks/import', { input: '123' })).status, 400);
  const saved = await write('/api/builder/save', {
    name: 'Local draft',
    heroCardId: '01001a',
    aspects: ['Justice'],
    cards: [],
  });
  assert.equal(saved.status, 201);
  const { deckId } = await saved.json();
  const ben = await switchTo('ben', `/build?deck=${deckId}`, '/decks');
  assert.equal((await session(ben)).user.id, 'ben');
  const edit = `/api/decks/${deckId}`;
  assert.equal((await write(edit, { name: 'Not mine' }, ben, 'PUT')).status, 403);
  const guest = await switchTo('guest', '/decks', '/');
  assert.equal(await session(guest), null);
  const prompt = await fetch(`${origin}/decks`, { headers: { cookie: guest } });
  assert.equal(new URL(prompt.url).pathname, '/account/signin');
  assert.doesNotMatch(await prompt.text(), /type="password"|action="\/api\/auth\/signin/);
  assert.equal((await write(edit, { name: 'Signed out' }, guest, 'PUT')).status, 302);
  await switchTo(
    'ben',
    '/account/signin?callbackUrl=%2Fgames%3Fjoin%3Dabc123%26deck%3Dprivate',
    '/games?join=ABC123'
  );
  await switchTo('ben', '/games?join=invalid&campaign=private', '/games');
  const ada = await switchTo('ada', '/account/signin?callbackUrl=%2Fprofile', '/profile');
  assert.equal((await write(edit, { name: 'Still mine' }, ada, 'PUT')).status, 204);

  const team = (action: string, cookie = ada, player = 'ada') =>
    write('/_preview/team', { action, code: 'ABC123', player }, cookie);
  assert.equal((await team('join')).status, 200);
  assert.equal((await team('pick')).status, 409);
  assert.equal((await team('pick', ben, 'ben')).status, 403);
  const room = '/api/sessions/ABC123';
  assert.equal((await write(`${room}/status`, { status: 'drafting' }, ada, 'PATCH')).status, 200);
  const pick = { heroCardId: '01040a', aspects: ['Justice'] };
  assert.equal((await write(`${room}/participant`, pick, ben, 'PATCH')).status, 200);
  assert.equal((await team('pick')).status, 200);
  const response = await fetch(origin + room, { headers: { cookie: ada } });
  const { participants } = await response.json();
  const locked = participants.filter((p: { isLocked: boolean }) => p.isLocked);
  assert.equal(locked.length, 1);
  assert.notEqual(locked[0].userId, 'ada');
  assert.notEqual(locked[0].userId, 'ben');
  assert.notEqual(locked[0].heroCardId, pick.heroCardId);
});
