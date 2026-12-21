import { requireAuth } from '@/lib/auth';
import { loadDeckCards } from '@/lib/builder-data';
import { prisma } from '@/lib/db';
import { createDeckCatalog } from '@/lib/deckInput';
import { consolidateCards, isDeckJson } from '@/lib/deckRules';

import type { APIRoute } from 'astro';

export const GET: APIRoute = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id) return new Response(null, { status: 401 });
  const headers = { 'Cache-Control': 'private, no-store' };
  const id = context.url.searchParams.get('deck');
  if (id === null) {
    const decks = await prisma.deck.findMany({
      where: { userId: user.id },
      select: { id: true, name: true },
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
    });
    return Response.json({ decks }, { headers });
  }
  const deck = await prisma.deck.findFirst({
    where: { id, userId: user.id },
    select: { cards: true },
  });
  if (!deck) return Response.json({ error: 'Deck not found.' }, { headers, status: 404 });
  if (!isDeckJson(deck.cards))
    return Response.json({ error: 'This card list cannot be read.' }, { headers, status: 422 });
  const pool = await loadDeckCards(
    [],
    deck.cards.map((c) => c.cardId)
  );
  const { cardLookup } = createDeckCatalog(pool, []);
  const cards = [];
  for (const { cardId, quantity } of consolidateCards(deck.cards, cardLookup)) {
    const card = cardLookup.get(cardId);
    if (!card || card.heroId || card.setType)
      return Response.json({ error: 'A deck card is unavailable.' }, { headers, status: 422 });
    cards.push({ id: cardId, name: card.name, quantity, packQuantities: card.packQuantities });
  }
  return Response.json({ cards }, { headers });
};
