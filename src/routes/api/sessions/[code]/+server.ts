import { requireAuth } from '@/lib/auth';
import { loadEncounterSets } from '@/lib/builder-data';
import { rpc } from '@/lib/db';
import { lobbySettings } from '@/lib/lobby';
import { EVENTS, notifySession } from '@/lib/realtime';
import { kitHeroes } from '@/lib/sessionBuild';
import { inviteCode } from '@/lib/sessionConstants';
import { getSessionByCode, lobbySnapshot, sessionWrite, staleSession } from '@/lib/sessions';

import type { RequestEvent, RequestHandler } from '@sveltejs/kit';

export const DELETE: RequestHandler = async (context) => {
  const session = await authorizedSession(context, true);
  if (session instanceof Response) return session;
  const deleted = await rpc<boolean>('mc_session_host', {
    ...sessionWrite(session, session.viewerId),
    p_action: 'delete',
  });
  if (!deleted) return staleSession();
  await notifySession(session.id, EVENTS.LOBBY_UPDATED);
  return Response.json({ success: true });
};

export const GET: RequestHandler = async (context) => {
  const session = await authorizedSession(context, false);
  if (session instanceof Response) return session;
  const params = context.url.searchParams;
  const view = params.get('view');
  const { hasResult, kitVersion, ...full } = await lobbySnapshot(
    session,
    session.viewerId,
    view === 'lobby' || view === 'builder' ? view : 'full'
  );
  const headers = { 'Cache-Control': 'private, no-store' };
  if (view === 'lobby') {
    const progress = full.progress.map(({ userId, totalCards, legal }) => ({
      userId,
      totalCards,
      legal,
    }));
    return Response.json({ ...full, hasResult, signatures: undefined, progress }, { headers });
  }
  if (view === 'builder') {
    const reuse =
      kitVersion &&
      params.get('kitVersion') === kitVersion &&
      params.get('heroes') === kitHeroes(full.participants);
    return Response.json(
      { ...full, hasResult, kitVersion, signatures: reuse ? undefined : full.signatures },
      { headers }
    );
  }
  return Response.json(full, { headers });
};

export const PATCH: RequestHandler = async (context) => {
  const session = await authorizedSession(context, true);
  if (session instanceof Response) return session;
  let body: unknown;
  try {
    body = await context.request.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return Response.json({ error: 'Invalid JSON.' }, { status: 400 });
  }
  const settings = lobbySettings(
    body,
    await loadEncounterSets(),
    session.hostId,
    session.participants.map((p) => p.userId)
  );
  if (typeof settings === 'string') return Response.json({ error: settings }, { status: 400 });
  if (session.campaignId && settings.villainSetCode !== session.villainSetCode)
    return Response.json(
      { error: 'The campaign sets the villain for this session.' },
      { status: 409 }
    );
  if (session.status !== 'draft')
    return Response.json({ error: 'Settings can only be changed in the lobby.' }, { status: 409 });
  const updated = await rpc<boolean>('mc_session_host', {
    ...sessionWrite(session, session.viewerId),
    p_action: 'settings',
    p_data: settings,
  });
  if (!updated) return staleSession();
  await notifySession(session.id, EVENTS.LOBBY_UPDATED);
  return Response.json({ inviteCode: session.inviteCode });
};

async function authorizedSession(context: RequestEvent, hostOnly: boolean) {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  if (!user.id) return new Response(null, { status: 401 });
  const code = inviteCode(context.params.code ?? '');
  const session = code && (await getSessionByCode(code));
  if (!session) return Response.json({ error: 'Session not found.' }, { status: 404 });
  if (
    session.hostId !== user.id &&
    (hostOnly || !session.participants.some((p) => p.userId === user.id))
  )
    return Response.json({ error: 'You do not have access to this session.' }, { status: 403 });
  return { ...session, viewerId: user.id };
}
