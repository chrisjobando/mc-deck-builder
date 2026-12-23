import { requireAuth } from '@/lib/auth';
import { rpc } from '@/lib/db';
import { isRecord } from '@/lib/deckInput';
import { collectionCodes } from '@/lib/packs';

import type { RequestHandler } from '@sveltejs/kit';

import type { CollectionSettings } from '@/lib/packs';

export const PUT: RequestHandler = async (context) => {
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

  const result = await rpc<CollectionSettings | null>('mc_update_collection', {
    p_user_id: user.id,
    p_collection: {
      ownedPacks: codes,
      ...(settings && { collectionTracking: settings.collectionTracking === true }),
    },
  });
  if (!result) return new Response(null, { status: 401 });
  return Response.json(result);
};
