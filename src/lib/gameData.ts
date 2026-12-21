import { loadEncounterSets, loadHeroList } from '@/lib/builder-data';
import { loadCampaigns } from '@/lib/campaignData';
import { prisma } from '@/lib/db';

import type { GameOptions, GameRecord } from '@/lib/games';

export function gameSessionVersion(session: {
  participants: { deck: { updatedAt: Date } | null }[];
  updatedAt: Date;
}) {
  return [session.updatedAt, ...session.participants.map((p) => p.deck?.updatedAt)]
    .map((date) => date?.toISOString())
    .join('|');
}

export async function loadGames(
  userId: string
): Promise<{ games: GameRecord[]; options: GameOptions }> {
  const [records, decks, heroes, sessions, sets, campaigns] = await Promise.all([
    prisma.game.findMany({
      where: { players: { some: { userId } } },
      orderBy: [{ playedOn: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        recorderId: true,
        campaignId: true,
        playedOn: true,
        won: true,
        expert: true,
        villainName: true,
        villainSetCode: true,
        modularSetCodes: true,
        notes: true,
        sessionName: true,
        session: { select: { inviteCode: true } },
        players: {
          orderBy: { seat: 'asc' },
          select: {
            userId: true,
            heroName: true,
            heroCardId: true,
            aspects: true,
            deckId: true,
            deckName: true,
          },
        },
      },
    }),
    prisma.deck.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, name: true, heroCardId: true, aspects: true, updatedAt: true },
    }),
    loadHeroList(),
    prisma.session.findMany({
      where: { hostId: userId, status: 'completed', game: null },
      orderBy: { updatedAt: 'desc' },
      select: {
        inviteCode: true,
        campaignId: true,
        name: true,
        villainSetCode: true,
        modularSetCodes: true,
        updatedAt: true,
        participants: {
          orderBy: { joinedAt: 'asc' },
          select: { heroCardId: true, aspects: true, deck: { select: { updatedAt: true } } },
        },
      },
    }),
    loadEncounterSets(),
    loadCampaigns(userId),
  ]);
  return {
    games: records.map(({ recorderId, session, players, playedOn, ...game }) => ({
      ...game,
      campaignId: recorderId === userId ? game.campaignId : null,
      canRemove: recorderId === userId,
      sessionCode: session?.inviteCode ?? null,
      playedOn: playedOn.toISOString().slice(0, 10),
      players: players.map(({ userId: owner, deckId, ...player }, index) => ({
        ...player,
        // The host's own seat is created before any additional decks they manage.
        mine: index === players.findIndex((p) => p.userId === userId),
        deckId: owner === userId ? deckId : null,
      })),
    })),
    options: {
      campaigns,
      decks: decks.map(({ updatedAt, ...deck }) => ({ ...deck, version: updatedAt.toISOString() })),
      heroes: heroes.map(({ id, name, packName, isMultiAspect }) => ({
        id,
        name,
        packName,
        isMultiAspect,
      })),
      sessions: sessions.map((s) => ({
        campaignId: s.campaignId,
        code: s.inviteCode,
        name: s.name,
        villainSetCode: s.villainSetCode,
        modularSetCodes: s.modularSetCodes,
        version: gameSessionVersion(s),
        players: s.participants.map(({ heroCardId, aspects }) => ({
          heroCardId: heroCardId ?? '',
          aspects,
        })),
      })),
      sets,
    },
  };
}
