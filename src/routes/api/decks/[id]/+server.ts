import { requireAuth } from '@/lib/auth';
import { loadDeckCatalog } from '@/lib/builder-data';
import { rpc } from '@/lib/db';
import { prepareDeckUpdate } from '@/lib/deckInput';
import { handleDeckRequest } from '@/lib/deckRequest';

import type { RequestHandler } from '@sveltejs/kit';

import type { Deck } from '@/lib/db';
import type { SavedDeck } from '@/lib/deckRequest';

export const DELETE: RequestHandler = async (context) => {
  const authResult = await requireAuth(context);
  if (authResult instanceof Response) return authResult;
  const user = authResult;

  const { id } = context.params;
  if (!id) return new Response(null, { status: 400 });

  if (!user.id) return new Response(null, { status: 401 });
  const deleted = await rpc<boolean>('mc_delete_deck', { p_id: id, p_owner: user.id });
  return deleted ? new Response(null, { status: 204 }) : unavailable(id);
};

// Lets the editor learn whether a save with a lost response committed. The version is
// the same string PUT compares against, and only editable fields are returned.
export const GET: RequestHandler = async (context) => {
  const authResult = await requireAuth(context);
  if (authResult instanceof Response) return authResult;
  const user = authResult;

  const { id } = context.params;
  if (!id) return new Response(null, { status: 400 });

  if (!user.id) return new Response(null, { status: 401 });
  const deck = await rpc<Deck | null>('mc_owned_deck', { p_id: id, p_owner: user.id });
  if (!deck) return unavailable(id);

  const { aspects, cards, description, heroCardId, name, sideboard, strategy } = deck;
  return Response.json(
    {
      deckId: deck.id,
      draft: { aspects, cards, description, heroCardId, name, sideboard, strategy },
      version: deck.updatedAt,
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
};

export const PUT: RequestHandler = async (context) => {
  const authResult = await requireAuth(context);
  if (authResult instanceof Response) return authResult;
  const user = authResult;

  const { id } = context.params;
  if (!id) return new Response(null, { status: 400 });

  if (!user.id) return new Response(null, { status: 401 });
  const deck = await rpc<Deck | null>('mc_owned_deck', { p_id: id, p_owner: user.id });
  if (!deck) return unavailable(id);

  return handleDeckRequest(context.request, async (body) => {
    if (body.version !== undefined && body.version !== deck.updatedAt)
      return Response.json(
        { error: 'This deck changed elsewhere. Reload before saving.' },
        { status: 409 }
      );
    const data = await prepareDeckUpdate(deck, body, (heroId) =>
      loadDeckCatalog(heroId, { ...deck, ...body })
    );
    const saved = await rpc<SavedDeck | null>('mc_save_deck', {
      p_id: id,
      p_owner: deck.userId,
      p_version: deck.updatedAt,
      p_data: data,
    });
    if (!saved)
      return Response.json(
        {
          error:
            'This deck changed or conflicts with a session pick. Reload or edit it in the session.',
        },
        { status: 409 }
      );
    return new Response(null, {
      status: 204,
      headers: { 'X-Deck-Version': saved.updatedAt },
    });
  });
};

async function unavailable(id: string) {
  return new Response(null, {
    status: (await rpc<boolean>('mc_deck_exists', { p_id: id })) ? 403 : 404,
  });
}
