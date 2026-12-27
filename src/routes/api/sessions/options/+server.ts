import { getUserOwnedPacks, requireAuth } from '@/lib/auth';
import { loadSessionOptions } from '@/lib/gameData';

import type { RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async (event) => {
  const user = await requireAuth(event);
  if (user instanceof Response) return user;
  if (!user.id) return new Response(null, { status: 401 });
  const options = await loadSessionOptions(
    user.id,
    await getUserOwnedPacks(event),
    event.url.searchParams.get('campaign')
  );
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!options)
    return Response.json(
      { error: 'This campaign is complete or unavailable.' },
      { headers, status: 404 }
    );
  return Response.json(options, { headers });
};
