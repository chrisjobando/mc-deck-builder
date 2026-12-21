import { ChevronDown, Plus, SlidersHorizontal, Trash2, Trophy } from 'lucide-react';
import { useState } from 'react';

import EmptyState from '@/components/app/EmptyState';
import AspectChip from '@/components/cards/AspectChip';
import Campaigns, { CampaignProgress } from '@/components/games/Campaigns';
import GameForm from '@/components/games/GameForm';
import { gameActions } from '@/components/games/requests';
import { LobbyError } from '@/components/sessions/LobbyForm';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { gameStats, playerRecord } from '@/lib/games';
import { EXPERT_SETS, STANDARD_SETS } from '@/lib/scenario';

import type { GameCard, GameOptions, GameRecord } from '@/lib/games';

const BREAKDOWNS = ['Hero', 'Deck', 'Villain', 'Difficulty', 'Month'] as const;
type Breakdown = (typeof BREAKDOWNS)[number];
const DATE = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

function GameDetails({
  actions,
  game,
  options,
}: {
  actions: typeof gameActions;
  game: GameRecord;
  options: GameOptions;
}) {
  const [snapshot, setSnapshot] = useState<{ cards: GameCard[]; hero: string }>();
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const owned = game.players.filter((p) => p.deckId);
  const campaign = options.campaigns.find((c) => c.id === game.campaignId);
  async function run(player?: GameRecord['players'][number]) {
    setBusy(true);
    setError(null);
    try {
      if (!player) {
        await actions.remove(game.id);
        const url = new URL(location.href);
        url.searchParams.delete('deck');
        url.searchParams.delete('session');
        location.assign(url.pathname + url.search);
      } else {
        setSnapshot({
          cards: await actions.cards(game.id, player.heroCardId),
          hero: player.heroName,
        });
        setBusy(false);
      }
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      setError(cause);
      setBusy(false);
    }
  }
  const sets = game.modularSetCodes.map(
    (code) =>
      STANDARD_SETS.get(code) ??
      EXPERT_SETS.get(code) ??
      options.sets.find((s) => s.setCode === code)?.setName ??
      code
  );
  return (
    <div className="space-y-3 pb-4 text-sm [overflow-wrap:anywhere]">
      {campaign && (
        <p>
          Campaign:{' '}
          <a className="underline" href={`/games?campaign=${encodeURIComponent(campaign.id)}`}>
            {campaign.name}
          </a>
        </p>
      )}
      {game.sessionName && <p>Session: {game.sessionName}</p>}
      {sets.length > 0 && <p>Encounter sets: {sets.join(', ')}</p>}
      {game.players.map((p) => (
        <div className="flex flex-wrap items-center gap-2" key={p.heroCardId}>
          <strong>
            {p.heroName}
            {p.mine && game.players.length > 1 ? ' (you)' : ''}
          </strong>
          {p.aspects.map((a) => (
            <AspectChip aspect={a} key={a} size="xs" />
          ))}
          {p.deckName && <span>{p.deckName}</span>}
        </div>
      ))}
      {game.notes && (
        <p className="whitespace-pre-wrap border-l-2 border-ring pl-3">{game.notes}</p>
      )}
      {snapshot && (
        <div className="space-y-2">
          <h3 className="font-semibold">
            {snapshot.hero} as played · {snapshot.cards.reduce((sum, c) => sum + c.quantity, 0)}{' '}
            cards
          </h3>
          <ul className="grid gap-x-5 sm:grid-cols-2">
            {snapshot.cards.map((c) => (
              <li className="border-b py-1" key={c.cardId}>
                {c.quantity}× {c.name}
                {c.signature && (
                  <span className="ml-2 text-xs text-muted-foreground">Signature</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {error && <LobbyError error={error} />}
      <div className="flex flex-wrap items-center gap-x-4">
        {owned.map((player) => (
          <button
            className="mc-action"
            disabled={busy}
            key={player.heroCardId}
            onClick={() => void run(player)}
            type="button"
          >
            {owned.length > 1 ? `View ${player.heroName} as played` : 'View deck as played'}
          </button>
        ))}
        {game.canRemove && (
          <Dialog>
            <DialogTrigger className="mc-action ml-auto text-destructive" disabled={busy}>
              <Trash2 aria-hidden className="size-4" />
              Delete game
            </DialogTrigger>
            <DialogContent>
              <DialogTitle>Delete this game?</DialogTitle>
              <DialogDescription>
                This removes the result and saved card lists
                {game.sessionName ? ' for everyone in the session' : ''}. Your decks won’t change.
              </DialogDescription>
              <div className="flex justify-end gap-3">
                <DialogClose asChild>
                  <Button variant="secondary">Cancel</Button>
                </DialogClose>
                <DialogClose asChild>
                  <Button disabled={busy} onClick={() => void run()}>
                    Delete game
                  </Button>
                </DialogClose>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </div>
  );
}

export default function Games({
  actions = gameActions,
  campaignId,
  deckId,
  games: history,
  options,
  sessionCode,
  showCampaigns,
}: {
  actions?: typeof gameActions;
  campaignId?: string | null;
  deckId?: string | null;
  games: GameRecord[];
  options: GameOptions;
  sessionCode?: string | null;
  showCampaigns?: boolean;
}) {
  const campaign = options.campaigns.find((c) => c.id === campaignId);
  const games = campaign ? history.filter((game) => game.campaignId === campaign.id) : history;
  const listing = !campaign && (showCampaigns || !!campaignId);
  const existing = sessionCode ? games.find((g) => g.sessionCode === sessionCode) : undefined;
  const preset =
    campaign || listing
      ? null
      : deckId && options.decks.some((d) => d.id === deckId)
        ? `deck:${deckId}`
        : sessionCode && options.sessions.some((s) => s.code === sessionCode)
          ? `session:${sessionCode}`
          : null;
  const [open, setOpen] = useState(!!preset);
  const [saving, setSaving] = useState(false);
  const [filters, setFilters] = useState<Partial<Record<Breakdown, string>>>({});
  const [expanded, setExpanded] = useState(false);
  const [by, setBy] = useState<Breakdown>('Hero');
  const [limit, setLimit] = useState(20);
  const active = Object.values(filters).filter(Boolean).length;
  const visible = existing && !active ? Math.max(limit, games.indexOf(existing) + 1) : limit;
  const matches = games.filter((g) =>
    BREAKDOWNS.every((key) => !filters[key] || group(g, key)?.id === filters[key])
  );
  const stats = gameStats(matches);
  const groups = grouped(matches, by);
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Games</h1>
        {!listing && (!campaign || campaign.next) && (
          <Dialog
            onOpenChange={(value) => {
              if (!saving) setOpen(value);
            }}
            open={open}
          >
            <DialogTrigger asChild>
              <Button>
                <Plus aria-hidden className="size-4" />
                {campaign ? 'Log attempt' : 'Log game'}
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg" showCloseButton={!saving}>
              <GameForm
                busy={saving}
                campaign={campaign}
                initialSource={preset ?? 'manual'}
                onBusy={setSaving}
                onLog={actions.log}
                options={options}
              />
            </DialogContent>
          </Dialog>
        )}
      </header>
      <nav aria-label="Games" className="flex items-center gap-1 border-b pb-2">
        <a
          aria-current={!listing && !campaign ? 'page' : undefined}
          className="mc-nav-link"
          href="/games"
        >
          All games
        </a>
        <a
          aria-current={listing || campaign ? 'page' : undefined}
          className="mc-nav-link"
          href="/games?campaigns"
        >
          Campaigns
        </a>
      </nav>
      {campaignId && !campaign && (
        <p className="ob-notice" role="alert">
          Campaign not found.
        </p>
      )}
      {campaign && <CampaignProgress campaign={campaign} games={games} sets={options.sets} />}
      {existing && !active && (
        <p className="ob-notice" role="status">
          This session already has a result.{' '}
          <a className="underline" href={`#game-${existing.id}`}>
            View game
          </a>
        </p>
      )}
      {!preset && !existing && (deckId || sessionCode) && (
        <p className="ob-notice" role="alert">
          That deck or completed session is unavailable. Only the host can log a session.
        </p>
      )}
      {listing ? (
        <Campaigns actions={actions} games={history} options={options} />
      ) : !games.length && campaign ? (
        <p className="ob-notice">
          Log your first attempt here or start a multiplayer session. A win unlocks the next
          scenario.
        </p>
      ) : !games.length ? (
        <EmptyState
          body="Log a win or loss with a hero, a saved deck or a completed session. Your record and matchups will appear here."
          icon={Trophy}
          title="No games yet"
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 border-y py-3">
            <div
              aria-live="polite"
              className="flex flex-wrap items-baseline gap-x-4 text-sm tabular-nums"
            >
              <strong className="text-2xl">
                {stats.wins}W · {stats.losses}L
              </strong>
              <span>{stats.rate === null ? 'No matches' : `${stats.rate}% win rate`}</span>
              <span className="text-muted-foreground">
                {matches.length} {matches.length === 1 ? 'game' : 'games'}
              </span>
            </div>
            <div className="flex items-center gap-3">
              {!!active && (
                <button className="mc-action" onClick={() => setFilters({})} type="button">
                  Clear filters
                </button>
              )}
              <Button
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
                variant="secondary"
              >
                <SlidersHorizontal aria-hidden className="size-4" />
                Filters{active ? ` (${active})` : ''}
              </Button>
            </div>
            {expanded && (
              <div className="grid w-full min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {BREAKDOWNS.map((key) => (
                  <label className="ob-field min-w-0" key={key}>
                    <span>{key}</span>
                    <select
                      className="ob-control"
                      onChange={(e) => {
                        setFilters({ ...filters, [key]: e.target.value });
                        setLimit(20);
                      }}
                      value={filters[key] ?? ''}
                    >
                      <option value="">All</option>
                      {grouped(games, key).map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            )}
          </div>
          {!matches.length ? (
            <p className="ob-notice">No games match those filters.</p>
          ) : (
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
              <section className="min-w-0 space-y-3">
                <h2 className="text-xl font-semibold">Game history</h2>
                <div className="divide-y rounded-2xl border bg-card px-4">
                  {matches.slice(0, visible).map((game) => {
                    const player = playerRecord(game);
                    return (
                      <details
                        className="mc-disclosure scroll-mt-24"
                        id={`game-${game.id}`}
                        key={game.id}
                        open={game.id === existing?.id}
                      >
                        <summary className="gap-3 py-4">
                          <span
                            className={
                              game.won
                                ? 'mc-badge w-14 justify-center text-(--ob-success)'
                                : 'mc-badge w-14 justify-center text-destructive'
                            }
                          >
                            {game.won ? 'Win' : 'Loss'}
                          </span>
                          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                            <span className="block">
                              {player?.heroName} vs {game.villainName}
                            </span>
                            <span className="block text-sm font-normal text-muted-foreground">
                              {game.expert ? 'Expert' : 'Standard'} ·{' '}
                              {game.players.length === 1 ? 'Solo' : `${game.players.length} heroes`}
                              {player?.deckName ? ` · ${player.deckName}` : ''}
                            </span>
                            <time
                              className="text-xs font-normal sm:hidden"
                              dateTime={game.playedOn}
                            >
                              {formatDate(game.playedOn)}
                            </time>
                          </span>
                          <time
                            className="hidden text-sm font-normal text-muted-foreground sm:block"
                            dateTime={game.playedOn}
                          >
                            {formatDate(game.playedOn)}
                          </time>
                          <ChevronDown aria-hidden className="size-4" />
                        </summary>
                        <GameDetails actions={actions} game={game} options={options} />
                      </details>
                    );
                  })}
                </div>
                {visible < matches.length && (
                  <Button onClick={() => setLimit(visible + 20)} variant="secondary">
                    Show more games
                  </Button>
                )}
              </section>
              <aside className="min-w-0 space-y-3">
                <h2 className="text-xl font-semibold">Performance</h2>
                <div className="space-y-4 rounded-2xl border bg-card p-4">
                  <label className="ob-field">
                    <span>Group by</span>
                    <select
                      className="ob-control"
                      onChange={(e) => {
                        const match = BREAKDOWNS.find((key) => key === e.target.value);
                        if (match) setBy(match);
                      }}
                      value={by}
                    >
                      {BREAKDOWNS.map((key) => (
                        <option key={key}>{key}</option>
                      ))}
                    </select>
                  </label>
                  <div className="max-h-96 divide-y overflow-y-auto text-sm tabular-nums">
                    {groups.map((row) => {
                      const { wins, losses, rate } = gameStats(row.games);
                      return (
                        <div className="flex items-center gap-3 py-3" key={row.id}>
                          <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">
                            {row.label}
                          </span>
                          <span>
                            {wins}W · {losses}L
                          </span>
                          <strong className="w-11 text-right">{rate}%</strong>
                        </div>
                      );
                    })}
                    {!groups.length && <p>No saved decks in these games.</p>}
                  </div>
                </div>
              </aside>
            </div>
          )}
        </>
      )}
    </div>
  );
}

const MONTH = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function formatDate(date: string) {
  return DATE.format(new Date(date));
}

function group(game: GameRecord, key: Breakdown) {
  const player = playerRecord(game);
  switch (key) {
    case 'Deck':
      return player?.deckId ? { id: player.deckId, label: player.deckName ?? 'Saved deck' } : null;
    case 'Hero':
      return player ? { id: player.heroCardId, label: player.heroName } : null;
    case 'Villain':
      return { id: game.villainSetCode, label: game.villainName };
    case 'Difficulty':
      return {
        id: game.expert ? 'expert' : 'standard',
        label: game.expert ? 'Expert' : 'Standard',
      };
    case 'Month':
      return {
        id: game.playedOn.slice(0, 7),
        label: MONTH.format(new Date(game.playedOn)),
      };
  }
}

function grouped(games: GameRecord[], key: Breakdown) {
  const groups = new Map<string, { games: GameRecord[]; id: string; label: string }>();
  for (const game of games) {
    const item = group(game, key);
    if (!item) continue;
    const row = groups.get(item.id) ?? { ...item, games: [] };
    row.games.push(game);
    groups.set(item.id, row);
  }
  return [...groups.values()];
}
