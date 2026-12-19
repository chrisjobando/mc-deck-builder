import { requireAuth } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { isRecord } from '@/lib/deckInput';
import { collectionCodes } from '@/lib/packs';

import type { APIRoute } from 'astro';

export const PUT: APIRoute = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id) return new Response(null, { status: 401 });

  let body: unknown;
  try {
    body = await context.request.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return Response.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const settings = isRecord(body) ? body : null;
  if (settings && typeof settings.collectionTracking !== 'boolean') {
    return Response.json({ error: 'Choose whether to track your collection.' }, { status: 400 });
  }
  const codes = collectionCodes(settings ? settings.ownedPacks : body);
  if (!codes) {
    return Response.json({ error: 'Choose products from the current catalog.' }, { status: 400 });
  }

  const result = await prisma.user.update({
    where: { id: user.id },
    data: {
      ownedPacks: codes,
      ...(settings && { collectionTracking: settings.collectionTracking === true }),
    },
    select: { ownedPacks: true, collectionTracking: true },
  });
  return Response.json(result);
};
