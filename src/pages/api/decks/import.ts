import { requireAuth } from '@/lib/auth';
import { loadDeckCatalog } from '@/lib/builder-data';
import { previewPickChange } from '@/lib/changePick';
import { prisma } from '@/lib/db';
import {
  importPreview,
  parseImportSource,
  parseMarvelDeck,
  resolveBuilderImport,
  resolveImport,
} from '@/lib/deckImport';
import { DeckInputError, isRecord, prepareDeck } from '@/lib/deckInput';
import { handleDeckRequest } from '@/lib/deckRequest';

import type { APIRoute } from 'astro';

export const POST: APIRoute = async (context) => {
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
      const saved = await prisma.deck.findFirst({
        where: { id: body.sourceDeckId, userId },
        select: { name: true, heroCardId: true, aspects: true, cards: true, sideboard: true },
      });
      if (!saved) throw new DeckInputError('Saved deck not found.', {}, 404);
      return Response.json(
        importPreview(prepareDeck(saved, await loadDeckCatalog(saved.heroCardId)))
      );
    }
    const source = parseImportSource(body.input);
    const list = source.kind === 'remote' ? await fetchDeck(source.url, source.id) : source;
    const catalog = await loadDeckCatalog();
    if (body.preview)
      return Response.json(importPreview(resolveBuilderImport(list, body, catalog)));
    const { data } = resolveImport(list, body, catalog);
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
