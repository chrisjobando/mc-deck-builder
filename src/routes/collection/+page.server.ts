import { error, redirect } from '@sveltejs/kit';

import { getUser, getUserCollection } from '@/lib/auth';
import { loadCollectionCards, loadCollectionHeroes } from '@/lib/builder-data';
import { signInWithReturn } from '@/lib/clientFetch';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  event.setHeaders({ 'Cache-Control': 'private, no-store' });
  const user = await getUser(event);
  if (!user?.id) redirect(302, signInWithReturn('/collection'));
  const [initial, heroes, cards] = await Promise.all([
    getUserCollection(event),
    loadCollectionHeroes(),
    loadCollectionCards(),
  ]);
  if (!initial) error(404, 'Page not found');
  return { initial, heroes, cards };
};
