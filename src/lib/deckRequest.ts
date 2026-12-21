import { DeckInputError, isRecord } from '@/lib/deckInput';

import type { Prisma } from '@prisma/client';

import type { Aspect } from '@/lib/db';

// A linked deck must still match every locked seat except the one this transaction updates.
export function compatibleSeats(
  heroCardId: string,
  aspects: Aspect[],
  code?: string
): Prisma.DeckWhereInput {
  return {
    sessionParticipants: {
      none: {
        isLocked: true,
        ...(code && { session: { inviteCode: { not: code } } }),
        OR: [{ heroCardId: { not: heroCardId } }, { NOT: { aspects: { hasEvery: aspects } } }],
      },
    },
  };
}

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
