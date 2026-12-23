import { redirect } from '@sveltejs/kit';

import { getUser } from '@/lib/auth';
import { loadEncounterSets } from '@/lib/builder-data';
import { loadCampaigns } from '@/lib/campaignData';
import { signInWithReturn } from '@/lib/clientFetch';
import { rpc } from '@/lib/db';

import type { SessionSummary } from '@/lib/lobby';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  event.setHeaders({ 'Cache-Control': 'private, no-store' });
  const user = await getUser(event);
  if (!user?.id) redirect(302, signInWithReturn(event.url.pathname + event.url.search));
  const [campaigns, sets, sessions] = await Promise.all([
    loadCampaigns(user.id),
    loadEncounterSets(),
    rpc<SessionSummary[]>('mc_session_list', { p_actor: user.id }),
  ]);
  return {
    campaigns: campaigns.filter((campaign) => campaign.next),
    sets,
    sessions,
    userId: user.id,
    campaignId: event.url.searchParams.get('campaign'),
    initialCode: event.url.searchParams.get('join') ?? '',
  };
};
