import { requireAuth } from '@/lib/auth';
import { lockCampaign } from '@/lib/campaignData';
import { prisma } from '@/lib/db';
import { isGameCards } from '@/lib/games';

import type { APIRoute } from 'astro';

export const DELETE: APIRoute = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id || !context.params.id) return new Response(null, { status: 404 });
  const where = { id: context.params.id, recorderId: user.id };
  return prisma.$transaction(async (tx) => {
    const game = await tx.game.findFirst({
      where,
      select: { campaignId: true, won: true, villainSetCode: true },
    });
    if (!game) return new Response(null, { status: 404 });
    if (game.campaignId && game.won) {
      const campaign = await lockCampaign(tx, game.campaignId, where.recorderId);
      if (!campaign) return new Response(null, { status: 404 });
      const later = campaign.scenarios.slice(campaign.scenarios.indexOf(game.villainSetCode) + 1);
      if (campaign.games.some((g) => later.includes(g.villainSetCode)))
        return Response.json(
          { error: 'Remove later scenario results before deleting this win.' },
          { status: 409 }
        );
    }
    const result = await tx.game.deleteMany({ where });
    return new Response(null, { status: result.count ? 204 : 404 });
  });
};

export const GET: APIRoute = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id || !context.params.id) return new Response(null, { status: 404 });
  const heroCardId = context.url.searchParams.get('hero');
  const player = await prisma.gamePlayer.findFirst({
    where: { gameId: context.params.id, userId: user.id, ...(heroCardId && { heroCardId }) },
    orderBy: { seat: 'asc' },
    select: { cards: true },
  });
  if (!player) return Response.json({ error: 'Game not found.' }, { status: 404 });
  if (!isGameCards(player.cards))
    return Response.json({ error: 'This deck snapshot cannot be read.' }, { status: 422 });
  return Response.json(
    { cards: player.cards },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
};
