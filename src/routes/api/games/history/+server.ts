import { requireAuth } from '@/lib/auth';
import { loadGameHistory } from '@/lib/gameData';

import type { RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id) return new Response(null, { status: 401 });
  const history = await loadGameHistory(user.id, context.url.searchParams);
  return Response.json(history ?? { error: 'Campaign not found.' }, {
    status: history ? 200 : 404,
    headers: { 'Cache-Control': 'private, no-store' },
  });
};
