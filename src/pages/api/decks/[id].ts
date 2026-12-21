import { requireAuth } from '@/lib/auth';
import { loadDeckCatalog } from '@/lib/builder-data';
import { prisma } from '@/lib/db';
import { prepareDeckUpdate } from '@/lib/deckInput';
import { compatibleSeats, handleDeckRequest } from '@/lib/deckRequest';

import type { APIRoute } from 'astro';

export const DELETE: APIRoute = async (context) => {
  const authResult = await requireAuth(context);
  if (authResult instanceof Response) return authResult;
  const user = authResult;

  const { id } = context.params;
  if (!id) return new Response(null, { status: 400 });

  const deck = await prisma.deck.findUnique({ where: { id }, select: { userId: true } });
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
    if (body.version !== undefined && body.version !== deck.updatedAt.toISOString())
      return Response.json(
        { error: 'This deck changed elsewhere. Reload before saving.' },
        { status: 409 }
      );
    const data = await prepareDeckUpdate(deck, body, (heroId) =>
      loadDeckCatalog(heroId, { ...deck, ...body })
    );
    const [saved] = await prisma.deck.updateManyAndReturn({
      where: {
        id,
        userId: deck.userId,
        updatedAt: deck.updatedAt,
        ...(data.aspects && compatibleSeats(deck.heroCardId, data.aspects)),
      },
      data,
      select: { updatedAt: true },
    });
    if (!saved)
      return Response.json(
        {
          error:
            'This deck changed or conflicts with a locked session pick. Reload or edit it in the session.',
        },
        { status: 409 }
      );
    return new Response(null, {
      status: 204,
      headers: { 'X-Deck-Version': saved.updatedAt.toISOString() },
    });
  });
};
