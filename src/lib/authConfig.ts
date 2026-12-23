import { createServerClient, parseCookieHeader } from '@supabase/ssr';

import type { RequestEvent } from '@sveltejs/kit';

export const AUTH_PATH = '/api/auth';

export const MIN_PASSWORD_LENGTH = 12;

export const PROVIDERS = [
  { id: 'google', name: 'Google' },
  { id: 'discord', name: 'Discord' },
] as const;

export function authClient({ cookies, request, url }: RequestEvent) {
  const jar = new Map(
    parseCookieHeader(request.headers.get('cookie') ?? '').map(({ name, value }) => [name, value])
  );
  return createServerClient(
    import.meta.env.PUBLIC_SUPABASE_URL,
    import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookieOptions: { name: cookieName(url, 'session'), ...cookieOptions(url) },
      cookies: {
        encode: 'tokens-only',
        getAll: () => Array.from(jar, ([name, value]) => ({ name, value })),
        setAll(updates, headers) {
          if (Object.keys(headers).length) refreshHeaders.set(request, headers);
          for (const { name, value, options } of updates) {
            if (options.maxAge === 0) jar.delete(name);
            else jar.set(name, value);
            cookies.set(name, value, { ...options, ...cookieOptions(url) });
          }
        },
      },
    }
  ).auth;
}

export function callbackPath(requested: unknown, url: URL) {
  if (typeof requested !== 'string' || !URL.canParse(requested, url.origin)) return '/';
  const target = new URL(requested, url.origin);
  if (target.origin !== url.origin || !/^\/(?!\/)/.test(target.pathname)) return '/';
  const path = target.pathname + target.search + target.hash;
  return encodeURIComponent(path).length <= 3000 ? path : '/';
}

export function cookieName(url: URL, key: 'csrf' | 'email' | 'return' | 'session') {
  return `${url.protocol === 'https:' ? '__Host-' : ''}mc-${key}`;
}

export function cookieOptions(url: URL) {
  return { httpOnly: true, path: '/', sameSite: 'lax' as const, secure: url.protocol === 'https:' };
}

export function formToken({ cookies, url }: RequestEvent) {
  const name = cookieName(url, 'csrf');
  const existing = cookies.get(name);
  const token = existing && /^[0-9a-f-]{36}$/.test(existing) ? existing : crypto.randomUUID();
  cookies.set(name, token, { ...cookieOptions(url), maxAge: 3600 });
  return token;
}

export function hasSession({ cookies, url }: RequestEvent) {
  const name = cookieName(url, 'session');
  return cookies.get(name) !== undefined || cookies.get(`${name}.0`) !== undefined;
}

// Endpoint responses and rendered pages both need the SDK's refresh/cache headers.
export const refreshHeaders = new WeakMap<Request, Record<string, string>>();
