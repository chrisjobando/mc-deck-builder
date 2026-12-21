import { nextScenario } from '@/lib/campaigns';
import { prisma } from '@/lib/db';

import type { Prisma } from '@prisma/client';

import type { CampaignSummary } from '@/lib/games';

const campaignSelect = {
  id: true,
  name: true,
  packCode: true,
  scenarios: true,
  games: { select: { villainSetCode: true, won: true } },
} satisfies Prisma.CampaignSelect;

export async function loadCampaigns(ownerId: string): Promise<CampaignSummary[]> {
  const rows = await prisma.campaign.findMany({
    where: { ownerId },
    orderBy: { createdAt: 'desc' },
    select: {
      ...campaignSelect,
      games: { ...campaignSelect.games, where: { won: true } },
      _count: { select: { games: true } },
    },
  });
  return rows.map(({ games, _count, ...row }) => ({
    ...row,
    next: nextScenario(row.scenarios, games),
    wins: games.length,
    losses: _count.games - games.length,
  }));
}

// Serialize result changes before reading progress, including submissions from other tabs.
export async function lockCampaign(tx: Prisma.TransactionClient, id: string, ownerId: string) {
  const [row] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM campaigns WHERE id = ${id} AND owner_id = ${ownerId} FOR UPDATE`;
  if (!row) return null;
  return tx.campaign.findUniqueOrThrow({ where: { id }, select: campaignSelect });
}

export async function validateScenario(
  tx: Prisma.TransactionClient,
  ownerId: string,
  id: string,
  villain: string | null
) {
  const campaign = await lockCampaign(tx, id, ownerId);
  if (!campaign) return Response.json({ error: 'Campaign not found.' }, { status: 404 });
  if (!villain || nextScenario(campaign.scenarios, campaign.games) !== villain)
    return Response.json(
      { error: 'Campaign progress changed. Reload to see the next scenario.' },
      { status: 409 }
    );
}
