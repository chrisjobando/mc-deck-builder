import { requireAuth } from '@/lib/auth';
import { loadDeckCards } from '@/lib/builder-data';
import { rpc } from '@/lib/db';
import { createDeckCatalog } from '@/lib/deckInput';
import { consolidateCards, isDeckJson } from '@/lib/deckRules';

import type { RequestHandler } from '@sveltejs/kit';

import type { Deck } from '@/lib/db';

export const GET: RequestHandler = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id) return new Response(null, { status: 401 });
  const headers = { 'Cache-Control': 'private, no-store' };
  const id = context.url.searchParams.get('deck');
  if (id === null) {
    const decks = await rpc<Pick<Deck, 'id' | 'name'>[]>('mc_decks', {
      p_owner: user.id,
      p_summary: true,
    });
    return Response.json({ decks: decks.map(({ id, name }) => ({ id, name })) }, { headers });
  }
  const deck = await rpc<Deck | null>('mc_owned_deck', { p_id: id, p_owner: user.id });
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
