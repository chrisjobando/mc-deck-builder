import { loadEncounterSets } from '@/lib/builder-data';
import { campaignRequest } from '@/lib/campaignData';
import { campaignPlan } from '@/lib/campaigns';
import { rpc } from '@/lib/db';
import { isRecord } from '@/lib/deckInput';

import type { RequestHandler } from '@sveltejs/kit';

export const PATCH: RequestHandler = async (context) => {
  const request = await campaignRequest(context);
  if (request instanceof Response) return request;
  const ids = isRecord(request.body) && request.body.archiveIds;
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    !ids.every((id) => typeof id === 'string' && id.trim() && !id.includes('\0'))
  )
    return Response.json({ error: 'Choose campaigns to archive.' }, { status: 400 });
  const result = await rpc('mc_campaign_import_archives', {
    p_owner: request.owner,
    p_ids: [...new Set(ids)],
  });
  return Response.json(result);
};

export const POST: RequestHandler = async (context) => {
  const request = await campaignRequest(context);
  if (request instanceof Response) return request;
  const plan = campaignPlan(request.body, await loadEncounterSets());
  if (typeof plan === 'string') return Response.json({ error: plan }, { status: 400 });
  const campaign = await rpc<{ id: string }>('mc_campaign_create', {
    p_owner: request.owner,
    p_plan: plan,
  });
  return Response.json(campaign, { status: 201 });
};
