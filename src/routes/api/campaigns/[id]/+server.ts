import { campaignRequest } from '@/lib/campaignData';
import { campaignName } from '@/lib/campaigns';
import { rpc } from '@/lib/db';
import { isRecord } from '@/lib/deckInput';
import { EVENTS, notifySession } from '@/lib/realtime';

import type { RequestEvent, RequestHandler } from '@sveltejs/kit';

import type { CampaignUpdate } from '@/lib/games';

type ChangeResult =
  | { campaign: CampaignUpdate; status: 200 }
  | { sessions: string[]; status: 204 }
  | { status: 400 | 404 | 409 };

export const DELETE: RequestHandler = (context) => change(context, true);
export const PATCH: RequestHandler = (context) => change(context, false);

async function change(context: RequestEvent, remove: boolean) {
  const request = await campaignRequest(context);
  if (request instanceof Response) return request;
  const { body, owner } = request;
  const { id } = context.params;
  if (!id || id.includes('\0')) return invalid('Campaign not found.', 404);
  if (
    !isRecord(body) ||
    typeof body.version !== 'string' ||
    !body.version.trim() ||
    body.version.includes('\0')
  )
    return invalid('Refresh your campaigns before making changes.');
  if (Object.keys(body).length !== (remove ? 1 : 2)) return invalid('Choose one campaign change.');

  let action: 'archive' | 'delete' | 'rename' | 'restore';
  let name: string | null = null;
  if (remove) action = 'delete';
  else if (typeof body.archived === 'boolean') action = body.archived ? 'archive' : 'restore';
  else if ('name' in body) {
    name = campaignName(body.name);
    if (!name) return invalid('Use 1 to 80 characters for the campaign name.');
    action = 'rename';
  } else return invalid('Choose one campaign change.');

  const result = await rpc<ChangeResult>('mc_campaign_manage', {
    p_owner: owner,
    p_id: id,
    p_version: body.version,
    p_action: action,
    p_name: name,
  });
  switch (result.status) {
    case 200:
      return Response.json(result.campaign);
    case 204:
      await Promise.all(result.sessions.map((room) => notifySession(room, EVENTS.LOBBY_UPDATED)));
      return new Response(null, { status: 204 });
    case 400:
      return invalid('Invalid campaign change.');
    case 404:
      return invalid('Campaign not found. Refresh your campaigns.', 404);
    case 409:
      return invalid('This campaign changed elsewhere. Refresh before trying again.', 409);
  }
}

function invalid(error: string, status = 400) {
  return Response.json({ error }, { status });
}
