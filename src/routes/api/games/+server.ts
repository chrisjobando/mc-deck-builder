import { requireAuth } from '@/lib/auth';
import { loadDeckCards, loadEncounterSets, loadHeroList } from '@/lib/builder-data';
import { rpc } from '@/lib/db';
import { isRecord } from '@/lib/deckInput';
import { isDeckJson } from '@/lib/deckRules';
import { gameSessionVersion } from '@/lib/gameData';
import { gameDetails, gameLineup, gameSnapshot } from '@/lib/games';
import { draftHeroName } from '@/lib/heroDraft';
import { sameAspects } from '@/lib/sessionBuild';
import { inviteCode } from '@/lib/sessionConstants';
import { getSessionByCode } from '@/lib/sessions';

import type { RequestHandler } from '@sveltejs/kit';

import type { Deck } from '@/lib/db';
import type { GameCard } from '@/lib/games';

const ERRORS = {
  campaign_changed: ['Campaign progress changed. Reload to see the next scenario.', 409],
  campaign_missing: ['Campaign not found.', 404],
  campaign_wrong: ['This session belongs to a different campaign.', 409],
  deck_changed: ['The deck changed. Reload before logging.', 409],
  deck_missing: ['Saved deck not found.', 404],
  duplicate: ['This session already has a result. Refresh your games.', 409],
  forbidden: ['Only the host can log this game.', 403],
  session_changed: ['The session or a deck changed. Reload before logging.', 409],
  session_missing: ['Session not found.', 404],
} as const;

export const POST: RequestHandler = async (context) => {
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

  const record = async (lineup: unknown, seats: Seat[], sessionId?: string) => {
    const picks = gameLineup(lineup, heroes);
    if (typeof picks === 'string') return invalid(picks);
    const ids = new Set<string>();
    for (const { deck } of seats) {
      if (!deck) continue;
      if (!isDeckJson(deck.cards)) return invalid('A saved deck cannot be read.', 422);
      for (const { cardId } of deck.cards) ids.add(cardId);
    }
    const pool = seats.some((s) => s.deck)
      ? await loadDeckCards(
          picks.map((p) => p.heroCardId),
          [...ids]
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
        heroName,
        userId: player?.userId ?? null,
        deckId: deck?.id ?? null,
        cards,
      });
    }
    const game = await rpc<{ error: keyof typeof ERRORS } | { id: string }>('mc_game_record', {
      p_owner: userId,
      p_game: {
        ...details,
        playedOn: details.playedOn.toISOString().slice(0, 10),
        campaignId,
        sessionId,
        version: sessionId || deckId ? version : undefined,
      },
      p_players: rows,
    });
    if ('error' in game) {
      const [message, status] = ERRORS[game.error];
      return invalid(message, status);
    }
    return Response.json({ id: game.id }, { status: 201 });
  };

  if (sessionCode !== undefined) {
    const code = typeof sessionCode === 'string' && inviteCode(sessionCode);
    if (!code) return invalid('Invalid session code.');
    const session = await getSessionByCode(code);
    if (!session) return invalid(...ERRORS.session_missing);
    if (session.hostId !== userId) return invalid(...ERRORS.forbidden);
    if (
      session.status !== 'completed' ||
      session.participants.some((p) => !p.isLocked || !p.deck) ||
      !session.participants.some((p) => p.userId === userId)
    )
      return invalid('Complete the session with a deck for every player first.', 409);
    if (gameSessionVersion(session) !== version) return invalid(...ERRORS.session_changed);
    return record(session.participants, session.participants, session.id);
  }
  const deck = deckId
    ? await rpc<Deck | null>('mc_owned_deck', { p_id: deckId, p_owner: userId })
    : null;
  if (deckId && !deck) return invalid(...ERRORS.deck_missing);
  if (deck && deck.updatedAt !== version) return invalid(...ERRORS.deck_changed);
  const lineup = deck && Array.isArray(players) ? [deck, ...players.slice(1)] : players;
  return record(lineup, [{ userId, deck }]);
};

type Seat = {
  deck: Pick<Deck, 'id' | 'userId' | 'heroCardId' | 'aspects' | 'cards'> | null;
  userId: string;
};

function invalid(error: string, status = 400) {
  return Response.json({ error }, { status });
}
