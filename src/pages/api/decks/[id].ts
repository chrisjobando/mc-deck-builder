import { requireAuth } from '@/lib/auth';
import { loadDeckCatalog } from '@/lib/builder-data';
import { prisma } from '@/lib/db';
import { prepareDeckUpdate } from '@/lib/deckInput';
import { handleDeckRequest } from '@/lib/deckRequest';

import type { APIRoute } from 'astro';

export const DELETE: APIRoute = async (context) => {
  const authResult = await requireAuth(context);
  if (authResult instanceof Response) return authResult;
  const user = authResult;

  const { id } = context.params;
  if (!id) return new Response(null, { status: 400 });

  const deck = await prisma.deck.findUnique({ where: { id } });
  if (!deck) return new Response(null, { status: 404 });
  if (deck.userId !== user.id) return new Response(null, { status: 403 });

  await prisma.deck.delete({ where: { id } });

  return new Response(null, { status: 204 });
};

export const PUT: APIRoute = async (context) => {
  const authResult = await requireAuth(context);
  if (authResult instanceof Response) return authResult;
  const user = authResult;

  const { id } = context.params;
  if (!id) return new Response(null, { status: 400 });

  const deck = await prisma.deck.findUnique({ where: { id } });
  if (!deck) return new Response(null, { status: 404 });
  if (deck.userId !== user.id) return new Response(null, { status: 403 });

  return handleDeckRequest(context.request, async (body) => {
    const data = await prepareDeckUpdate(deck, body, loadDeckCatalog);
    await prisma.deck.update({ where: { id }, data });
    return new Response(null, { status: 204 });
  });
};
