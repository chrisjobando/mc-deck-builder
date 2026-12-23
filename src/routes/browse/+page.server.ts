import { getUserOwnedPacks } from '@/lib/auth';
import { loadBrowseCards } from '@/lib/builder-data';
import { ALWAYS_OWNED_CODES } from '@/lib/packs';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  event.setHeaders({ 'Cache-Control': 'private, no-store' });
  const [{ cards, heroPacks, heroTypes, releases }, collection] = await Promise.all([
    loadBrowseCards(),
    getUserOwnedPacks(event),
  ]);
  const ownedPackNames = collection.length
    ? releases
        .filter(({ code }) => ALWAYS_OWNED_CODES.has(code) || collection.includes(code))
        .map(({ name }) => name)
    : [];
  return { cards, heroPacks, heroTypes, ownedPackNames };
};
