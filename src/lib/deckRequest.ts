import { DeckInputError, isRecord } from '@/lib/deckInput';

export type SavedDeck = { id: string; updatedAt: string };

export async function handleDeckRequest(
  request: Request,
  save: (body: Record<string, unknown>) => Promise<Response>
) {
  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  if (!isRecord(body)) return Response.json({ error: 'Expected a deck object.' }, { status: 400 });
  try {
    return await save(body);
  } catch (error) {
    if (!(error instanceof DeckInputError)) throw error;
    return Response.json({ error: error.message, ...error.details }, { status: error.status });
  }
}
