import { loadEncounterSets, loadHeroList } from '@/lib/builder-data';
import { loadCampaigns } from '@/lib/campaignData';
import { nextScenario } from '@/lib/campaigns';
import { prisma } from '@/lib/db';
import { BREAKDOWNS, gameStats } from '@/lib/games';
import { EXPERT_SETS, STANDARD_SETS } from '@/lib/scenario';

import type { Prisma } from '@prisma/client';

import type { Breakdown, GameGroup, GameHistory, GameOptions } from '@/lib/games';

const MONTH = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const ORDER = [
  { playedOn: 'desc' },
  { createdAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.GameOrderByWithRelationInput[];
const PAGE_SIZE = 20;

async function campaignIndex(userId: string) {
  const [campaigns, villains] = await Promise.all([
    loadCampaigns(userId),
    prisma.encounterCard.findMany({
      where: { heroId: null, setType: 'villain', setName: { not: null } },
      select: { setCode: true, setName: true, setType: true, packName: true },
      orderBy: { setName: 'asc' },
      distinct: ['setCode'],
    }),
  ]);
  return {
    campaigns,
    sets: villains.flatMap((s) => (s.setName ? [{ ...s, setName: s.setName }] : [])),
  };
}

export function gameSessionVersion(session: {
  participants: { deck: { updatedAt: Date } | null }[];
  updatedAt: Date;
}) {
  return [session.updatedAt, ...session.participants.map((p) => p.deck?.updatedAt)]
    .map((date) => date?.toISOString())
    .join('|');
}

export async function loadGameHistory(
  userId: string,
  params: URLSearchParams
): Promise<GameHistory | null> {
  const campaignId = params.get('campaign');
  const session = params.get('session');
  const cursor = params.get('cursor');
  const filters = BREAKDOWNS.filter((key) => params.get(key));
  const where = {
    players: { some: { userId } },
    ...(campaignId && { campaignId, recorderId: userId }),
  };
  // Keep page membership, totals and campaign progress on the same snapshot, even during a save.
  return prisma.$transaction(
    async (tx) => {
      const campaign = campaignId
        ? await tx.campaign.findFirst({
            where: { id: campaignId, ownerId: userId },
            select: { id: true, name: true, packCode: true, scenarios: true },
          })
        : null;
      if (campaignId && !campaign) return null;

      const linked =
        session && !cursor
          ? await tx.game.findFirst({
              where: { ...where, session: { inviteCode: session } },
              select: { id: true },
            })
          : null;
      // Only the first seat owned by the viewer counts towards their personal breakdowns.
      const facts = await tx.game.findMany({
        where,
        orderBy: ORDER,
        select: {
          id: true,
          won: true,
          playedOn: true,
          expert: true,
          villainSetCode: true,
          villainName: true,
          players: {
            where: { userId },
            orderBy: { seat: 'asc' },
            take: 1,
            select: { heroCardId: true, heroName: true, deckId: true, deckName: true },
          },
        },
      });
      const buckets = new Map(BREAKDOWNS.map((key) => [key, new Map<string, GameGroup>()]));
      const matches = facts.filter((game) => {
        const player = game.players[0];
        const keys: Record<Breakdown, string | null> = {
          Hero: player.heroCardId,
          Deck: player.deckId,
          Villain: game.villainSetCode,
          Difficulty: game.expert ? 'expert' : 'standard',
          Month: game.playedOn.toISOString().slice(0, 7),
        };
        const included = filters.every((key) => keys[key] === params.get(key));
        for (const [key, rows] of buckets) {
          const id = keys[key];
          if (!id) continue;
          let row = rows.get(id);
          if (!row) {
            const label = {
              Hero: player.heroName,
              Deck: player.deckName ?? 'Saved deck',
              Villain: game.villainName,
              Difficulty: game.expert ? 'Expert' : 'Standard',
              Month: key === 'Month' ? MONTH.format(game.playedOn) : '',
            }[key];
            row = { id, label, wins: 0, losses: 0 };
            rows.set(id, row);
          }
          if (included) row[game.won ? 'wins' : 'losses']++;
        }
        return included;
      });
      // An ID anchors a page in the stable three-column order. A removed anchor resets to page one.
      const anchor = cursor || linked?.id;
      const position = anchor ? matches.findIndex((game) => game.id === anchor) : 0;
      const start = Math.max(0, cursor ? position : Math.floor(position / PAGE_SIZE) * PAGE_SIZE);
      const ids = matches.slice(start, start + PAGE_SIZE).map((game) => game.id);
      const records = ids.length
        ? await tx.game.findMany({
            where: { ...where, id: { in: ids } },
            orderBy: ORDER,
            take: PAGE_SIZE,
            select: {
              id: true,
              recorderId: true,
              campaignId: true,
              campaign: { select: { name: true } },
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
          })
        : [];
      const codes = new Set(
        records.flatMap((r) => r.modularSetCodes).concat(campaign?.scenarios ?? [])
      );
      const names = new Map<string, string>([...STANDARD_SETS, ...EXPERT_SETS]);
      const missing = [...codes].filter((code) => !names.has(code));
      if (missing.length) {
        const sets = await tx.encounterCard.findMany({
          where: { heroId: null, setCode: { in: missing }, setName: { not: null } },
          select: { setCode: true, setName: true },
          orderBy: { setName: 'asc' },
          distinct: ['setCode'],
        });
        for (const set of sets) if (set.setName) names.set(set.setCode, set.setName);
      }
      const steps =
        campaign?.scenarios.map((id) => ({
          id,
          label: names.get(id) ?? id,
          ...gameStats(facts.filter((game) => game.villainSetCode === id)),
        })) ?? [];
      return {
        campaign: campaign && {
          ...campaign,
          next: nextScenario(campaign.scenarios, facts),
          steps,
          ...gameStats(facts),
        },
        filters: Object.fromEntries(filters.map((key) => [key, params.get(key) ?? ''])),
        groups: Object.fromEntries(
          [...buckets].map(([key, rows]) => [key, [...rows.values()]])
        ) as GameHistory['groups'],
        totals: gameStats(matches),
        start,
        nextCursor: matches[start + PAGE_SIZE]?.id ?? null,
        previousCursor: start ? matches[Math.max(0, start - PAGE_SIZE)].id : null,
        items: records.map(({ recorderId, campaign, session, players, playedOn, ...game }) => ({
          ...game,
          campaignId: recorderId === userId ? game.campaignId : null,
          campaignName: recorderId === userId ? (campaign?.name ?? null) : null,
          canRemove: recorderId === userId,
          sessionCode: session?.inviteCode ?? null,
          playedOn: playedOn.toISOString().slice(0, 10),
          moduleNames: game.modularSetCodes.map((code) => names.get(code) ?? code),
          players: players.map(({ userId: owner, deckId, ...player }, index) => ({
            ...player,
            mine: index === players.findIndex((p) => p.userId === userId),
            deckId: owner === userId ? deckId : null,
          })),
        })),
      };
    },
    { isolationLevel: 'RepeatableRead' }
  );
}

export async function loadGameOptions(userId: string): Promise<GameOptions> {
  const [decks, heroes, sessions, sets, campaigns] = await Promise.all([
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
  };
}

export async function loadGames(userId: string, params = new URLSearchParams()) {
  if (params.has('campaigns') && !params.get('campaign')) return campaignIndex(userId);
  const history = await loadGameHistory(userId, params);
  return history ? { history } : campaignIndex(userId);
}
