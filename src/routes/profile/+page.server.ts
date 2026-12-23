import { error, redirect } from '@sveltejs/kit';

import { getUser, getUserWithAdmin } from '@/lib/auth';
import { signInWithReturn } from '@/lib/clientFetch';
import { ALL_PACKS, ALWAYS_OWNED_CODES } from '@/lib/packs';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  event.setHeaders({ 'Cache-Control': 'private, no-store' });
  const user = await getUser(event);
  if (!user?.id) redirect(302, signInWithReturn('/profile'));
  const profile = await getUserWithAdmin(event);
  if (!profile) error(404, 'Page not found');
  const owned = ALL_PACKS.filter(
    ({ code }) => ALWAYS_OWNED_CODES.has(code) || profile.ownedPacks.includes(code)
  ).length;
  const tracking = profile.collectionTracking && profile.ownedPacks.length > 0;
  const collectionLabel = !profile.collectionTracking
    ? 'Tracking off'
    : tracking
      ? `${owned} of ${ALL_PACKS.length} owned`
      : 'Set up collection';
  return {
    profile: { name: profile.name, email: profile.email, image: profile.image },
    providerImage: user.image,
    viewerId: user.id,
    owned,
    tracking,
    collectionLabel,
    passwordChanged: event.url.searchParams.get('password') === 'changed',
  };
};
