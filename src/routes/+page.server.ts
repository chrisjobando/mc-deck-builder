import { getUser } from '@/lib/auth';
import { loadHeroList } from '@/lib/builder-data';
import { rpc } from '@/lib/db';
import { ALWAYS_OWNED_CODES } from '@/lib/packs';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  const viewer = getUser(event);
  const [user, heroes, { cardCount, recent }] = await Promise.all([
    viewer,
    loadHeroList(),
    viewer.then((player) =>
      rpc<{ cardCount: number; recent: { id: string; name: string } | null }>('mc_home', {
        p_owner: player?.id ?? null,
      })
    ),
  ]);
  if (user) event.setHeaders({ 'Cache-Control': 'private, no-store' });
  const core = heroes.filter((hero) => hero.packCode && ALWAYS_OWNED_CODES.has(hero.packCode));
  return {
    signedIn: !!user,
    core,
    featured: core.filter((hero) => hero.imageUrl).slice(0, 3),
    heroCount: heroes.length,
    cardCount,
    recent,
  };
};
