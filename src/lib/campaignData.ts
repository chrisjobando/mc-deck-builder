import { requireAuth } from '@/lib/auth';
import { rpc } from '@/lib/db';

import type { RequestEvent } from '@sveltejs/kit';

import type { CampaignEntry } from '@/lib/games';

export async function campaignRequest(context: RequestEvent) {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id) return new Response(null, { status: 401 });
  try {
    const body: unknown = await context.request.json();
    return { body, owner: user.id };
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return Response.json({ error: 'Invalid JSON.' }, { status: 400 });
  }
}

export function loadCampaigns(ownerId: string) {
  return rpc<CampaignEntry[]>('mc_campaigns', { p_owner: ownerId });
}
