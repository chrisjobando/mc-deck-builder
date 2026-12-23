import { loadBrowseCards } from '@/lib/builder-data';

import type { RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async () => {
  const { cards } = await loadBrowseCards(true);
  return Response.json(cards, { headers: { 'Cache-Control': 'no-store' } });
};
