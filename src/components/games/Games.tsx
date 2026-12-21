import { ChevronDown, Plus, SlidersHorizontal, Trash2, Trophy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import EmptyState from '@/components/app/EmptyState';
import AspectChip from '@/components/cards/AspectChip';
import Campaigns, { CampaignProgress } from '@/components/games/Campaigns';
import GameLogger from '@/components/games/GameLogger';
import { consumeResult } from '@/components/games/preferences';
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
import { BREAKDOWNS, gameRematch, playerRecord } from '@/lib/games';

import type { ReactNode } from 'react';

import type { SavedResult } from '@/components/games/preferences';
import type { loadGames } from '@/lib/gameData';
import type {
  Breakdown,
  GameCard,
  GameFilters,
  GameHistory,
  GameItem,
  GameRecord,
} from '@/lib/games';

const DATE = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

function GameDetails({
  actions,
  campaign,
  game,
  viewer,
}: {
  actions: typeof gameActions;
  campaign: GameHistory['campaign'];
  game: GameItem;
  viewer: string;
}) {
  const [snapshot, setSnapshot] = useState<{ cards: GameCard[]; hero: string }>();
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const owned = game.players.filter((p) => p.deckId);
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
  return (
    <div className="space-y-3 pb-4 text-sm [overflow-wrap:anywhere]">
      {game.campaignId && (
        <p>
          Campaign:{' '}
          <a className="underline" href={`/games?campaign=${encodeURIComponent(game.campaignId)}`}>
            {game.campaignName}
          </a>
        </p>
      )}
      {game.sessionName && <p>Session: {game.sessionName}</p>}
      {game.moduleNames.length > 0 && <p>Encounter sets: {game.moduleNames.join(', ')}</p>}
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
        <GameLogger
          actions={actions}
          campaign={campaign?.next === game.villainSetCode ? campaign : null}
          rematch={gameRematch(game)}
          viewer={viewer}
        >
          <button className="mc-action" disabled={busy} type="button">
            Log rematch
          </button>
        </GameLogger>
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

function GameRow({
  children,
  game,
  initialOpen,
}: {
  children: ReactNode;
  game: GameItem;
  initialOpen: boolean;
}) {
  const [visited, setVisited] = useState(initialOpen);
  const player = playerRecord(game);
  return (
    <details
      className="mc-disclosure scroll-mt-24"
      id={`game-${game.id}`}
      onToggle={(e) => {
        if (e.currentTarget.open) setVisited(true);
      }}
      open={initialOpen}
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
          <time className="text-xs font-normal sm:hidden" dateTime={game.playedOn}>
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
      {visited && children}
    </details>
  );
}

export default function Games({
  actions = gameActions,
  campaignId,
  data,
  deckId,
  sessionCode,
  viewer,
}: {
  actions?: typeof gameActions;
  campaignId?: string | null;
  data: Awaited<ReturnType<typeof loadGames>>;
  deckId?: string | null;
  sessionCode?: string | null;
  viewer: string;
}) {
  const listing = 'campaigns' in data;
  const [page, setPage] = useState(listing ? null : data.history);
  const campaign = page?.campaign ?? null;
  const [saved, setSaved] = useState<SavedResult>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Error>();
  const [filters, setFilters] = useState<GameFilters>(page?.filters ?? {});
  const [expanded, setExpanded] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const existing = sessionCode ? page?.items.find((g) => g.sessionCode === sessionCode) : undefined;
  const preset =
    !listing && !campaign && !existing
      ? deckId
        ? `deck:${deckId}`
        : sessionCode
          ? `session:${sessionCode}`
          : undefined
      : undefined;
  const active = Object.values(filters).filter(Boolean).length;
  const stats = page?.totals;
  const total = stats ? stats.wins + stats.losses : 0;
  const logger = (
    <GameLogger actions={actions} campaign={campaign} preset={preset} viewer={viewer}>
      <Button>
        <Plus aria-hidden className="size-4" />
        {campaign ? 'Log attempt' : 'Log game'}
      </Button>
    </GameLogger>
  );
  useEffect(() => {
    const result = consumeResult(viewer);
    if (result && result.campaignId === (campaignId ?? undefined)) setSaved(result);
  }, [viewer, campaignId]);
  async function load(next: GameFilters, cursor?: string) {
    if (pending) return;
    setPending(true);
    setError(undefined);
    try {
      const result = await actions.history(campaign?.id, next, cursor);
      setPage(result);
      setFilters(next);
      if (cursor) requestAnimationFrame(() => heading.current?.focus());
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      setError(cause);
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Games</h1>
        {!listing && !campaign && logger}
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
      <div className="empty:sr-only" role="status">
        {saved && (
          <p className="ob-notice">
            {saved.won ? 'Win saved.' : 'Loss saved.'}
            {campaign &&
              !saved.won &&
              campaign.next === saved.villainSetCode &&
              ' Retry this scenario when ready.'}
            {campaign &&
              saved.won &&
              campaign.steps.some((s) => s.id === saved.villainSetCode && s.wins) &&
              (campaign.next ? ' Next scenario unlocked.' : ' Campaign complete.')}
          </p>
        )}
      </div>
      {campaign && (
        <CampaignProgress
          campaign={campaign}
          confirmed={saved?.won ? saved.villainSetCode : undefined}
        >
          {logger}
        </CampaignProgress>
      )}
      {existing && !active && (
        <p className="ob-notice" role="status">
          This session already has a result.{' '}
          <a className="underline" href={`#game-${existing.id}`}>
            View game
          </a>
        </p>
      )}
      {error && <LobbyError error={error} />}
      {listing ? (
        <Campaigns actions={actions} campaigns={data.campaigns} sets={data.sets} viewer={viewer} />
      ) : !active && !total && campaign ? (
        <p className="ob-notice">
          Log your first attempt here or start a multiplayer session. A win unlocks the next
          scenario.
        </p>
      ) : !active && !total ? (
        <EmptyState
          body="Log a win or loss with a hero, a saved deck or a completed session. Your record and matchups will appear here."
          icon={Trophy}
          title="No games yet"
        />
      ) : (
        page &&
        stats && (
          <>
            <div className="flex flex-col items-start justify-between gap-2 border-y py-3 sm:flex-row sm:flex-wrap sm:items-center">
              <div
                aria-live="polite"
                className="flex flex-wrap items-baseline gap-x-4 text-sm tabular-nums"
              >
                <strong className="text-2xl">
                  {stats.wins}W · {stats.losses}L
                </strong>
                <span>{stats.rate === null ? 'No matches' : `${stats.rate}% win rate`}</span>
                <span className="text-muted-foreground">
                  {total} {total === 1 ? 'game' : 'games'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {!!active && (
                  <button
                    className="mc-action"
                    disabled={pending}
                    onClick={() => void load({})}
                    type="button"
                  >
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
                        disabled={pending}
                        onChange={(e) => void load({ ...filters, [key]: e.target.value })}
                        value={filters[key] ?? ''}
                      >
                        <option value="">All</option>
                        {page.groups[key].map((row) => (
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
            {pending && <p role="status">Loading games…</p>}
            {!total ? (
              <p className="ob-notice">No games match those filters.</p>
            ) : (
              <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
                <Performance groups={page.groups} />
                <section className="min-w-0 space-y-3 lg:col-start-1 lg:row-start-1">
                  <h2 className="scroll-mt-24 text-xl font-semibold" ref={heading} tabIndex={-1}>
                    Game history
                  </h2>
                  <div className="divide-y rounded-2xl border bg-card px-4">
                    {page.items.map((game) => (
                      <GameRow game={game} initialOpen={game.id === existing?.id} key={game.id}>
                        <GameDetails
                          actions={actions}
                          campaign={campaign}
                          game={game}
                          viewer={viewer}
                        />
                      </GameRow>
                    ))}
                  </div>
                  {(page.previousCursor || page.nextCursor) && (
                    <nav
                      aria-label="Game history pages"
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <Button
                        disabled={pending || !page.previousCursor}
                        onClick={() => void load(filters, page.previousCursor ?? undefined)}
                        variant="secondary"
                      >
                        Newer
                      </Button>
                      <span className="text-sm tabular-nums" role="status">
                        {page.start + 1}–{page.start + page.items.length} of {total}
                      </span>
                      <Button
                        disabled={pending || !page.nextCursor}
                        onClick={() => void load(filters, page.nextCursor ?? undefined)}
                        variant="secondary"
                      >
                        Older
                      </Button>
                    </nav>
                  )}
                </section>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}

function Performance({ groups }: { groups: GameHistory['groups'] }) {
  const [performance, setPerformance] = useState(false);
  const [by, setBy] = useState<Breakdown>('Hero');
  const rows = groups[by].filter((group) => group.wins + group.losses > 0);
  return (
    <aside className="min-w-0 space-y-3 lg:col-start-2 lg:row-start-1">
      <h2 className="text-xl font-semibold">
        <span className="hidden lg:inline">Performance</span>
        <button
          aria-controls="performance"
          aria-expanded={performance}
          className="mc-action lg:hidden"
          onClick={() => setPerformance(!performance)}
          type="button"
        >
          Performance <ChevronDown aria-hidden className="size-4" />
        </button>
      </h2>
      <div
        className={`${performance ? '' : 'hidden lg:block'} space-y-4 rounded-2xl border bg-card p-4`}
        id="performance"
      >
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
          {rows.map((row) => {
            const { wins, losses } = row;
            const rate = Math.round((100 * wins) / (wins + losses));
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
          {!rows.length && <p>No saved decks in these games.</p>}
        </div>
      </div>
    </aside>
  );
}

function formatDate(date: string) {
  return DATE.format(new Date(date));
}
