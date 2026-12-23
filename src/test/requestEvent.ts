import { parseCookieHeader, serializeCookieHeader } from '@supabase/ssr';

import type { Cookies, RequestEvent } from '@sveltejs/kit';

export function createRequestEvent({
  params = {},
  request,
}: {
  params?: Record<string, string>;
  request: Request;
}) {
  const values = new Map(
    parseCookieHeader(request.headers.get('cookie') ?? '').map(({ name, value }) => [name, value])
  );
  const headers = new Map<string, string>();
  const cookies: Pick<Cookies, 'delete' | 'get' | 'getAll' | 'serialize' | 'set'> & {
    headers(): string[];
  } = {
    delete(name, options) {
      cookies.set(name, '', { ...options, maxAge: 0 });
    },
    get(name) {
      return values.get(name);
    },
    getAll() {
      return [...values].flatMap(([name, value]) => (value === undefined ? [] : [{ name, value }]));
    },
    headers() {
      return [...headers.values()];
    },
    serialize(name, value, options = {}) {
      return serializeCookieHeader(name, value, options);
    },
    set(name, value, options = {}) {
      if (options.maxAge === 0) values.delete(name);
      else values.set(name, value);
      headers.set(name, serializeCookieHeader(name, value, options));
    },
  };
  // Tests invoke server handlers directly; SvelteKit supplies the remaining fields at runtime.
  return { cookies, locals: {}, params, request, url: new URL(request.url) } as RequestEvent & {
    cookies: typeof cookies;
  };
}
