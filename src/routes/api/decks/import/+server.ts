import { requireAuth } from '@/lib/auth';
import { loadDeckCatalog } from '@/lib/builder-data';
import { previewPickChange } from '@/lib/changePick';
import { rpc } from '@/lib/db';
import {
  importPreview,
  parseImportSource,
  parseMarvelDeck,
  resolveBuilderImport,
  resolveImport,
} from '@/lib/deckImport';
import { DeckInputError, isRecord, prepareDeck } from '@/lib/deckInput';
import { handleDeckRequest } from '@/lib/deckRequest';

import type { RequestHandler } from '@sveltejs/kit';

import type { Deck } from '@/lib/db';
import type { SavedDeck } from '@/lib/deckRequest';

export const POST: RequestHandler = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  const userId = user.id;
  if (!userId) return new Response(null, { status: 401 });

  return handleDeckRequest(context.request, async (body) => {
    if ('preview' in body && body.preview !== true)
      throw new DeckInputError('Invalid preview request.');
    if ('change' in body) {
      if (
        !body.preview ||
        !isRecord(body.change) ||
        typeof body.change.heroCardId !== 'string' ||
        !body.change.heroCardId
      )
        throw new DeckInputError('Choose a hero to preview.');
      return Response.json(
        previewPickChange(body.change, await loadDeckCatalog(body.change.heroCardId))
      );
    }
    if ('sourceDeckId' in body) {
      if (!body.preview || typeof body.sourceDeckId !== 'string' || !body.sourceDeckId)
        throw new DeckInputError('Choose a saved deck.');
      const saved = await rpc<Deck | null>('mc_owned_deck', {
        p_id: body.sourceDeckId,
        p_owner: userId,
      });
      if (!saved) throw new DeckInputError('Saved deck not found.', {}, 404);
      const { name, heroCardId, aspects, cards, sideboard } = saved;
      return Response.json(
        importPreview(
          prepareDeck(
            { name, heroCardId, aspects, cards, sideboard },
            await loadDeckCatalog(heroCardId)
          )
        )
      );
    }
    const source = parseImportSource(body.input);
    if (import.meta.env.DEV && source.kind === 'remote' && context.locals.preview)
      throw new DeckInputError(
        'MarvelCDB imports are disabled in the local demo. Paste a text list instead.'
      );
    const list = source.kind === 'remote' ? await fetchDeck(source.url, source.id) : source;
    const catalog = await loadDeckCatalog();
    if (body.preview)
      return Response.json(importPreview(resolveBuilderImport(list, body, catalog)));
    const { data } = resolveImport(list, body, catalog);
    const deck = await rpc<SavedDeck>('mc_save_deck', { p_owner: userId, p_data: data });
    return Response.json({ deckId: deck.id }, { status: 201 });
  });
};

async function fetchDeck(url: string, id: number) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000), redirect: 'error' });
    if (!response.ok) {
      throw new DeckInputError(
        `MarvelCDB returned HTTP ${response.status}. Check that the deck is shared.`,
        {},
        response.status === 404 ? 404 : 502
      );
    }
    return parseMarvelDeck(await response.json(), id);
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new DeckInputError('MarvelCDB timed out. Try again later.', {}, 504);
    }
    if (error instanceof TypeError || error instanceof SyntaxError) {
      throw new DeckInputError('Could not load deck data from MarvelCDB.', {}, 502);
    }
    throw error;
  }
}
