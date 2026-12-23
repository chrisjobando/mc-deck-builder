import { requireAuth } from '@/lib/auth';
import { rpc } from '@/lib/db';
import { isRecord } from '@/lib/deckInput';
import { getMaxAspects, isAspect } from '@/lib/deckRules';
import { EVENTS } from '@/lib/realtime';
import { inviteCode } from '@/lib/sessionConstants';
import { sessionProgress, sessionWrite, staleSession, withSession } from '@/lib/sessions';

import type { RequestHandler } from '@sveltejs/kit';

import type { SessionStatus } from '@/lib/db';

export const PATCH: RequestHandler = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id) return new Response(null, { status: 401 });
  const code = inviteCode(context.params.code ?? '');
  if (!code) return Response.json({ error: 'Invalid invite code.' }, { status: 400 });
  let body: unknown;
  try {
    body = await context.request.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return Response.json({ error: 'Invalid JSON.' }, { status: 400 });
  }
  const target = isRecord(body) ? body.status : null;
  return withSession(code, EVENTS.STATUS_CHANGED, async (session) => {
    if (session.hostId !== user.id)
      return Response.json({ error: 'Only the host can change phases.' }, { status: 403 });
    const status = VALID_TRANSITIONS[session.status].find((next) => next === target);
    if (!status)
      return Response.json(
        { error: 'Invalid session transition. Refresh and try again.' },
        { status: 400 }
      );
    if (status === 'building') {
      const players = session.participants;
      if (
        !players.length ||
        players.some(
          (p) =>
            !p.isLocked ||
            !p.heroCard ||
            p.aspects.length !== getMaxAspects(p.heroCard) ||
            !p.aspects.every(isAspect) ||
            new Set(p.aspects).size !== p.aspects.length
        ) ||
        new Set(players.map((p) => p.heroCardId)).size !== players.length
      )
        return Response.json(
          { error: 'All players must lock in different heroes before building.' },
          { status: 400 }
        );
    }
    if (status === 'completed') {
      const progress = await sessionProgress(session);
      if (
        !progress.length ||
        progress.length !== session.participants.length ||
        !progress.every((p) => p.legal)
      )
        return Response.json(
          { error: 'Everyone needs a legal saved deck before finishing.' },
          { status: 409 }
        );
    }
    const updated = await rpc<boolean>('mc_session_host', {
      ...sessionWrite(session, session.hostId),
      p_action: 'status',
      p_data: { status },
    });
    if (!updated) return staleSession();
    return Response.json({ ok: true });
  });
};

const VALID_TRANSITIONS: Record<SessionStatus, SessionStatus[]> = {
  draft: ['drafting'],
  drafting: ['draft', 'building'],
  building: ['drafting', 'completed'],
  completed: ['building'],
};
