import { defineMiddleware } from 'astro/middleware';

import { AUTH_PATH, hasSession, refreshHeaders } from '@/lib/authConfig';

export const onRequest = defineMiddleware(async (context, next) => {
  const privateRequest = context.url.pathname.startsWith(`${AUTH_PATH}/`) || hasSession(context);
  const response = await next();
  const headers = refreshHeaders.get(context.request);
  if (privateRequest || headers) response.headers.set('Cache-Control', 'private, no-store');
  for (const [name, value] of Object.entries(headers ?? {})) response.headers.set(name, value);
  return response;
});
