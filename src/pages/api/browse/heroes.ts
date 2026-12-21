import { loadBrowseCards } from '@/lib/builder-data';

import type { APIRoute } from 'astro';

export const GET: APIRoute = async () => {
  const { cards } = await loadBrowseCards(true);
  return Response.json(cards, { headers: { 'Cache-Control': 'no-store' } });
};
