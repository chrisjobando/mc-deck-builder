import { ChevronRight, Plus, UsersRound } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

import EmptyState from '@/components/app/EmptyState';
import LobbyForm, { LobbyError } from '@/components/sessions/LobbyForm';
import { joinLobby, seatAction } from '@/components/sessions/requests';
import { Button } from '@/components/ui/button';
import { Dialog, DialogTrigger } from '@/components/ui/dialog';
import { ApiError } from '@/lib/clientFetch';
import { inviteCode, MAX_PLAYERS, STATUS_LABEL } from '@/lib/sessionConstants';

import type { FormEvent } from 'react';

import type { PreparedSeat, saveLobby } from '@/components/sessions/requests';
import type { Campaign } from '@/lib/campaigns';
import type { EncounterSet, SessionSummary } from '@/lib/lobby';

type Props = {
  campaignId?: string | null;
  campaigns: Campaign[];
  initialCode: string;
  onJoin?: typeof joinLobby;
  onSave?: typeof saveLobby;
  sessions: SessionSummary[];
  sets: EncounterSet[];
  userId: string;
};

export default function Sessions({
  campaignId,
  campaigns,
  initialCode,
  onJoin = joinLobby,
  onSave,
  sessions,
  sets,
  userId,
}: Props) {
  const campaign = campaigns.find((c) => c.id === campaignId);
  const [setupOpened, setSetupOpened] = useState(!!campaign);
  const [code, setCode] = useState(initialCode);
  const [seats, setSeats] = useState<PreparedSeat[]>([]);
  const pending = seats.find((s) => s.pending);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [query, setQuery] = useState('');
  const searchField = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState('');
  const rooms = useMemo(() => {
    const villains = new Map(sets.map((s) => [s.setCode, s.setName]));
    return sessions
      .map((room) => ({
        ...room,
        villain: room.villainSetCode
          ? (villains.get(room.villainSetCode) ?? room.villainSetCode)
          : 'No villain selected',
      }))
      .sort((a, b) => Number(a.status === 'completed') - Number(b.status === 'completed'));
  }, [sessions, sets]);
  const search = query.trim().toLowerCase();
  const matches = rooms.filter(
    (room) =>
      (!stage || room.status === stage) &&
      `${room.name} ${room.inviteCode} ${room.villain}`.toLowerCase().includes(search)
  );
  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const normalized = inviteCode(code);
    if (!normalized) {
      setError(new Error('Use six characters: 0–9 and A–F.'));
      return;
    }
    setBusy(true);
    setError(null);
    const request = new FormData(event.currentTarget).get('seat');
    try {
      if (typeof request === 'string' && !pending) {
        const chosen = seats.find((s) => s.id === request);
        if (!chosen) throw new Error('Check the invite code and choose a seat again.');
        await seatAction(normalized, { action: 'request', heroId: chosen.heroId, seatId: request });
        setSeats(seats.map((s) => ({ ...s, pending: s.id === request })));
        setBusy(false);
        return;
      }
      const joined = await onJoin(normalized);
      if (Array.isArray(joined)) {
        setSeats(joined);
        if (pending && !joined.some((s) => s.pending))
          setError(
            new Error(
              'The host did not approve this request. Choose another seat or contact the host.'
            )
          );
        setBusy(false);
        return;
      }
      location.assign(`/sessions/${joined}`);
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      setBusy(false);
      if (!(cause instanceof ApiError && cause.status === 401)) setSeats([]);
      setError(cause);
    }
  }
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Multiplayer</h1>
        <Dialog defaultOpen={!!campaign}>
          <DialogTrigger asChild>
            <Button onClick={() => setSetupOpened(true)}>
              <Plus aria-hidden className="size-4" /> New session
            </Button>
          </DialogTrigger>
          {setupOpened && (
            <LobbyForm
              campaign={campaign}
              campaigns={campaigns}
              onSave={onSave}
              sets={sets}
              userId={userId}
            />
          )}
        </Dialog>
      </header>
      {campaignId && !campaign && (
        <p className="ob-notice" role="alert">
          This campaign is complete or unavailable.
        </p>
      )}
      <form className="ob-surface space-y-3 p-4 sm:p-5" onSubmit={join}>
        <h2 className="text-xl font-semibold">Join a session</h2>
        <div className="flex flex-wrap gap-3">
          <input
            aria-label="Invite code"
            autoCapitalize="characters"
            autoComplete="off"
            className="ob-control min-w-0 flex-1 basis-36 font-mono uppercase tracking-widest placeholder:font-sans placeholder:normal-case placeholder:tracking-normal"
            disabled={busy}
            name="code"
            onChange={(e) => {
              setCode(e.target.value);
              setSeats([]);
              setError(null);
            }}
            placeholder="Invite code"
            required
            spellCheck={false}
            value={code}
          />
          {(!seats.length || pending) && (
            <Button disabled={busy || !code.trim()} type="submit" variant="secondary">
              {busy ? 'Checking…' : pending ? 'Check approval' : 'Join'}
            </Button>
          )}
        </div>
        {pending ? (
          <p className="ob-notice" role="status">
            Waiting for the host to approve {pending.name} · {pending.hero}. Check approval to
            enter.
          </p>
        ) : (
          !!seats.length && (
            <fieldset className="space-y-3" disabled={busy}>
              <legend className="font-semibold">Request a prepared seat</legend>
              <p className="text-sm text-muted-foreground">
                After host approval, you control a private copy of the main deck.
              </p>
              {seats.map((seat) => (
                <label className="ob-choice min-h-11" key={seat.id}>
                  <input name="seat" required type="radio" value={seat.id} />
                  <span className="[overflow-wrap:anywhere]">
                    {seat.name} · {seat.hero}
                  </span>
                </label>
              ))}
              <Button type="submit">{busy ? 'Requesting…' : 'Request seat'}</Button>
            </fieldset>
          )
        )}
        <p className="text-sm text-muted-foreground">
          Enter the host’s six-character code. Players can see your display name, avatar and shared
          products.
        </p>
        {error && <LobbyError error={error} />}
      </form>
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-3">
          <h2 className="text-xl font-semibold">My sessions</h2>
          {!!sessions.length && (
            <span className="text-sm text-muted-foreground tabular-nums" role="status">
              {matches.length} of {sessions.length}
            </span>
          )}
          {(query || stage) && (
            <button
              className="mc-action ml-auto"
              onClick={() => {
                setQuery('');
                setStage('');
                searchField.current?.focus();
              }}
              type="button"
            >
              Reset filters
            </button>
          )}
        </div>
        {!!sessions.length && (
          <div className="flex flex-wrap gap-2">
            <input
              aria-label="Search sessions by name, code or villain"
              className="ob-control min-w-0 flex-1 basis-52"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name, code or villain"
              ref={searchField}
              type="search"
              value={query}
            />
            <select
              aria-label="Session stage"
              className="ob-control w-auto grow sm:grow-0"
              onChange={(event) => setStage(event.target.value)}
              value={stage}
            >
              <option value="">All stages</option>
              {Object.entries(STATUS_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        )}
        {!sessions.length ? (
          <EmptyState
            body="Start a game night or join one with an invite code. Your sessions will appear here."
            icon={UsersRound}
            title="No sessions yet"
          />
        ) : !matches.length ? (
          <p className="text-sm text-muted-foreground">
            No matching sessions. Try another name or stage.
          </p>
        ) : (
          <ul className="divide-y rounded-2xl border bg-card">
            {matches.map((room) => (
              <li key={room.inviteCode}>
                <a
                  className="group flex items-center gap-3 rounded-lg p-4 hover:bg-muted sm:p-5"
                  href={`/sessions/${room.inviteCode}`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-lg group-hover:text-ring [overflow-wrap:anywhere]">
                        {room.name}
                      </strong>
                      {room.hostId === userId && <span className="mc-badge">Host</span>}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {STATUS_LABEL[room.status]} · {room.villain}
                    </p>
                  </div>
                  <span className="flex items-center gap-1 text-sm font-semibold tabular-nums">
                    <UsersRound aria-hidden className="size-4" />
                    {room._count.participants}/{MAX_PLAYERS}
                  </span>
                  <ChevronRight aria-hidden className="size-5 text-ring" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
