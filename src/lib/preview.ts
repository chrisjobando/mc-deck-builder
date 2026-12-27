import type { RequestEvent } from '@sveltejs/kit';

export const PREVIEW_SEARCH = '?__mc_local_preview';

export function isLocalHost(hostname: string) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
}

export function isLocalRequest({
  getClientAddress,
  url,
}: Pick<RequestEvent, 'getClientAddress' | 'url'>) {
  return (
    !import.meta.env.MC_VERCEL_BUILD &&
    isLocalHost(url.hostname) &&
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(getClientAddress())
  );
}
