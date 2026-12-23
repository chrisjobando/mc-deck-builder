import { error } from '@sveltejs/kit';

import { requireAdmin } from '@/lib/auth';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  if (!(await requireAdmin(event))) error(404, 'Page not found');
  event.setHeaders({ 'Cache-Control': 'private, no-store' });
};
