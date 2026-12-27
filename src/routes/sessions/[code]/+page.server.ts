import { error, redirect } from '@sveltejs/kit';

import { getUser } from '@/lib/auth';
import { loadEncounterSets, loadHeroList } from '@/lib/builder-data';
import { signInWithReturn } from '@/lib/clientFetch';
import { inviteCode } from '@/lib/sessionConstants';
import { getSessionByCode, lobbySnapshot } from '@/lib/sessions';

import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
  event.setHeaders({ 'Cache-Control': 'private, no-store' });
  const user = await getUser(event);
  if (!user?.id) redirect(302, signInWithReturn(event.url.pathname));
  const code = inviteCode(event.params.code);
  if (!code) error(404, 'Page not found');
  const session = await getSessionByCode(code);
  if (!session) error(404, 'Page not found');
  if (
    session.hostId !== user.id &&
    !session.participants.some((player) => player.userId === user.id)
  )
    redirect(302, `/games?join=${code}`);
  const [initial, sets, heroes] = await Promise.all([
    lobbySnapshot(session, user.id, 'lobby'),
    loadEncounterSets(),
    loadHeroList(),
  ]);
  return {
    initial,
    sets,
    heroes,
    campaignId: session.hostId === user.id ? session.campaignId : null,
    userId: user.id,
    sessionName: session.name,
  };
};
