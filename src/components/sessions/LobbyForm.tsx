import { ChevronDown, Search, X } from 'lucide-react';
import { useState } from 'react';

import ErrorAlert from '@/components/app/ErrorAlert';
import { saveLobby } from '@/components/sessions/requests';
import { Button } from '@/components/ui/button';
import { ApiError, signInWithReturn } from '@/lib/clientFetch';
import { isMode } from '@/lib/lobby';
import { COLLECTION_MODES } from '@/lib/sessionConstants';

import type { FormEvent } from 'react';

import type { CollectionMode } from '@/lib/db';
import type { EncounterSet } from '@/lib/lobby';
import type { LobbySnapshot } from '@/lib/sessions';

export function LobbyError({ error }: { error: Error }) {
  return (
    <ErrorAlert
      description={
        error instanceof ApiError &&
        error.status === 401 && (
          <a className="underline" href={signInWithReturn(location.pathname + location.search)}>
            Sign in
          </a>
        )
      }
      title={error.message}
    />
  );
}

export default function LobbyForm({
  initial,
  onSave = saveLobby,
  sets,
  userId,
}: {
  initial?: LobbySnapshot;
  onSave?: typeof saveLobby;
  sets: EncounterSet[];
  userId: string;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [mode, setMode] = useState<CollectionMode>(initial?.collectionMode ?? 'combined');
  const [owner, setOwner] = useState(initial?.collectionOwnerId ?? userId);
  const [villain, setVillain] = useState(initial?.villainSetCode ?? '');
  const [modules, setModules] = useState(initial?.modularSetCodes ?? []);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const matches = sets.filter(
    (s) =>
      s.setType === 'modular' &&
      `${s.setName} ${s.packName ?? ''}`.toLowerCase().includes(query.toLowerCase().trim())
  );
  function remove(code: string) {
    setModules((current) => current.filter((item) => item !== code));
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const code = await onSave(
        {
          name: name.trim(),
          collectionMode: mode,
          collectionOwnerId: mode === 'single' ? owner : null,
          villainSetCode: villain || null,
          modularSetCodes: modules,
        },
        initial?.inviteCode
      );
      location.assign(`/sessions/${code}`);
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      setError(cause);
      setBusy(false);
    }
  }
  return (
    <form className="space-y-4" onSubmit={submit}>
      <fieldset className="min-w-0 space-y-4" disabled={busy}>
        <legend className="sr-only">Session settings</legend>
        <label className="ob-field">
          <span className="text-sm font-semibold">Session name</span>
          <input
            className="ob-control"
            maxLength={80}
            name="name"
            onChange={(event) => setName(event.target.value)}
            placeholder="Friday game night"
            required
            value={name}
          />
        </label>
        <fieldset className="space-y-1">
          <legend className="mb-1 font-semibold">Shared collection</legend>
          {Object.keys(COLLECTION_MODES)
            .filter(isMode)
            .map((key) => (
              <label className="ob-choice flex min-h-12 w-full gap-3" key={key}>
                <input
                  aria-label={COLLECTION_MODES[key].label}
                  checked={mode === key}
                  name="collectionMode"
                  onChange={() => setMode(key)}
                  type="radio"
                  value={key}
                />
                <span>
                  <strong className="block">{COLLECTION_MODES[key].label}</strong>
                  <span className="block text-sm font-normal text-muted-foreground">
                    {COLLECTION_MODES[key].detail}
                  </span>
                </span>
              </label>
            ))}
        </fieldset>
        {mode === 'single' &&
          (initial ? (
            <label className="ob-field">
              <span className="text-sm font-semibold">Collection owner</span>
              <select
                className="ob-control"
                onChange={(event) => setOwner(event.target.value)}
                value={owner}
              >
                {initial.participants.map((p) => (
                  <option key={p.id} value={p.userId}>
                    {p.userName || 'Player'}
                    {p.userId === userId ? ' (you)' : ''}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="text-sm text-muted-foreground">
              Starts with your collection. You can choose another player after they join.
            </p>
          ))}
        <label className="ob-field">
          <span className="text-sm font-semibold">Villain</span>
          <select
            className="ob-control"
            onChange={(event) => setVillain(event.target.value)}
            value={villain}
          >
            <option value="">Choose later</option>
            {sets
              .filter((s) => s.setType === 'villain')
              .map((s) => (
                <option key={s.setCode} value={s.setCode}>
                  {s.setName} · {s.packName}
                </option>
              ))}
          </select>
        </label>
        <details className="mc-disclosure border-y">
          <summary>
            <span className="flex-1">Modular sets ({modules.length})</span>
            <ChevronDown aria-hidden className="size-4" />
          </summary>
          <label className="relative block">
            <Search
              aria-hidden
              className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              aria-label="Search modular sets"
              className="ob-control pl-10"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault();
              }}
              placeholder="Search by set or pack"
              type="search"
              value={query}
            />
          </label>
          <div className="my-2 max-h-44 divide-y overflow-y-auto overscroll-contain">
            {matches.map((s) => (
              <label className="ob-choice flex min-h-11 w-full" key={s.setCode}>
                <input
                  checked={modules.includes(s.setCode)}
                  onChange={(event) =>
                    event.target.checked ? setModules([...modules, s.setCode]) : remove(s.setCode)
                  }
                  type="checkbox"
                />
                <span>
                  {s.setName}{' '}
                  <span className="text-xs font-normal text-muted-foreground">{s.packName}</span>
                </span>
              </label>
            ))}
            {!matches.length && (
              <p className="py-2 text-sm text-muted-foreground" role="status">
                No matching sets.
              </p>
            )}
          </div>
        </details>
        {modules.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {modules.map((code) => {
              const title = sets.find((s) => s.setCode === code)?.setName ?? code;
              return (
                <button
                  aria-label={`Remove ${title}`}
                  className="mc-action"
                  key={code}
                  onClick={() => remove(code)}
                  type="button"
                >
                  {title}
                  <X aria-hidden className="size-4" />
                </button>
              );
            })}
          </div>
        )}
      </fieldset>
      {error && <LobbyError error={error} />}
      <Button disabled={!name.trim() || busy} type="submit">
        {busy ? 'Saving…' : initial ? 'Save settings' : 'Create session'}
      </Button>
    </form>
  );
}
