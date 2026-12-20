import { prisma } from '@/lib/db';
import { displayHeroName, primaryHeroImage } from '@/lib/heroForms';
import { activePacks, ALWAYS_OWNED_CODES } from '@/lib/packs';
import { MAX_PLAYERS } from '@/lib/sessionConstants';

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
  const participants =
    session.collectionMode === 'single' ? (owner ? [owner] : []) : session.participants;
  const productCounts: Record<string, number> = {};
  const duplicates = session.collectionMode === 'duplicates';
  for (const { user } of participants) {
    for (const code of new Set([...ALWAYS_OWNED_CODES, ...activePacks(user)])) {
      productCounts[code] = duplicates ? (productCounts[code] ?? 0) + 1 : 1;
    }
  }
  if (duplicates) {
    for (const card of cardPool) {
      const total = card.packCodes.reduce(
        (sum, code) =>
          sum + (productCounts[code] ?? 0) * (card.packQuantities?.[code] ?? card.quantity),
        0
      );
      if (total > 0) cardQuantities[card.id] = total;
    }
  }
  return { collectionCodes: Object.keys(productCounts), cardQuantities, productCounts };
}

export function formatSessionForClient(
  session: NonNullable<Awaited<ReturnType<typeof getSessionByCode>>>
) {
  return {
    id: session.id,
    name: session.name,
    inviteCode: session.inviteCode,
    status: session.status,
    collectionMode: session.collectionMode,
    collectionOwnerId: session.collectionOwnerId,
    modularSetCodes: session.modularSetCodes,
    villainSetCode: session.villainSetCode,
    hostId: session.hostId,
    participants: session.participants.map((p) => ({
      id: p.id,
      userId: p.userId,
      userName: p.user.name,
      userImage: p.user.image,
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
    .filter((p) => p.userId !== userId)
    .map((p) => ({
      userId: p.userId,
      userName: p.user.name,
      userImage: p.user.image,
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
              isMultiAspect: true,
              name: true,
              identities: { select: { identityType: true, imageUrl: true } },
            },
          },
          deck: { select: { id: true, name: true, cards: true } },
        },
        orderBy: { joinedAt: 'asc' },
      },
    },
  });
}

/**
 * Get map of unique cards used by teammates (for conflict detection)
 */
export function getTeammateUniqueCards(
  session: SessionWithParticipants,
  userId: string,
  cardPool: CardPoolItem[]
): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  const cardById = new Map(cardPool.map((c) => [c.id, c]));

  for (const p of session.participants) {
    if (p.userId === userId || !p.deck) continue;
    const cards = p.deck.cards as { cardId: string; quantity: number }[];
    for (const { cardId } of cards) {
      const card = cardById.get(cardId);
      if (card?.isUnique) {
        result[cardId] ??= [];
        result[cardId].push(p.user.name ?? 'Unknown');
      }
    }
  }
  return result;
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

export async function lobbySnapshot(session: SessionWithParticipants) {
  const { productCounts } = await computeSessionCollection(session, []);
  return { ...formatSessionForClient(session), productCounts };
}

// Joins, claims and phase changes must read the roster under the same row lock.
async function lockSession(tx: Prisma.TransactionClient, code: string) {
  const [room] = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM sessions WHERE invite_code = ${code} FOR UPDATE`;
  return room;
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
