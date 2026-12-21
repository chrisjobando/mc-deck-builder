import { requireAuth } from '@/lib/auth';
import { loadDeckCatalog } from '@/lib/builder-data';
import { prisma } from '@/lib/db';
import { DeckInputError, prepareDeck } from '@/lib/deckInput';
import { handleDeckRequest } from '@/lib/deckRequest';

import type { APIRoute } from 'astro';

export const POST: APIRoute = async (context) => {
  const authResult = await requireAuth(context);
  if (authResult instanceof Response) return authResult;
  const userId = authResult.id;
  if (!userId) return new Response(null, { status: 401 });

  return handleDeckRequest(context.request, async (body) => {
    if (typeof body.heroCardId !== 'string' || !body.heroCardId)
      throw new DeckInputError('Choose a hero.');
    const { data } = prepareDeck(body, await loadDeckCatalog(body.heroCardId, body));
    const deck = await prisma.deck.create({
      data: { ...data, userId },
      select: { id: true, updatedAt: true },
    });
    return Response.json(
      { deckId: deck.id, version: deck.updatedAt.toISOString() },
      { status: 201 }
    );
  });
};
