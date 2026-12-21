import { requireAuth } from '@/lib/auth';
import { loadDeckCards, loadEncounterSets, loadHeroList } from '@/lib/builder-data';
import { lockCampaign } from '@/lib/campaignData';
import { nextScenario } from '@/lib/campaigns';
import { prisma } from '@/lib/db';
import { isRecord } from '@/lib/deckInput';
import { isDeckJson } from '@/lib/deckRules';
import { gameSessionVersion } from '@/lib/gameData';
import { gameDetails, gameLineup, gameSnapshot } from '@/lib/games';
import { draftHeroName } from '@/lib/heroDraft';
import { sameAspects } from '@/lib/sessionBuild';
import { inviteCode } from '@/lib/sessionConstants';
import { withLockedRoster } from '@/lib/sessions';

import type { Prisma } from '@prisma/client';
import type { APIRoute } from 'astro';

import type { Deck } from '@/lib/db';
import type { GameCard } from '@/lib/games';

export const POST: APIRoute = async (context) => {
  const user = await requireAuth(context);
  if (user instanceof Response) return user;
  const userId = user.id;
  if (!userId) return invalid('Sign in to log a game.', 401);
  let body: unknown;
  try {
    body = await context.request.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return invalid('Invalid JSON.');
  }
  if (!isRecord(body)) return invalid('Expected a game.');
  const { campaignId, deckId, sessionCode, players, version } = body;
  if (campaignId !== undefined && (typeof campaignId !== 'string' || !campaignId))
    return invalid('Choose a campaign.');
  if (deckId !== undefined && (typeof deckId !== 'string' || !deckId || sessionCode !== undefined))
    return invalid('Choose one source.');
  const [sets, heroes] = await Promise.all([loadEncounterSets(), loadHeroList()]);
  const details = gameDetails(body, sets);
  if (typeof details === 'string') return invalid(details);

  const record = async (
    db: Prisma.TransactionClient,
    lineup: unknown,
    seats: Seat[],
    session?: { campaignId: string | null; id: string; name: string; villainSetCode: string | null }
  ) => {
    const picks = gameLineup(lineup, heroes);
    if (typeof picks === 'string') return invalid(picks);
    if (session?.campaignId && campaignId && session.campaignId !== campaignId)
      return invalid('This session belongs to a different campaign.', 409);
    const runId = session?.campaignId ?? campaignId;
    if (runId) {
      const campaign = await lockCampaign(db, runId, userId);
      if (!campaign) return invalid('Campaign not found.', 404);
      const next = nextScenario(campaign.scenarios, campaign.games);
      // An older session can still be recorded separately after the campaign moves on.
      if (
        campaignId
          ? next !== details.villainSetCode ||
            (session?.villainSetCode && session.villainSetCode !== next)
          : next === session?.villainSetCode
      )
        return invalid('Campaign progress changed. Reload to see the next scenario.', 409);
    }
    const ids = new Set<string>();
    for (const { deck } of seats) {
      if (!deck) continue;
      if (!isDeckJson(deck.cards)) return invalid('A saved deck cannot be read.', 422);
      for (const { cardId } of deck.cards) ids.add(cardId);
    }
    const pool = seats.some((s) => s.deck)
      ? await loadDeckCards(
          picks.map((p) => p.heroCardId),
          [...ids],
          db
        )
      : [];
    const rows = [];
    for (const [seat, pick] of picks.entries()) {
      const player = seats[seat];
      const deck = player?.deck;
      if (
        deck &&
        (deck.userId !== player.userId ||
          deck.heroCardId !== pick.heroCardId ||
          !sameAspects(pick.aspects, deck.aspects))
      )
        return invalid('The deck no longer matches the player. Reload and try again.', 409);
      const cards: GameCard[] | null = deck ? gameSnapshot(pick.heroCardId, deck.cards, pool) : [];
      if (!cards) return invalid('The complete deck list is unavailable. No game was logged.', 422);
      const heroName = draftHeroName(heroes, pick.heroCardId);
      if (!heroName) return invalid('Hero unavailable.');
      rows.push({
        ...pick,
        seat,
        heroName,
        userId: player?.userId ?? null,
        deckId: deck?.id ?? null,
        deckName: deck?.name ?? null,
        cards,
      });
    }
    const game = await db.game.create({
      data: {
        ...details,
        campaignId,
        recorderId: userId,
        sessionId: session?.id,
        sessionName: session?.name,
        players: { create: rows },
      },
      select: { id: true },
    });
    return Response.json({ id: game.id }, { status: 201 });
  };

  if (sessionCode !== undefined) {
    const code = typeof sessionCode === 'string' && inviteCode(sessionCode);
    if (!code) return invalid('Invalid session code.');
    try {
      return await withLockedRoster(code, async (session, tx) => {
        if (session.hostId !== userId) return invalid('Only the host can log this game.', 403);
        if (
          session.status !== 'completed' ||
          session.participants.some((p) => !p.isLocked || !p.deck) ||
          !session.participants.some((p) => p.userId === userId)
        )
          return invalid('Complete the session with a deck for every player first.', 409);
        if (gameSessionVersion(session) !== version)
          return invalid('The session or a deck changed. Reload before logging.', 409);
        return record(tx, session.participants, session.participants, session);
      });
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'P2002')
        return invalid('This session already has a result. Refresh your games.', 409);
      throw error;
    }
  }
  const deck = deckId
    ? await prisma.deck.findFirst({
        where: { id: deckId, userId },
        select: {
          id: true,
          name: true,
          heroCardId: true,
          aspects: true,
          cards: true,
          updatedAt: true,
          userId: true,
        },
      })
    : null;
  if (deckId && !deck) return invalid('Saved deck not found.', 404);
  if (deck && deck.updatedAt.toISOString() !== version)
    return invalid('The deck changed. Reload before logging.', 409);
  const lineup = deck && Array.isArray(players) ? [deck, ...players.slice(1)] : players;
  const save = (db: Prisma.TransactionClient) => record(db, lineup, [{ userId, deck }]);
  return campaignId ? prisma.$transaction(save) : save(prisma);
};

type Seat = {
  deck: Pick<Deck, 'id' | 'userId' | 'name' | 'heroCardId' | 'aspects' | 'cards'> | null;
  userId: string;
};

function invalid(error: string, status = 400) {
  return Response.json({ error }, { status });
}
