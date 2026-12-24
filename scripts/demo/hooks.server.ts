import { handle as app } from '@/hooks.server';
import { getUser } from '@/lib/auth';
import { callbackPath } from '@/lib/authConfig';
import { loadHeroList } from '@/lib/builder-data';
import { isRecord } from '@/lib/deckInput';
import { getAvailableAspects, getMaxAspects } from '@/lib/deckRules';
import { pickError } from '@/lib/heroDraft';
import { isLocalRequest } from '@/lib/preview';
import { inviteCode, MAX_PLAYERS } from '@/lib/sessionConstants';
import {
  computeSessionCollection,
  controlledSeat,
  getSessionByCode,
  joinSession,
  sessionWrite,
  staleSession,
} from '@/lib/sessions';

import { PLAYERS } from './fixtures';
import { rpc } from './services.server';

import type { RequestEvent } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';

const COOKIE = 'mc-demo-player';
const PROFILES = PLAYERS.map(({ id, name }) => ({ id, name }));

function destination(returnTo: FormDataEntryValue | null, url: URL) {
  let target = new URL(callbackPath(returnTo, url), url.origin);
  if (target.pathname.startsWith('/account/')) {
    target = new URL(callbackPath(target.searchParams.get('callbackUrl'), url), url.origin);
  }
  const { pathname, searchParams } = target;
  if (pathname.startsWith('/decks/') || (pathname === '/build' && searchParams.has('deck')))
    return '/decks';
  if (pathname === '/build' && searchParams.has('session')) {
    const code = inviteCode(searchParams.get('session') ?? '');
    return code ? `/sessions/${code}` : '/sessions';
  }
  if (pathname === '/games') return '/games';
  if (pathname.startsWith('/api/') || pathname.startsWith('/_preview')) return '/';
  return pathname + target.search + target.hash;
}

export const handle: Handle = async ({ event, resolve }) => {
  if (!isLocalRequest(event)) return invalid('Local preview only.', 404);
  const { cookies, request, route, url } = event;
  if (!['GET', 'HEAD'].includes(request.method) && request.headers.get('origin') !== url.origin)
    return invalid('Use the local preview controls.', 403);

  const selected = cookies.get(COOKIE) ?? PROFILES[0].id;
  const player = PROFILES.some(({ id }) => id === selected) ? selected : 'guest';
  event.locals.preview = { player, profiles: PROFILES };

  if (url.pathname === '/_preview/player' && request.method === 'POST') return switchPlayer(event);
  if (url.pathname === '/_preview/team' && request.method === 'POST') return teamAction(event);
  if (url.pathname.startsWith('/_preview')) return invalid('Unknown preview action.', 404);
  if (
    route.id === '/api/auth/[...auth]' &&
    (request.method !== 'GET' ||
      !['session', 'signin', 'signout', 'error'].includes(event.params.auth ?? ''))
  ) {
    return invalid('Real sign-in is disabled. Choose a sample player with Browse as.', 403);
  }
  const response = await app({ event, resolve });
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
};

function invalid(error: string, status = 400) {
  return Response.json({ error }, { status });
}

async function switchPlayer({ cookies, request, url }: RequestEvent) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/x-www-form-urlencoded')
    return invalid('Submit the sample player form.', 415);
  const form = await request.formData();
  const player = form.get('player');
  if (typeof player !== 'string' || (player !== 'guest' && !PROFILES.some((p) => p.id === player)))
    return invalid('Unknown sample player.');

  return new Response(null, {
    status: 303,
    headers: {
      'Cache-Control': 'no-store',
      Location: player === 'guest' ? '/' : destination(form.get('returnTo'), url),
      'Set-Cookie': cookies.serialize(COOKIE, player, {
        httpOnly: true,
        path: '/',
        sameSite: 'strict',
        secure: url.protocol === 'https:',
      }),
    },
  });
}

async function teamAction(event: RequestEvent) {
  const user = await getUser(event);
  if (!user) return invalid('Choose a sample player first.', 401);
  if (event.request.headers.get('content-type')?.split(';')[0] !== 'application/json')
    return invalid('Expected a JSON preview action.', 415);
  let body: unknown;
  try {
    body = await event.request.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return invalid('Invalid JSON.');
  }
  if (!isRecord(body) || typeof body.code !== 'string') return invalid('Choose a session.');
  if (body.player !== user.id) return invalid('The sample player changed. Reload the page.', 409);
  const code = inviteCode(body.code);
  const room = code && (await getSessionByCode(code));
  if (!room) return invalid('Session not found.', 404);
  if (room.hostId !== user.id) return invalid('Only the host can simulate teammates.', 403);

  if (body.action === 'join') {
    if (room.status !== 'draft' && room.status !== 'drafting')
      return invalid('This session is closed to new players.', 409);
    const open = MAX_PLAYERS - room.participants.length;
    const others = PROFILES.filter(({ id }) => !controlledSeat(room, id)).slice(0, open);
    if (!others.length) return invalid('No open seats for sample players.', 409);
    for (const other of others) {
      if ((await joinSession(code, other.id)) !== 'joined') return staleSession();
    }
    return Response.json({ message: `Joined: ${others.map((p) => p.name).join(', ')}.` });
  }

  if (body.action !== 'pick') return invalid('Unknown preview action.');
  if (room.status !== 'drafting') return invalid('Start drafting before simulating a pick.', 409);
  const seat = PROFILES.filter(({ id }) => id !== user.id)
    .map(({ id }) => controlledSeat(room, id))
    .find((p) => p && !p.isLocked && !p.heroCardId && !p.deckId);
  if (!seat) return invalid('No other sample players are waiting to pick.', 409);

  // Do not take the host's or another player's tentative pick, even before lock-in.
  const { collectionCodes } = computeSessionCollection(room);
  const products = new Set(collectionCodes);
  const hero = (await loadHeroList()).find(
    (h) =>
      h.packCode &&
      products.has(h.packCode) &&
      !room.participants.some((p) => p.heroCardId === h.id)
  );
  if (!hero) return invalid('No unclaimed hero is available.', 409);
  const chosen = new Set(room.participants.flatMap((p) => p.aspects));
  const aspects = getAvailableAspects(products)
    .sort((a, b) => Number(chosen.has(a)) - Number(chosen.has(b)))
    .slice(0, getMaxAspects(hero));
  const issue = pickError(hero, aspects, true, products);
  if (issue) return invalid(issue, 409);
  const result = await rpc<number>('mc_session_pick', {
    ...sessionWrite(room, seat.userId),
    p_seat: seat.id,
    p_data: { heroCardId: hero.id, aspects, isLocked: true },
  });
  if (result !== 200) return staleSession();
  return Response.json({ message: `${seat.user.name} locked in ${hero.name}.` });
}
