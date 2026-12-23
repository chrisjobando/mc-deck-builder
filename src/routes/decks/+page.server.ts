import { redirect } from '@sveltejs/kit';

import { getUser, getUserCollection } from '@/lib/auth';
import { loadDeckLibrary } from '@/lib/builder-data';
import { signInWithReturn } from '@/lib/clientFetch';
import { summarizeDecks } from '@/lib/deckLibrary';
import { getAvailableAspects } from '@/lib/deckRules';
import { activePacks } from '@/lib/packs';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  event.setHeaders({ 'Cache-Control': 'private, no-store' });
  const user = await getUser(event);
  if (!user?.id) redirect(302, signInWithReturn(event.url.pathname + event.url.search));
  const [library, collection] = await Promise.all([
    loadDeckLibrary(user.id),
    getUserCollection(event),
  ]);
  return {
    available: getAvailableAspects(new Set(collection?.ownedPacks)),
    decks: summarizeDecks(library, new Set(activePacks(collection))),
    heroes: library.heroes.map(({ id, name, isMultiAspect, packName }) => ({
      id,
      name,
      isMultiAspect,
      packName,
    })),
  };
};
