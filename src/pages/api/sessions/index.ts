import { requireAuth } from '@/lib/auth';
import { loadEncounterSets } from '@/lib/builder-data';
import { prisma } from '@/lib/db';
import { lobbySettings } from '@/lib/lobby';

import type { APIRoute } from 'astro';

export const POST: APIRoute = async (context) => {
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
  const settings = lobbySettings(body, await loadEncounterSets(), user.id);
  if (typeof settings === 'string') return Response.json({ error: settings }, { status: 400 });
  for (let attempt = 0; attempt < 5; attempt++) {
    const inviteCode = crypto.randomUUID().slice(0, 6).toUpperCase();
    try {
      const session = await prisma.session.create({
        data: {
          ...settings,
          inviteCode,
          hostId: user.id,
          participants: { create: { userId: user.id } },
        },
        select: { id: true, inviteCode: true },
      });
      return Response.json(
        { sessionId: session.id, inviteCode: session.inviteCode },
        { status: 201 }
      );
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'P2002')) throw error;
    }
  }
  return Response.json({ error: 'Could not reserve a code. Try again.' }, { status: 503 });
};
