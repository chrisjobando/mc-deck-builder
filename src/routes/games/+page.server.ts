import { redirect } from '@sveltejs/kit';

import { getUser } from '@/lib/auth';
import { signInWithReturn } from '@/lib/clientFetch';
import { loadGames, loadGamesHub } from '@/lib/gameData';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  event.setHeaders({ 'Cache-Control': 'private, no-store' });
  const user = await getUser(event);
  if (!user?.id) redirect(302, signInWithReturn(event.url.pathname + event.url.search));
  const params = event.url.searchParams;
  const [games, hub] = await Promise.all([
    loadGames(user.id, params),
    loadGamesHub(user.id, params),
  ]);
  return {
    games,
    hub,
    campaignId: params.get('campaign'),
    deckId: params.get('deck'),
    sessionCode: params.get('session'),
    viewer: user.id,
  };
};
