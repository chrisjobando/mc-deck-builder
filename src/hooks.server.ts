import { AUTH_PATH, hasSession, refreshHeaders } from '@/lib/authConfig';

import type { Handle } from '@sveltejs/kit/hooks';

export const handle: Handle = async ({ event, resolve }) => {
  const privateRequest = event.url.pathname.startsWith(`${AUTH_PATH}/`) || hasSession(event);
  const resolved = await resolve(event);
  // Keep Kit data requests successful so client navigation renders the same recovery controls.
  const response = new Response(
    resolved.body,
    event.locals.pageStatus && resolved.status === 200 && !event.isDataRequest
      ? { headers: resolved.headers, status: event.locals.pageStatus }
      : resolved
  );
  const headers = refreshHeaders.get(event.request);
  if (privateRequest || headers) response.headers.set('Cache-Control', 'private, no-store');
  for (const [name, value] of Object.entries(headers ?? {})) response.headers.set(name, value);
  return response;
};
