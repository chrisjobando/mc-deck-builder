import { error } from '@sveltejs/kit';

import { getUser, getUserOwnedPacks } from '@/lib/auth';
import { loadDeckView } from '@/lib/builder-data';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  event.setHeaders({ 'Cache-Control': 'private, no-store' });
  const user = await getUser(event);
  const [deck, collection] = await Promise.all([
    loadDeckView(event.params.id, user?.id),
    user?.id ? getUserOwnedPacks(event) : [],
  ]);
  if (!deck) error(404, 'Page not found');
  // Render the toolbar even when the card list cannot load, so owners can still unpublish.
  if (!deck.contents) event.locals.pageStatus = 422;
  return { deck, collection };
};
