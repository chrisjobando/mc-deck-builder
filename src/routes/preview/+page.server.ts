import { error, redirect } from '@sveltejs/kit';

import { isLocalRequest } from '@/lib/preview';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
  if (!isLocalRequest(event)) error(404, 'Page not found');
  if (!event.isSubRequest) redirect(307, '/browse');
  event.setHeaders({ 'Cache-Control': 'private, no-store' });
  return { demo: import.meta.env.DEV && !!event.locals.preview };
};
