import { requireAuth } from '@/lib/auth';
import { loadDeckCatalog } from '@/lib/builder-data';
import { prisma } from '@/lib/db';
import { parseImportSource, parseMarvelDeck, resolveImport } from '@/lib/deckImport';
import { DeckInputError } from '@/lib/deckInput';
import { handleDeckRequest } from '@/lib/deckRequest';

import type { APIRoute } from 'astro';

export const POST: APIRoute = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  const userId = user.id;
  if (!userId) return new Response(null, { status: 401 });

  return handleDeckRequest(context.request, async (body) => {
    const source = parseImportSource(body.input);
    const list = source.kind === 'remote' ? await fetchDeck(source.url, source.id) : source;
    const { data } = resolveImport(list, body, await loadDeckCatalog());
    const deck = await prisma.deck.create({ data: { ...data, userId } });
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
