import {
  ArrowLeft,
  ChevronDown,
  Copy,
  Crown,
  Link2,
  Pencil,
  RefreshCw,
  UserRoundPlus,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import LobbyForm, { LobbyError } from '@/components/sessions/LobbyForm';
import { readLobby } from '@/components/sessions/requests';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { ApiError } from '@/lib/clientFetch';
import { ALL_PACKS } from '@/lib/packs';
import { initials } from '@/lib/profile';
import { EVENTS, getPusherClient, sessionChannel } from '@/lib/pusherClient';
import { COLLECTION_MODES, MAX_PLAYERS, STATUS_LABEL } from '@/lib/sessionConstants';

import type { saveLobby } from '@/components/sessions/requests';
import type { EncounterSet } from '@/lib/lobby';
import type { LobbySnapshot } from '@/lib/sessions';

function Invite({ code }: { code: string }) {
  const [copied, setCopied] = useState('');
  const [manual, setManual] = useState('');
  async function copy(link: boolean) {
    const value = link ? new URL(`/sessions/${code}`, location.origin).href : code;
    setCopied('');
    setManual('');
    try {
      await navigator.clipboard.writeText(value);
      setCopied(link ? 'Invite link copied' : 'Code copied');
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      setManual(value);
    }
  }
  return (
    <div className="mt-4 border-t pt-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="text-sm font-semibold text-muted-foreground">Invite code</span>
        <button
          aria-label={`Copy invite code ${code}`}
          className="flex min-h-11 items-center gap-2 font-mono text-2xl font-bold tracking-widest text-ring"
          onClick={() => void copy(false)}
          type="button"
        >
          {code} <Copy aria-hidden className="size-4" />
        </button>
        <Button className="sm:ml-auto" onClick={() => void copy(true)} variant="secondary">
          <Link2 aria-hidden className="size-4" />
          Copy invite link
        </Button>
      </div>
      <span className="text-sm text-(--ob-success)" role="status">
        {copied}
      </span>
      {manual && (
        <label className="ob-field">
          Copy manually
          <input
            className="ob-control"
            onFocus={(e) => e.target.select()}
            readOnly
            value={manual}
          />
        </label>
      )}
    </div>
  );
}

export default function Lobby({ initial, onRead = readLobby, onSave, sets, userId }: Props) {
  const [session, setSession] = useState(initial);
  const [error, setError] = useState<Error | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const current = useRef<AbortController | null>(null);
  const code = initial.inviteCode;
  const refresh = useCallback(
    async (manual = false) => {
      current.current?.abort();
      const controller = new AbortController();
      current.current = controller;
      if (manual) setRefreshing(true);
      try {
        const next = await onRead(code, controller.signal);
        if (!controller.signal.aborted) {
          setSession(next);
          setError(null);
        }
      } catch (cause) {
        if (controller.signal.aborted) return;
        if (!(cause instanceof Error)) throw cause;
        setError(cause);
      } finally {
        if (!controller.signal.aborted) setRefreshing(false);
      }
    },
    [code, onRead]
  );
  useEffect(() => {
    const client = getPusherClient();
    const channel = client?.subscribe(sessionChannel(code));
    const update = () => {
      if (!document.hidden) void refresh();
    };
    for (const event of Object.values(EVENTS)) channel?.bind(event, update);
    channel?.bind('pusher:subscription_succeeded', update);
    const timer = window.setInterval(update, client ? 30000 : 10000);
    window.addEventListener('pageshow', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      current.current?.abort();
      window.clearInterval(timer);
      window.removeEventListener('pageshow', update);
      document.removeEventListener('visibilitychange', update);
      channel?.unbind_all();
      client?.unsubscribe(sessionChannel(code));
    };
  }, [code, refresh]);
  const owner = session.participants.find((p) => p.userId === session.collectionOwnerId);
  const count = session.participants.length;
  const full = count >= MAX_PLAYERS;
  const accepting = session.status === 'draft' || session.status === 'drafting';
  const setTitle = (value: string) => sets.find((s) => s.setCode === value)?.setName ?? value;
  const products = ALL_PACKS.filter((pack) => session.productCounts[pack.code]);
  const mode = COLLECTION_MODES[session.collectionMode];
  const unavailable = error instanceof ApiError && [401, 403, 404].includes(error.status);
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-center justify-between gap-2">
        <a className="mc-action" href="/sessions">
          <ArrowLeft aria-hidden className="size-4" />
          Multiplayer
        </a>
        <button
          className="mc-action"
          disabled={refreshing}
          onClick={() => void refresh(true)}
          type="button"
        >
          <RefreshCw aria-hidden className="size-4" />
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      {error && <LobbyError error={error} />}
      {!unavailable && (
        <>
          <header className="ob-surface mc-panel p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="mc-badge">{STATUS_LABEL[session.status]}</span>
              {session.hostId === userId && session.status === 'draft' && (
                <Dialog>
                  <DialogTrigger className="mc-action">
                    <Pencil aria-hidden className="size-4" />
                    Edit setup
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-lg">
                    <DialogTitle>Edit setup</DialogTitle>
                    <DialogDescription>Changes apply to everyone in the lobby.</DialogDescription>
                    <LobbyForm initial={session} onSave={onSave} sets={sets} userId={userId} />
                  </DialogContent>
                </Dialog>
              )}
            </div>
            <h1 className="mt-2 text-3xl font-bold tracking-tight [overflow-wrap:anywhere] sm:text-4xl">
              {session.name}
            </h1>
            {accepting && !full ? (
              <Invite code={code} />
            ) : (
              <p className="mt-3 text-muted-foreground">
                {full ? 'All four seats are taken.' : 'This session is closed to new players.'}
              </p>
            )}
          </header>
          <div className="grid items-start gap-5 md:grid-cols-2">
            <section
              aria-live="polite"
              className="min-w-0 divide-y rounded-2xl border bg-card px-5"
            >
              <h2 className="flex justify-between py-4 text-xl font-semibold">
                Players{' '}
                <span className="tabular-nums text-muted-foreground">
                  {count} / {MAX_PLAYERS}
                </span>
              </h2>
              {session.participants.map((player) => (
                <div className="flex min-h-16 items-center gap-3 py-2" key={player.id}>
                  <Avatar className="size-10">
                    {player.userImage && <AvatarImage alt="" src={player.userImage} />}
                    <AvatarFallback>{initials(player.userName)}</AvatarFallback>
                  </Avatar>
                  <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">
                    {player.userName || 'Player'}
                    {player.userId === userId && (
                      <span className="font-normal text-muted-foreground"> (you)</span>
                    )}
                  </span>
                  {player.userId === session.hostId && (
                    <span className="flex items-center gap-1 text-sm font-semibold text-ring">
                      <Crown aria-hidden className="size-4" />
                      Host
                    </span>
                  )}
                </div>
              ))}
              {accepting && !full && (
                <p className="flex items-center gap-3 py-4 text-sm text-muted-foreground">
                  <UserRoundPlus aria-hidden className="size-5" />
                  {MAX_PLAYERS - count} {MAX_PLAYERS - count === 1 ? 'seat' : 'seats'} available
                </p>
              )}
            </section>
            <div className="min-w-0 divide-y rounded-2xl border bg-card px-5">
              <section className="space-y-2 py-4">
                <h2 className="text-xl font-semibold">Scenario</h2>
                <p className="font-medium">
                  {session.villainSetCode
                    ? setTitle(session.villainSetCode)
                    : 'No villain selected'}
                </p>
                <p className="text-sm text-muted-foreground">
                  {session.modularSetCodes.length
                    ? `Modular sets: ${session.modularSetCodes.map(setTitle).join(', ')}`
                    : 'No modular sets selected'}
                </p>
              </section>
              <section className="space-y-2 py-4">
                <h2 className="text-xl font-semibold">Shared collection</h2>
                <p className="font-medium">
                  {mode.label}
                  {owner && ` · ${owner.userName || 'Player'}`}
                </p>
                <p className="text-sm text-muted-foreground">
                  {mode.detail} Players without tracking contribute only the Core Set.
                </p>
                <details className="mc-disclosure">
                  <summary>
                    <span className="flex-1">
                      {products.length} distinct {products.length === 1 ? 'product' : 'products'}
                    </span>
                    <ChevronDown aria-hidden className="size-4" />
                  </summary>
                  <ul className="max-h-64 divide-y overflow-y-auto text-sm">
                    {products.map((pack) => (
                      <li className="flex justify-between gap-2 py-2" key={pack.code}>
                        <span>{pack.name}</span>
                        <strong>×{session.productCounts[pack.code]}</strong>
                      </li>
                    ))}
                  </ul>
                </details>
                <a className="mc-action" href="/collection">
                  My collection
                </a>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

type Props = {
  initial: LobbySnapshot;
  onRead?: typeof readLobby;
  onSave?: typeof saveLobby;
  sets: EncounterSet[];
  userId: string;
};
