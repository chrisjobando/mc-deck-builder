import { redirect } from '@sveltejs/kit';

import { getUser } from '@/lib/auth';
import { signInWithReturn } from '@/lib/clientFetch';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  event.setHeaders({ 'Cache-Control': 'private, no-store' });
  const { url } = event;
  const user = await getUser(event);
  if (!user?.id) redirect(302, signInWithReturn(url.pathname + url.search));
  const join = url.searchParams.get('join');
  if (join !== null) redirect(307, `/games?join=${encodeURIComponent(join)}`);
  const campaign = url.searchParams.get('campaign');
  if (campaign) redirect(307, `/games?newSession=${encodeURIComponent(campaign)}`);
  redirect(307, '/games');
};
