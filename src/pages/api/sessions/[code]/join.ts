import { requireAuth } from '@/lib/auth';
import { EVENTS, notifySession } from '@/lib/pusher';
import { inviteCode } from '@/lib/sessionConstants';
import { formatSessionForClient, getSessionByCode, joinSession } from '@/lib/sessions';

import type { APIRoute } from 'astro';

export const POST: APIRoute = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id) return new Response(null, { status: 401 });
  const code = inviteCode(context.params.code ?? '');
  if (!code) return Response.json({ error: 'Enter a six-character invite code.' }, { status: 400 });
  const result = await joinSession(code, user.id);
  if (result === 'missing')
    return Response.json({ error: 'Session not found. Check your invite code.' }, { status: 404 });
  if (result === 'closed')
    return Response.json(
      { error: 'This session is no longer accepting players.' },
      { status: 409 }
    );
  if (result === 'full')
    return Response.json({ error: 'This session already has four players.' }, { status: 409 });
  const session = await getSessionByCode(code);
  if (!session || !session.participants.some((player) => player.userId === user.id))
    return Response.json({ error: 'This session is no longer available.' }, { status: 404 });
  if (result === 'joined') await notifySession(code, EVENTS.PARTICIPANT_JOINED);
  return Response.json(formatSessionForClient(session));
};
