import { getUserOwnedPacks } from '@/lib/auth';
import { loadHeroGrid } from '@/lib/builder-data';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  event.setHeaders({ 'Cache-Control': 'private, no-store' });
  return { heroList: await loadHeroGrid(getUserOwnedPacks(event)) };
};
