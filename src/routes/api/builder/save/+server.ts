import { requireAuth } from '@/lib/auth';
import { loadDeckCatalog } from '@/lib/builder-data';
import { rpc } from '@/lib/db';
import { DeckInputError, prepareDeck } from '@/lib/deckInput';
import { handleDeckRequest } from '@/lib/deckRequest';

import type { RequestHandler } from '@sveltejs/kit';

import type { SavedDeck } from '@/lib/deckRequest';

export const POST: RequestHandler = async (context) => {
  const authResult = await requireAuth(context);
  if (authResult instanceof Response) return authResult;
  const userId = authResult.id;
  if (!userId) return new Response(null, { status: 401 });

  return handleDeckRequest(context.request, async (body) => {
    if (typeof body.heroCardId !== 'string' || !body.heroCardId)
      throw new DeckInputError('Choose a hero.');
    const { data } = prepareDeck(body, await loadDeckCatalog(body.heroCardId, body));
    const deck = await rpc<SavedDeck>('mc_save_deck', { p_owner: userId, p_data: data });
    return Response.json({ deckId: deck.id, version: deck.updatedAt }, { status: 201 });
  });
};
