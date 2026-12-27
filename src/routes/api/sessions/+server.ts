import { requireAuth } from '@/lib/auth';
import { loadEncounterSets } from '@/lib/builder-data';
import { campaignPlan, campaignSessionName } from '@/lib/campaigns';
import { rpc } from '@/lib/db';
import { isRecord } from '@/lib/deckInput';
import { lobbySettings } from '@/lib/lobby';
import { difficultyOptions, recommendedModules } from '@/lib/scenario';

import type { RequestHandler } from '@sveltejs/kit';

import type { EncounterSet, LobbySettings } from '@/lib/lobby';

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
  if (!isRecord(body))
    return Response.json({ error: 'Expected session settings.' }, { status: 400 });
  const hostId = user.id;
  const sets = await loadEncounterSets();
  const { campaignId, newCampaign } = body;
  if (
    campaignId !== undefined &&
    (typeof campaignId !== 'string' || !campaignId || newCampaign !== undefined)
  )
    return Response.json({ error: 'Choose one campaign.' }, { status: 400 });
  const plan = newCampaign === undefined ? null : campaignPlan(newCampaign, sets);
  if (typeof plan === 'string') return Response.json({ error: plan }, { status: 400 });
  const setup =
    plan && body.useCampaignDefaults === true
      ? { ...campaignDefaults(plan.scenarios[0], sets), ...body }
      : body;
  const settings = lobbySettings(setup, sets, hostId);
  if (typeof settings === 'string') return Response.json({ error: settings }, { status: 400 });
  if (plan && plan.scenarios[0] !== settings.villainSetCode)
    return Response.json({ error: 'Start with the first campaign scenario.' }, { status: 400 });
  for (let attempt = 0; attempt < 5; attempt++) {
    const inviteCode = crypto.randomUUID().slice(0, 6).toUpperCase();
    try {
      const session = await rpc<{ id: string; inviteCode: string } | { error: 404 | 409 }>(
        'mc_session_create',
        {
          p_host: hostId,
          p_code: inviteCode,
          p_settings: settings,
          p_campaign: campaignId ?? null,
          p_plan: plan,
        }
      );
      if ('error' in session)
        return Response.json(
          {
            error:
              session.error === 404
                ? 'Campaign not found.'
                : 'Campaign progress changed. Reload to see the next scenario.',
          },
          { status: session.error }
        );
      return Response.json(
        { sessionId: session.id, inviteCode: session.inviteCode },
        { status: 201 }
      );
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === '23505')) throw error;
    }
  }
  return Response.json({ error: 'Could not reserve a code. Try again.' }, { status: 503 });
};

function campaignDefaults(villainSetCode: string, sets: EncounterSet[]): LobbySettings {
  return {
    collectionMode: 'combined',
    collectionOwnerId: null,
    modularSetCodes: [
      ...(difficultyOptions(sets, villainSetCode).standard ? ['standard'] : []),
      ...recommendedModules(sets, villainSetCode),
    ],
    name: campaignSessionName(villainSetCode, sets),
    villainSetCode,
  };
}
