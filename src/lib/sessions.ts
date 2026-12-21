import { loadDeckCards } from '@/lib/builder-data';
import { prisma } from '@/lib/db';
import { isDeckJson, isSignatureCard } from '@/lib/deckRules';
import { displayHeroName, primaryHeroImage } from '@/lib/heroForms';
import { activePacks, ALWAYS_OWNED_CODES } from '@/lib/packs';
import { buildProgress, planningSeats, sharedCopies } from '@/lib/sessionBuild';
import { MAX_PLAYERS, seatKey } from '@/lib/sessionConstants';
import { teamConflicts } from '@/lib/teamOptimizer';

import type { Prisma } from '@prisma/client';

export { STATUS_LABEL } from '@/lib/sessionConstants';

interface CardPoolItem {
  id: string;
  isUnique: boolean;
  packCodes: string[];
  packQuantities?: Record<string, number>;
  quantity: number;
}

export type LobbyParticipant = LobbySession['participants'][number];
export type LobbySession = ReturnType<typeof formatSessionForClient>;
export type LobbySnapshot = Awaited<ReturnType<typeof lobbySnapshot>>;
export type SessionWithParticipants = NonNullable<Awaited<ReturnType<typeof getSessionByCode>>>;

export function controlledSeat(session: SessionWithParticipants, userId: string, seatId?: unknown) {
  return session.participants.find(
    (p) =>
      p.userId === userId &&
      (seatId === undefined
        ? !p.managedName
        : session.hostId === userId && !!p.managedName && p.id === seatId)
  );
}

/**
 * Compute collection codes and card quantities based on session's collectionMode
 */
export async function computeSessionCollection(
  session: Pick<SessionWithParticipants, 'collectionMode' | 'collectionOwnerId' | 'hostId'> & {
    participants: Pick<SessionWithParticipants['participants'][number], 'user' | 'userId'>[];
  },
  cardPool: CardPoolItem[]
) {
  const cardQuantities: Record<string, number> = {};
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
  for (const card of cardPool) {
    const packQuantities =
      card.packQuantities ??
      Object.fromEntries(card.packCodes.map((code) => [code, card.quantity]));
    const total = sharedCopies({ packQuantities }, productCounts);
    if (total > 0) cardQuantities[card.id] = total;
  }
  return { collectionCodes: Object.keys(productCounts), cardQuantities, productCounts };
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

/**
 * Format teammates for client display
 */
export function formatTeammates(session: SessionWithParticipants, userId: string) {
  return session.participants
    .filter((p) => seatKey(p) !== userId)
    .map((p) => ({
      userId: seatKey(p),
      userName: p.managedName ?? p.user.name,
      userImage: p.managedName ? null : p.user.image,
      heroName: p.heroCard ? displayHeroName(p.heroCard) : null,
      heroImageUrl: primaryHeroImage(p.heroCard?.identities ?? []),
      aspects: p.aspects,
      deckName: p.deck?.name ?? null,
    }));
}

export async function getSessionByCode(code: string, db: Prisma.TransactionClient = prisma) {
  return db.session.findUnique({
    where: { inviteCode: code },
    include: {
      participants: {
        include: {
          requestedBy: { select: { id: true, name: true } },
          user: {
            select: {
              id: true,
              name: true,
              image: true,
              collectionTracking: true,
              ownedPacks: true,
            },
          },
          heroCard: {
            select: {
              id: true,
              health: true,
              isMultiAspect: true,
              name: true,
              identities: {
                select: { identityType: true, imageUrl: true, name: true, traits: true },
              },
            },
          },
          deck: {
            select: {
              id: true,
              name: true,
              cards: true,
              sideboard: true,
              aspects: true,
              heroCardId: true,
              userId: true,
              updatedAt: true,
            },
          },
        },
        orderBy: { joinedAt: 'asc' },
      },
    },
  });
}

export async function joinSession(code: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    const room = await lockSession(tx, code);
    if (!room) return 'missing';
    const session = await tx.session.findUniqueOrThrow({
      where: { id: room.id },
      select: { status: true, participants: { select: { userId: true } } },
    });
    if (session.participants.some((p) => p.userId === userId)) return 'member';
    if (session.status === 'completed' || session.status === 'building') return 'closed';
    if (session.participants.length >= MAX_PLAYERS) return 'full';
    await tx.sessionParticipant.create({ data: { sessionId: room.id, userId } });
    return 'joined';
  });
}

export async function lobbySnapshot(session: SessionWithParticipants, viewerId?: string) {
  const { productCounts } = await computeSessionCollection(session, []);
  const pool =
    session.status === 'building' || session.status === 'completed'
      ? await sessionCards(session)
      : [];
  const progress = pool.length ? buildProgress(session.participants, pool) : [];
  const snapshot = formatSessionForClient(session, viewerId);
  const signatures = session.status === 'building' ? pool.filter(isSignatureCard) : [];
  return {
    ...snapshot,
    signatures,
    conflicts:
      session.status === 'building'
        ? teamConflicts(
            planningSeats(snapshot.participants, progress, signatures),
            pool,
            productCounts
          )
        : [],
    productCounts,
    progress:
      session.status === 'completed'
        ? progress.map((p) => ({ ...p, cards: [], uniqueNames: [] }))
        : progress,
  };
}

// Joins, claims and phase changes must read the roster under the same row lock.
async function lockSession(tx: Prisma.TransactionClient, code: string) {
  const [room] = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM sessions WHERE invite_code = ${code} FOR UPDATE`;
  return room;
}

function protectedCards(player: SessionWithParticipants['participants'][number]) {
  const cards = player.deck?.cards;
  if (!player.reserved?.length || !isDeckJson(cards)) return [];
  return player.reserved.filter((id) => cards.some((card) => card.cardId === id));
}

async function sessionCards(
  session: SessionWithParticipants,
  db: Prisma.TransactionClient = prisma
) {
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
  return loadDeckCards(heroes, [...ids], db);
}

export async function sessionProgress(
  session: SessionWithParticipants,
  db: Prisma.TransactionClient = prisma
) {
  return buildProgress(session.participants, await sessionCards(session, db));
}

export function withLockedRoster(
  code: string,
  update: (session: SessionWithParticipants, tx: Prisma.TransactionClient) => Promise<Response>
) {
  return prisma.$transaction(async (tx) => {
    const room = await lockSession(tx, code);
    const session = room && (await getSessionByCode(code, tx));
    if (!session) return Response.json({ error: 'Session not found.' }, { status: 404 });
    return update(session, tx);
  });
}
