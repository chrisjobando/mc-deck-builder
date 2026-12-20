import { requireAuth } from '@/lib/auth';
import { isRecord } from '@/lib/deckInput';
import { getMaxAspects, isAspect } from '@/lib/deckRules';
import { EVENTS, notifySession } from '@/lib/pusher';
import { inviteCode } from '@/lib/sessionConstants';
import { sessionProgress, withLockedRoster } from '@/lib/sessions';

import type { APIRoute } from 'astro';

import type { SessionStatus } from '@/lib/db';

export const PATCH: APIRoute = async (context) => {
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
  const response = await withLockedRoster(code, async (session, tx) => {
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
      const progress = await sessionProgress(session, tx);
      if (
        !progress.length ||
        progress.length !== session.participants.length ||
        !progress.every((p) => p.legal)
      )
        return Response.json(
          { error: 'Everyone needs a legal saved deck before finishing.' },
          { status: 409 }
        );
      // My Decks writes don't take the session lock. Hold the validated revisions through commit.
      const revisions = await tx.$queryRaw<{ id: string; updatedAt: Date }[]>`
        SELECT d.id, d.updated_at AS "updatedAt"
        FROM decks d JOIN session_participants p ON p.deck_id = d.id
        WHERE p.session_id = ${session.id}
        ORDER BY d.id FOR SHARE OF d`;
      if (
        session.participants.some(
          ({ deck }) =>
            !deck ||
            !revisions.some(
              (r) => r.id === deck.id && r.updatedAt.getTime() === deck.updatedAt.getTime()
            )
        )
      )
        return Response.json({ error: 'A deck changed. Refresh and try again.' }, { status: 409 });
    }
    await tx.session.update({ where: { id: session.id }, data: { status } });
    return Response.json({ ok: true });
  });
  if (response.ok) await notifySession(code, EVENTS.STATUS_CHANGED);
  return response;
};

const VALID_TRANSITIONS: Record<SessionStatus, SessionStatus[]> = {
  draft: ['drafting'],
  drafting: ['draft', 'building'],
  building: ['drafting', 'completed'],
  completed: ['building'],
};
