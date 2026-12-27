import { createHash } from 'node:crypto';

import { loadDeckCards } from '@/lib/builder-data';
import { rpc } from '@/lib/db';
import { isDeckJson, isSignatureCard } from '@/lib/deckRules';
import { displayHeroName, primaryHeroImage } from '@/lib/heroForms';
import { activePacks, ALWAYS_OWNED_CODES } from '@/lib/packs';
import { notifySession } from '@/lib/realtime';
import { buildProgress, planningSeats } from '@/lib/sessionBuild';
import { seatKey } from '@/lib/sessionConstants';
import { teamConflicts } from '@/lib/teamOptimizer';

import type { Deck, HeroCard, HeroIdentity, Session, SessionParticipant } from '@/lib/db';
import type { SessionEvent } from '@/lib/realtimeEvents';

export { STATUS_LABEL } from '@/lib/sessionConstants';

export type LobbySession = ReturnType<typeof formatSessionForClient>;
export type LobbySnapshot = Awaited<ReturnType<typeof lobbySnapshot>>;
type SessionRow = Omit<Session, 'updatedAt'> & {
  createdAt: string;
  participants: (Omit<SessionParticipant, 'joinedAt'> & {
    deck: Pick<
      Deck,
      'aspects' | 'cards' | 'heroCardId' | 'id' | 'name' | 'sideboard' | 'updatedAt' | 'userId'
    > | null;
    heroCard:
      | (Pick<HeroCard, 'health' | 'id' | 'isMultiAspect' | 'name'> & {
          identities: Pick<HeroIdentity, 'identityType' | 'imageUrl' | 'name' | 'traits'>[];
        })
      | null;
    joinedAt: string;
    requestedBy: { id: string; name: string | null } | null;
    user: {
      collectionTracking: boolean;
      id: string;
      image: string | null;
      name: string | null;
      ownedPacks: string[];
    };
  })[];
  revision: unknown[];
  updatedAt: string;
};
export type SessionWithParticipants = NonNullable<Awaited<ReturnType<typeof getSessionByCode>>>;

export function computeSessionCollection(
  session: Pick<SessionWithParticipants, 'collectionMode' | 'collectionOwnerId' | 'hostId'> & {
    participants: Pick<SessionWithParticipants['participants'][number], 'user' | 'userId'>[];
  }
) {
  const ownerId = session.collectionOwnerId ?? session.hostId;
  const owner =
    session.participants.find((p) => p.userId === ownerId) ??
    session.participants.find((p) => p.userId === session.hostId);
  // A host controlling several seats still brings only one collection.
  const participants =
    session.collectionMode === 'single'
      ? owner
        ? [owner]
        : []
      : new Map(session.participants.map((p) => [p.userId, p])).values();
  const productCounts: Record<string, number> = {};
  const duplicates = session.collectionMode === 'duplicates';
  for (const { user } of participants) {
    for (const code of new Set([...ALWAYS_OWNED_CODES, ...activePacks(user)])) {
      productCounts[code] = duplicates ? (productCounts[code] ?? 0) + 1 : 1;
    }
  }
  return { collectionCodes: Object.keys(productCounts), productCounts };
}

export function controlledSeat(session: SessionWithParticipants, userId: string, seatId?: unknown) {
  return session.participants.find(
    (p) =>
      p.userId === userId &&
      (seatId === undefined
        ? !p.managedName
        : session.hostId === userId && !!p.managedName && p.id === seatId)
  );
}

export function formatSessionForClient(session: SessionWithParticipants, viewerId?: string) {
  return {
    id: session.id,
    name: session.name,
    inviteCode: session.inviteCode,
    status: session.status,
    collectionMode: session.collectionMode,
    collectionOwnerId: session.collectionOwnerId,
    modularSetCodes: session.modularSetCodes,
    scenarioLocked: !!session.campaignId,
    villainSetCode: session.villainSetCode,
    hostId: session.hostId,
    participants: session.participants.map((p) => ({
      id: p.id,
      userId: seatKey(p),
      userName: p.managedName ?? p.user.name,
      userImage: p.managedName ? null : p.user.image,
      managed: !!p.managedName,
      isMultiAspect: p.heroCard?.isMultiAspect ?? false,
      heroIdentities: p.heroCard?.identities.map(({ name, traits }) => ({ name, traits })) ?? [],
      heroHealth: p.heroCard?.health,
      reserved: session.status === 'building' ? protectedCards(p) : [],
      request:
        viewerId === session.hostId && p.requestedBy
          ? {
              id: p.requestedBy.id,
              name: p.requestedBy.name || 'Player',
              version: p.deck?.updatedAt.toISOString() ?? null,
            }
          : null,
      heroCardId: p.heroCardId,
      heroName: p.heroCard ? displayHeroName(p.heroCard) : null,
      heroImageUrl: primaryHeroImage(p.heroCard?.identities ?? []),
      deckId: p.deckId,
      deckName: p.deck?.name ?? null,
      aspects: p.aspects,
      isLocked: p.isLocked,
      joinedAt: p.joinedAt.toISOString(),
    })),
  };
}

export async function getSessionByCode(code: string) {
  const row = await rpc<SessionRow | null>('mc_session', { p_code: code });
  if (!row) return null;
  return {
    ...row,
    createdAt: new Date(row.createdAt),
    updatedAt: new Date(row.updatedAt),
    participants: row.participants.map(({ deck, joinedAt, ...seat }) => ({
      ...seat,
      deck: deck ? { ...deck, updatedAt: new Date(deck.updatedAt) } : null,
      joinedAt: new Date(joinedAt),
    })),
  };
}

export async function joinSession(code: string, userId: string) {
  return rpc<'closed' | 'full' | 'joined' | 'member' | 'missing'>('mc_session_join', {
    p_code: code,
    p_actor: userId,
  });
}

export async function lobbySnapshot(
  session: SessionWithParticipants,
  viewerId?: string,
  view: 'builder' | 'full' | 'lobby' = 'builder'
) {
  const { productCounts } = computeSessionCollection(session);
  const inPlay = session.status === 'building' || session.status === 'completed';
  const solo =
    view !== 'full' &&
    inPlay &&
    session.participants.length === 1 &&
    session.participants[0].userId === viewerId;
  const [pool, result] = await Promise.all([
    inPlay ? sessionCards(session) : [],
    view !== 'full' && session.status === 'completed' && viewerId
      ? sessionHasResult(session.id, viewerId)
      : null,
  ]);
  const progress = pool.length ? buildProgress(session.participants, pool) : [];
  const snapshot = formatSessionForClient(session, viewerId);
  const signatures = session.status === 'building' ? pool.filter(isSignatureCard) : [];
  return {
    ...snapshot,
    // Shared counts always include Core, even if the solo player has never enabled tracking.
    ...(solo && { soloTracking: activePacks(session.participants[0].user).length > 0 }),
    hasResult: !!result,
    // Hash the actual projected kit: a catalog correction need not touch the session row.
    kitVersion:
      view === 'builder' && session.status === 'building'
        ? createHash('sha256').update(JSON.stringify(signatures)).digest('base64url')
        : null,
    signatures: view === 'lobby' ? [] : signatures,
    conflicts:
      session.status === 'building' && !solo
        ? teamConflicts(
            planningSeats(snapshot.participants, progress, signatures),
            pool,
            productCounts
          )
        : [],
    productCounts,
    progress:
      view === 'lobby' || session.status === 'completed'
        ? progress.map(({ userId, totalCards, legal }) => ({
            userId,
            totalCards,
            legal,
            cards: [],
            uniqueNames: [],
          }))
        : progress,
  };
}

function protectedCards(player: SessionWithParticipants['participants'][number]) {
  const cards = player.deck?.cards;
  if (!player.reserved?.length || !isDeckJson(cards)) return [];
  return player.reserved.filter((id) => cards.some((card) => card.cardId === id));
}

async function sessionCards(session: SessionWithParticipants) {
  const heroes: string[] = [];
  const ids = new Set<string>();
  for (const { deck, userId, heroCardId } of session.participants) {
    if (!heroCardId) continue;
    heroes.push(heroCardId);
    if (!deck || deck.userId !== userId || deck.heroCardId !== heroCardId) continue;
    for (const pile of [deck.cards, deck.sideboard]) {
      if (isDeckJson(pile)) for (const { cardId } of pile) ids.add(cardId);
    }
  }
  if (!heroes.length) return [];
  return loadDeckCards(heroes, [...ids]);
}

export function sessionHasResult(sessionId: string, viewerId: string) {
  return rpc<boolean>('mc_session_has_result', { p_session: sessionId, p_actor: viewerId });
}

export async function sessionProgress(session: SessionWithParticipants) {
  return buildProgress(session.participants, await sessionCards(session));
}

// Every write rechecks this snapshot under the roster and deck locks in SQL.
export function sessionWrite(session: SessionWithParticipants, actor: string) {
  return { p_code: session.inviteCode, p_actor: actor, p_revision: session.revision };
}

export function staleSession() {
  return Response.json(
    { error: 'The session or a deck changed. Refresh and try again.' },
    { status: 409 }
  );
}

export async function withSession(
  code: string,
  event: SessionEvent,
  update: (session: SessionWithParticipants) => Promise<Response>
) {
  const session = await getSessionByCode(code);
  if (!session) return Response.json({ error: 'Session not found.' }, { status: 404 });
  const response = await update(session);
  if (response.ok) await notifySession(session.id, event);
  return response;
}
