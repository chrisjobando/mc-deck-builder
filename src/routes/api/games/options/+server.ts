import { requireAuth } from '@/lib/auth';
import { loadGameOptions } from '@/lib/gameData';

import type { RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id) return new Response(null, { status: 401 });
  return Response.json(await loadGameOptions(user.id), {
    headers: { 'Cache-Control': 'private, no-store' },
  });
};
