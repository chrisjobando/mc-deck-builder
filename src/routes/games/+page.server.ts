import { redirect } from '@sveltejs/kit';

import { getUser } from '@/lib/auth';
import { signInWithReturn } from '@/lib/clientFetch';
import { loadGames } from '@/lib/gameData';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  event.setHeaders({ 'Cache-Control': 'private, no-store' });
  const user = await getUser(event);
  if (!user?.id) redirect(302, signInWithReturn(event.url.pathname + event.url.search));
  const params = event.url.searchParams;
  return {
    games: await loadGames(user.id, params),
    campaignId: params.get('campaign'),
    deckId: params.get('deck'),
    sessionCode: params.get('session'),
    viewer: user.id,
  };
};
