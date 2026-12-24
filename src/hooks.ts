import { isLocalHost, PREVIEW_SEARCH } from '@/lib/preview';

import type { Reroute } from '@sveltejs/kit/hooks';

export const reroute: Reroute = ({ url }) => {
  if (!isLocalHost(url.hostname) || url.pathname.startsWith('/api/')) return;
  // Hydrate the local shell at the requested address, never inside its app frame.
  const shell = import.meta.env.SSR
    ? url.search === PREVIEW_SEARCH
    : document.querySelector('iframe[data-preview-frame]');
  if (shell) return '/preview';
};
