import { waitUntil } from '@vercel/functions';

import { AUTH_PATH, hasSession, refreshHeaders } from '@/lib/authConfig';
import { isLocalRequest, PREVIEW_SEARCH } from '@/lib/preview';
import { reportError } from '@/lib/sentry';

import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';

export const handle: Handle = async ({ event, resolve }) => {
  if (
    event.request.method === 'GET' &&
    event.request.headers.get('sec-fetch-dest') === 'document' &&
    !event.isDataRequest &&
    !event.isSubRequest &&
    event.route.id &&
    event.route.id !== '/preview' &&
    !event.route.id.startsWith('/api/') &&
    isLocalRequest(event)
  ) {
    // Preserve the path for relative assets. Only the iframe should load the page's data.
    const shell = new URL(event.url);
    shell.search = PREVIEW_SEARCH;
    return event.fetch(shell, { credentials: 'omit' });
  }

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

export const handleError: HandleServerError = ({ kind, error, event }) => {
  if (kind !== 'unknown') return;
  if (reportError) waitUntil(reportError('server', error, event.route.id));
  else console.error(error);
};
