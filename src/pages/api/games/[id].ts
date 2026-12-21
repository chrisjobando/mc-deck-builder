import { requireAuth } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { isGameCards } from '@/lib/games';

import type { APIRoute } from 'astro';

export const DELETE: APIRoute = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id || !context.params.id) return new Response(null, { status: 404 });
  const result = await prisma.game.deleteMany({
    where: { id: context.params.id, recorderId: user.id },
  });
  return new Response(null, { status: result.count ? 204 : 404 });
};

export const GET: APIRoute = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id || !context.params.id) return new Response(null, { status: 404 });
  const player = await prisma.gamePlayer.findFirst({
    where: { gameId: context.params.id, userId: user.id },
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
