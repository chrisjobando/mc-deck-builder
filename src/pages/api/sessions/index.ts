import { requireAuth } from '@/lib/auth';
import { loadEncounterSets } from '@/lib/builder-data';
import { validateScenario } from '@/lib/campaignData';
import { campaignPlan } from '@/lib/campaigns';
import { prisma } from '@/lib/db';
import { isRecord } from '@/lib/deckInput';
import { lobbySettings } from '@/lib/lobby';

import type { APIRoute } from 'astro';

export const POST: APIRoute = async (context) => {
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
  const settings = lobbySettings(body, sets, hostId);
  if (typeof settings === 'string') return Response.json({ error: settings }, { status: 400 });
  const { campaignId, newCampaign } = body;
  if (
    campaignId !== undefined &&
    (typeof campaignId !== 'string' || !campaignId || newCampaign !== undefined)
  )
    return Response.json({ error: 'Choose one campaign.' }, { status: 400 });
  const plan = newCampaign === undefined ? null : campaignPlan(newCampaign, sets);
  if (typeof plan === 'string') return Response.json({ error: plan }, { status: 400 });
  if (plan && plan.scenarios[0] !== settings.villainSetCode)
    return Response.json({ error: 'Start with the first campaign scenario.' }, { status: 400 });
  for (let attempt = 0; attempt < 5; attempt++) {
    const inviteCode = crypto.randomUUID().slice(0, 6).toUpperCase();
    try {
      const session = await prisma.$transaction(async (tx) => {
        if (campaignId) {
          const error = await validateScenario(tx, hostId, campaignId, settings.villainSetCode);
          if (error) return error;
        }
        const campaign = plan
          ? await tx.campaign.create({
              data: { ...plan, ownerId: hostId },
              select: { id: true },
            })
          : null;
        return tx.session.create({
          data: {
            ...settings,
            campaignId: campaign?.id ?? campaignId,
            inviteCode,
            hostId,
            participants: { create: { userId: hostId } },
          },
          select: { id: true, inviteCode: true },
        });
      });
      if (session instanceof Response) return session;
      return Response.json(
        { sessionId: session.id, inviteCode: session.inviteCode },
        { status: 201 }
      );
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'P2002')) throw error;
    }
  }
  return Response.json({ error: 'Could not reserve a code. Try again.' }, { status: 503 });
};
