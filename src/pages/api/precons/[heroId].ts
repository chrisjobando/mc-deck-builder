import { prisma } from '@/lib/db';

import type { APIRoute } from 'astro';

export const GET: APIRoute = async ({ params }) => {
  const { heroId } = params;
  if (!heroId) return new Response(null, { status: 400 });
  const precon = await prisma.precon.findUnique({ where: { heroId } });
  return precon
    ? Response.json(precon)
    : Response.json({ error: 'No starter deck available.' }, { status: 404 });
};
