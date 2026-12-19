import { getUserOwnedPacks } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { displayHeroName, primaryHeroImage } from '@/lib/heroForms';
import { ALWAYS_OWNED_CODES } from '@/lib/packs';

export { STATUS_LABEL } from './sessionConstants';

export type SessionWithParticipants = NonNullable<Awaited<ReturnType<typeof getSessionByCode>>>;

interface CardPoolItem {
  id: string;
  isUnique: boolean;
  packCodes: string[];
  quantity: number;
}

/**
 * Compute collection codes and card quantities based on session's collectionMode
 */
export async function computeSessionCollection(
  session: SessionWithParticipants,
  cardPool: CardPoolItem[]
): Promise<{ cardQuantities: Record<string, number>; collectionCodes: string[] }> {
  const cardQuantities: Record<string, number> = {};

  if (session.collectionMode === 'single') {
    const ownerId = session.collectionOwnerId ?? session.hostId;
    const ownerPacks = await getUserOwnedPacks(ownerId);
    return {
      collectionCodes: [...new Set([...ALWAYS_OWNED_CODES, ...ownerPacks])],
      cardQuantities,
    };
  }

  // Combined or duplicates: gather all participants' packs
  const allPacks = await Promise.all(session.participants.map((p) => getUserOwnedPacks(p.userId)));

  const packSet = new Set(ALWAYS_OWNED_CODES);
  for (const packs of allPacks) packs.forEach((p) => packSet.add(p));

  if (session.collectionMode === 'duplicates') {
    // Sum card quantities across participants
    for (const card of cardPool) {
      let total = 0;
      for (const participantPacks of allPacks) {
        const owned = new Set([...ALWAYS_OWNED_CODES, ...participantPacks]);
        if (card.packCodes.some((pc) => owned.has(pc))) total += card.quantity;
      }
      if (total > 0) cardQuantities[card.id] = total;
    }
  }

  return { collectionCodes: [...packSet], cardQuantities };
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

export async function getSessionByCode(code: string) {
  return prisma.session.findUnique({
    where: { inviteCode: code },
    include: {
      participants: {
        include: {
          user: { select: { id: true, name: true, image: true } },
          heroCard: { include: { identities: true } },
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

export type LobbySession = ReturnType<typeof formatSessionForClient>;
export type LobbyParticipant = LobbySession['participants'][number];
