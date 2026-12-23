import { requireAuth } from '@/lib/auth';
import { rpc } from '@/lib/db';
import { isGameCards } from '@/lib/games';

import type { RequestHandler } from '@sveltejs/kit';

export const DELETE: RequestHandler = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id || !context.params.id) return new Response(null, { status: 404 });
  const { status } = await rpc<{ status: 204 | 404 | 409 }>('mc_game_delete', {
    p_id: context.params.id,
    p_owner: user.id,
  });
  if (status === 409)
    return Response.json(
      { error: 'Remove later scenario results before deleting this win.' },
      { status }
    );
  return new Response(null, { status });
};

export const GET: RequestHandler = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id || !context.params.id) return new Response(null, { status: 404 });
  const player = await rpc<{ cards: unknown } | null>('mc_game_snapshot', {
    p_id: context.params.id,
    p_owner: user.id,
    p_hero: context.url.searchParams.get('hero') || null,
  });
  if (!player) return Response.json({ error: 'Game not found.' }, { status: 404 });
  if (!isGameCards(player.cards))
    return Response.json({ error: 'This deck snapshot cannot be read.' }, { status: 422 });
  return Response.json(
    { cards: player.cards },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
};
