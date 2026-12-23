import { requireAuth } from '@/lib/auth';
import { EVENTS, notifySession } from '@/lib/realtime';
import { inviteCode } from '@/lib/sessionConstants';
import { formatSessionForClient, getSessionByCode, joinSession } from '@/lib/sessions';

import type { RequestHandler } from '@sveltejs/kit';

export const POST: RequestHandler = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id) return new Response(null, { status: 401 });
  const code = inviteCode(context.params.code ?? '');
  if (!code) return Response.json({ error: 'Enter a six-character invite code.' }, { status: 400 });
  const result = await joinSession(code, user.id);
  if (result === 'missing')
    return Response.json({ error: 'Session not found. Check your invite code.' }, { status: 404 });
  if (result === 'closed') {
    const session = await getSessionByCode(code);
    if (session?.status !== 'building')
      return Response.json(
        { error: 'This session is no longer accepting players.' },
        { status: 409 }
      );
    if (session.participants.some((p) => p.managedName)) {
      const seats = session.participants.flatMap((p) =>
        p.managedName &&
        p.isLocked &&
        p.heroCard &&
        p.deck &&
        p.userId === session.hostId &&
        (!p.requestedById || p.requestedById === user.id)
          ? [
              {
                id: p.id,
                name: p.managedName,
                hero: p.heroCard.name,
                heroId: p.heroCard.id,
                pending: p.requestedById === user.id,
              },
            ]
          : []
      );
      if (seats.length)
        return Response.json({ seats }, { headers: { 'Cache-Control': 'private, no-store' } });
    }
    return Response.json(
      { error: 'No prepared seats are available. Ask the host to save a deck for you.' },
      { status: 409 }
    );
  }
  if (result === 'full')
    return Response.json({ error: 'This session already has four players.' }, { status: 409 });
  const session = await getSessionByCode(code);
  if (!session || !session.participants.some((player) => player.userId === user.id))
    return Response.json({ error: 'This session is no longer available.' }, { status: 404 });
  if (result === 'joined') await notifySession(session.id, EVENTS.PARTICIPANT_JOINED);
  return Response.json(formatSessionForClient(session));
};
