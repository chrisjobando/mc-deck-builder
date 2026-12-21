import { ChevronRight, Lock, Search, ShieldAlert } from 'lucide-react';
import { useState } from 'react';

import AspectMark from '@/components/cards/AspectMark';
import { LobbyError } from '@/components/sessions/LobbyForm';
import { draftAction } from '@/components/sessions/requests';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { getAvailableAspects, getMaxAspects } from '@/lib/deckRules';
import { claimedBy, draftHeroName, pickError } from '@/lib/heroDraft';
import { heroSearchKey } from '@/lib/heroForms';
import { sessionBuildUrl } from '@/lib/sessionConstants';
import { cn } from '@/lib/utils';

import type { Aspect } from '@/lib/db';
import type { DraftHero } from '@/lib/heroDraft';
import type { LobbySnapshot } from '@/lib/sessions';

function HeroPicker({
  heroes,
  playerId,
  session,
  disabled,
  onPick,
}: Pick<Props, 'heroes' | 'session'> & {
  disabled: boolean;
  onPick: (id: string) => void;
  playerId: string;
}) {
  const [query, setQuery] = useState('');
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [open, setOpen] = useState(false);
  const search = heroSearchKey(query);
  const matches = heroes.filter(
    (hero) =>
      (!ownedOnly || (hero.packCode && session.productCounts[hero.packCode])) &&
      [hero.name, ...hero.aliases].some((name) => heroSearchKey(name).includes(search))
  );
  const current = session.participants.find((p) => p.userId === playerId)?.heroCardId;
  return (
    <Dialog
      onOpenChange={(next) => {
        setOpen(next);
        setQuery('');
      }}
      open={open}
    >
      <DialogTrigger asChild>
        <Button disabled={disabled} variant={current ? 'secondary' : 'primary'}>
          {current ? 'Change hero' : 'Choose hero'}
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[90dvh] flex-col gap-3 sm:max-w-2xl">
        <DialogTitle>Choose your hero</DialogTitle>
        <DialogDescription>
          Teammates see your pick right away. Only locking in reserves it.
        </DialogDescription>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <label className="relative min-w-0 flex-1 basis-56">
            <Search
              aria-hidden
              className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              aria-label="Search heroes"
              className="ob-control pl-10"
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Hero or alter-ego"
              type="search"
              value={query}
            />
          </label>
          <label className="ob-choice">
            <input
              checked={ownedOnly}
              onChange={(e) => setOwnedOnly(e.target.checked)}
              role="switch"
              type="checkbox"
            />
            Shared collection only
          </label>
        </div>
        <div className="grid min-h-32 gap-2 overflow-y-auto overscroll-contain p-1 sm:grid-cols-2">
          {matches.map((hero) => {
            const taken = claimedBy(session.participants, playerId, hero.id);
            const other =
              taken ??
              session.participants.find((p) => p.userId !== playerId && p.heroCardId === hero.id);
            const owned = hero.packCode && session.productCounts[hero.packCode];
            return (
              <button
                aria-pressed={hero.id === current}
                className={cn(
                  'flex min-h-20 min-w-0 items-center gap-3 rounded-lg border p-2 text-left enabled:hover:bg-muted disabled:opacity-60',
                  hero.id === current && 'border-ring bg-secondary'
                )}
                disabled={!!taken || disabled}
                key={hero.id}
                onClick={() => {
                  setOpen(false);
                  setQuery('');
                  if (current !== hero.id) onPick(hero.id);
                }}
                type="button"
              >
                {hero.imageUrl && (
                  <img
                    alt=""
                    className="h-16 w-12 shrink-0 rounded-md object-cover"
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.hidden = true;
                    }}
                    src={hero.imageUrl}
                  />
                )}
                <span className="min-w-0 space-y-0.5 [overflow-wrap:anywhere]">
                  <strong className="block">{hero.name}</strong>
                  <span className="block text-xs text-muted-foreground">
                    {hero.aliases[0] ?? hero.packName}
                  </span>
                  {other && (
                    <span className="block text-xs font-semibold text-ring">
                      {taken ? 'Locked' : 'Picked'} by {other.userName || 'teammate'}
                    </span>
                  )}
                  {!owned && (
                    <span className="block text-xs text-muted-foreground">Outside collection</span>
                  )}
                </span>
              </button>
            );
          })}
          {!matches.length && (
            <p
              className="col-span-full self-center text-center text-sm text-muted-foreground"
              role="status"
            >
              No matches. Try another name or show all heroes.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function HeroDraft({
  heroes,
  onAction = draftAction,
  refresh,
  session,
  userId,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const host = session.hostId === userId;
  const [selected, setSelected] = useState(userId);
  const seats = session.participants.filter((p) => p.userId === userId || (host && p.managed));
  const playerId =
    session.status === 'drafting' && seats.some((p) => p.userId === selected) ? selected : userId;
  const player = seats.find((p) => p.userId === playerId);
  const hero = heroes.find((item) => item.id === player?.heroCardId);
  const products = new Set(Object.keys(session.productCounts));
  const aspects = player?.aspects ?? [];
  const limit = getMaxAspects(hero ?? null);
  const available = getAvailableAspects(products);
  const invalidAspect = aspects.some((aspect) => !available.includes(aspect));
  const claimed = hero && claimedBy(session.participants, playerId, hero.id);
  const outside = hero && !(hero.packCode && products.has(hero.packCode));
  const ready = !!hero && !claimed && !pickError(hero, aspects, true, products);
  const locked = session.participants.filter((p) => p.isLocked).length;

  async function change(action: Parameters<typeof draftAction>[1]) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onAction(
        session.inviteCode,
        action,
        player?.managed && !('status' in action) ? player.id : undefined
      );
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      setError(cause);
    } finally {
      await refresh();
      setBusy(false);
    }
  }
  function toggle(aspect: Aspect) {
    if (!hero) return;
    const next = aspects.includes(aspect)
      ? aspects.filter((a) => a !== aspect)
      : limit === 1
        ? [aspect]
        : [...aspects, aspect];
    void change({ heroCardId: hero.id, aspects: next });
  }
  if (session.status === 'building' || session.status === 'completed') {
    const complete = session.status === 'completed';
    const legal = session.progress.filter((p) => p.legal).length;
    const unfinished = session.participants.filter(
      (p) => !session.progress.some((entry) => entry.userId === p.userId && entry.legal)
    );
    const next = seats.find((p) => p.isLocked && unfinished.includes(p));
    const request = host && seats.find((p) => p.managed && p.request);
    const buildUrl = sessionBuildUrl(session.inviteCode);
    return (
      <section className="space-y-3 rounded-2xl border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold" role="status">
            {complete
              ? 'Session complete'
              : `${legal} of ${session.participants.length} decks legal`}
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            {host && (
              <Button
                disabled={busy || (!complete && legal !== session.participants.length)}
                onClick={() => void change({ status: complete ? 'building' : 'completed' })}
                variant="secondary"
              >
                {complete ? 'Reopen building' : 'Complete session'}
              </Button>
            )}
            {!complete && player?.isLocked && (
              <a className="ob-button" href={buildUrl}>
                {player.deckId ? 'Continue building' : 'Build my deck'}
              </a>
            )}
            {complete && (host || session.hasResult) && (
              <a className="ob-button" href={`/games?session=${session.inviteCode}`}>
                {session.hasResult ? 'View game result' : 'Log game'}
              </a>
            )}
            {complete && player?.deckId && (
              <a
                className="ob-button"
                data-variant="secondary"
                href={`/decks/${encodeURIComponent(player.deckId)}`}
              >
                View my deck
              </a>
            )}
          </div>
        </div>
        {complete ? (
          !host &&
          !session.hasResult && (
            <p className="text-sm text-muted-foreground">The host can log the game result.</p>
          )
        ) : (
          <>
            <p className="text-sm font-medium [overflow-wrap:anywhere]" role="status">
              {request ? (
                <>Review the handoff request for {request.userName} in the team lineup.</>
              ) : next?.managed ? (
                <a className="mc-action" href={sessionBuildUrl(session.inviteCode, next.id)}>
                  Finish {next.userName}’s deck
                </a>
              ) : next ? (
                'Finish your deck and save it to the team.'
              ) : unfinished.length ? (
                `Waiting for legal decks from ${unfinished.map((p) => p.userName || 'a teammate').join(', ')}.`
              ) : host ? (
                'All decks are legal. You can complete the session.'
              ) : (
                'All decks are legal. The host can complete the session.'
              )}
            </p>
            <p className="text-sm text-muted-foreground">
              Decks autosave. Sideboards and notes stay private.{' '}
              {session.conflicts.length
                ? 'Even legal decks can need the same physical copy. Shared card warnings don’t block completion.'
                : 'No shared-copy or unique-card warnings for the current lineup.'}
            </p>
          </>
        )}
        {!complete && !!session.conflicts.length && (
          <details className="mc-disclosure border-t text-sm">
            <summary>
              <ShieldAlert aria-hidden className="size-4 shrink-0" />
              <span className="flex-1">Shared card warnings ({session.conflicts.length})</span>
              <ChevronRight aria-hidden className="size-4" />
            </summary>
            {player?.isLocked && (
              <a className="mc-action" href={`${buildUrl}&teamPlan=1`}>
                Review my team plan
              </a>
            )}
            <ul className="list-disc space-y-1 pl-4 [overflow-wrap:anywhere]">
              {session.conflicts.map((message, i) => (
                <li key={i}>{message}</li>
              ))}
            </ul>
          </details>
        )}
        {error && <LobbyError error={error} />}
      </section>
    );
  }
  if (session.status === 'draft')
    return (
      <div className="space-y-3">
        {error && <LobbyError error={error} />}
        {host ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={busy} onClick={() => void change({ status: 'drafting' })}>
              {busy ? 'Starting…' : 'Start draft'}
              <ChevronRight aria-hidden className="size-4" />
            </Button>
            <p className="text-sm text-muted-foreground">
              Start the draft when you’re ready to choose heroes.
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground" role="status">
            Waiting for the host to start the draft.
          </p>
        )}
      </div>
    );
  if (!player) return null;
  const nextPick = seats.find((seat) => !seat.isLocked);
  const waiting = session.participants.filter((p) => !p.isLocked);
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">
          {seats.length > 1 ? 'Choose a lineup' : 'Your pick'}
        </h2>
        <span className="text-sm font-medium text-muted-foreground tabular-nums" role="status">
          {locked} of {session.participants.length} locked in
        </span>
      </div>
      {seats.length > 1 && (
        <label className="ob-field">
          <span>Picking for</span>
          <select
            className="ob-control"
            disabled={busy}
            onChange={(e) => {
              setSelected(e.target.value);
              setError(null);
            }}
            value={playerId}
          >
            {seats.map((seat) => (
              <option key={seat.id} value={seat.userId}>
                {seat.managed ? seat.userName : 'You'} · {seat.heroName ?? 'Choose hero'}
                {seat.isLocked ? ' (locked)' : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="flex flex-wrap items-center gap-4">
        {hero?.imageUrl && (
          <img
            alt=""
            className="h-24 w-[4.3rem] rounded-lg object-cover"
            onError={(e) => {
              e.currentTarget.hidden = true;
            }}
            src={hero.imageUrl}
          />
        )}
        <div className="min-w-0 flex-1 basis-36 [overflow-wrap:anywhere]">
          <h3 className="text-lg font-semibold">
            {draftHeroName(heroes, player.heroCardId) ?? 'Choose a hero to get started'}
          </h3>
          <p className="text-sm text-muted-foreground">
            {hero
              ? hero.packName
              : 'Pick at the same time as your teammates. The first player to lock in claims the hero.'}
          </p>
          {outside && !claimed && (
            <p className="mt-1 flex items-center gap-1 text-sm font-medium">
              <ShieldAlert aria-hidden className="size-4 shrink-0" />
              Outside the shared collection.{!player.isLocked && ' You can still pick this hero.'}
            </p>
          )}
        </div>
        {!player.isLocked && (
          <HeroPicker
            disabled={busy}
            heroes={heroes}
            onPick={(id) => void change({ heroCardId: id, aspects: [] })}
            playerId={playerId}
            session={session}
          />
        )}
      </div>
      {claimed && (
        <p className="ob-notice" data-kind="warning" role="alert">
          {claimed.userName || 'A teammate'} locked in {hero?.name} first. Choose another hero.
        </p>
      )}
      {hero && !claimed && !player.isLocked && (
        <>
          <fieldset className="space-y-2" disabled={busy}>
            <legend className="text-sm font-semibold">
              Choose {limit === 1 ? 'an aspect' : `${limit} aspects`} · Basic included
            </legend>
            <div className="flex flex-wrap gap-2">
              {[...new Set([...available, ...aspects])].map((aspect) => (
                <Button
                  aria-pressed={aspects.includes(aspect)}
                  className="gap-2 px-3 text-sm"
                  disabled={limit > 1 && !aspects.includes(aspect) && aspects.length >= limit}
                  key={aspect}
                  onClick={() => toggle(aspect)}
                  variant="secondary"
                >
                  <AspectMark aspect={aspect} />
                  {aspect}
                </Button>
              ))}
            </div>
            {invalidAspect && (
              <p className="text-sm text-destructive" role="alert">
                An aspect is no longer available. Deselect it to continue.
              </p>
            )}
          </fieldset>
          <Dialog key={`${hero.id}:${aspects.join(',')}`}>
            <DialogTrigger asChild>
              <Button disabled={!ready || busy}>
                <Lock aria-hidden className="size-4" />
                {busy ? 'Updating…' : 'Lock in'}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogTitle>Lock in {draftHeroName(heroes, hero.id)}?</DialogTitle>
              <DialogDescription>
                {aspects.join(' / ')} · Your pick stays reserved until you confirm a change while
                building.
              </DialogDescription>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="secondary">Keep choosing</Button>
                </DialogClose>
                <DialogClose asChild>
                  <Button
                    disabled={busy || !ready}
                    onClick={() => void change({ heroCardId: hero.id, aspects, isLocked: true })}
                  >
                    Confirm lock
                  </Button>
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
      {player.isLocked && (
        <>
          <p className="flex items-center gap-2 font-semibold text-(--ob-success)">
            <Lock aria-hidden className="size-4" />
            Locked in · {aspects.join(' / ')}
          </p>
          {nextPick ? (
            <button
              className="mc-action [overflow-wrap:anywhere]"
              disabled={busy}
              onClick={() => {
                setSelected(nextPick.userId);
                setError(null);
              }}
              type="button"
            >
              {nextPick.managed ? `Pick for ${nextPick.userName}` : 'Make my pick'}
            </button>
          ) : (
            <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]" role="status">
              {waiting.length
                ? `Waiting for ${waiting.map((p) => p.userName || 'a teammate').join(', ')} to lock in.`
                : host
                  ? 'All picks are locked. You can start building.'
                  : 'Waiting for the host to start building.'}
            </p>
          )}
        </>
      )}
      {error && <LobbyError error={error} />}
      {host && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <button
            className="mc-action"
            disabled={busy}
            onClick={() => void change({ status: 'draft' })}
            type="button"
          >
            Return to lobby
          </button>
          <Button
            disabled={busy || locked !== session.participants.length}
            onClick={() => void change({ status: 'building' })}
          >
            Start building
            <ChevronRight aria-hidden className="size-4" />
          </Button>
        </div>
      )}
    </section>
  );
}

type Props = {
  heroes: DraftHero[];
  onAction?: typeof draftAction;
  refresh: () => Promise<void>;
  session: LobbySnapshot;
  userId: string;
};
