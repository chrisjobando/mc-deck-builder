import { rpc } from '@/lib/db';

import type { RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async ({ params }) => {
  const { heroId } = params;
  if (!heroId) return new Response(null, { status: 400 });
  const precon = await rpc<unknown>('mc_precon', { p_id: heroId });
  return precon
    ? Response.json(precon)
    : Response.json({ error: 'No starter deck available.' }, { status: 404 });
};
