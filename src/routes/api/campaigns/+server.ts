import { requireAuth } from '@/lib/auth';
import { loadEncounterSets } from '@/lib/builder-data';
import { campaignPlan } from '@/lib/campaigns';
import { rpc } from '@/lib/db';

import type { RequestHandler } from '@sveltejs/kit';

export const POST: RequestHandler = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id) return new Response(null, { status: 401 });
  let body: unknown;
  try {
    body = await context.request.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return Response.json({ error: 'Invalid JSON.' }, { status: 400 });
  }
  const plan = campaignPlan(body, await loadEncounterSets());
  if (typeof plan === 'string') return Response.json({ error: plan }, { status: 400 });
  const campaign = await rpc<{ id: string }>('mc_campaign_create', {
    p_owner: user.id,
    p_plan: plan,
  });
  return Response.json(campaign, { status: 201 });
};
