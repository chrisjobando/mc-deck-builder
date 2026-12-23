import { requireAuth } from '@/lib/auth';
import { loadRecommendationData } from '@/lib/recommendationData';

import type { RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!user.id) return new Response(null, { headers, status: 401 });

  // An editor left open across an account switch must not learn the new viewer's picks.
  const expected = context.request.headers.get('X-Builder-Viewer');
  if (expected !== null && expected !== user.id)
    return new Response(null, { headers, status: 409 });
  const view = context.url.searchParams.get('view') ?? 'all';
  if (view !== 'all' && view !== 'team' && view !== 'preferences')
    return new Response(null, { headers, status: 400 });
  try {
    return Response.json(await loadRecommendationData(user.id, view), { headers });
  } catch (error) {
    console.error(
      'Recommendation read failed:',
      error instanceof Error ? error.constructor.name : 'UnknownError'
    );
    return new Response(null, { headers, status: 503 });
  }
};
