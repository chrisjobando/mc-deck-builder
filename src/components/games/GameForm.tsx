import { ArrowLeft, ArrowRight, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import AspectChip from '@/components/cards/AspectChip';
import { HeroAspectFields } from '@/components/decks/ImportDeck';
import { CampaignSelect } from '@/components/games/CampaignFields';
import { LobbyError, useScenario } from '@/components/sessions/LobbyForm';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { SELECTABLE_ASPECTS } from '@/lib/deckRules';
import { gameLineup, gameSource } from '@/lib/games';
import { difficultyOptions, EXPERT_SETS, recommendedModules } from '@/lib/scenario';
import { MAX_PLAYERS } from '@/lib/sessionConstants';

import type { FormEvent } from 'react';

import type { Campaign } from '@/lib/campaigns';
import type { GameInput, GameOptions, GamePick, GameRematch } from '@/lib/games';

export default function GameForm({
  busy,
  campaign,
  initialSource,
  onBusy,
  options,
  onLog,
  rematch,
}: {
  busy: boolean;
  campaign?: Campaign;
  initialSource: string;
  onBusy: (value: boolean) => void;
  onLog: (input: GameInput) => Promise<void>;
  options: GameOptions;
  rematch?: GameRematch;
}) {
  const { campaigns, decks, heroes } = options;
  const sessions = options.sessions.filter(
    (s) =>
      !campaign ||
      ((!s.campaignId || s.campaignId === campaign.id) &&
        (!s.villainSetCode || s.villainSetCode === campaign.next))
  );
  const [source, setSource] = useState(initialSource);
  const [selection, setSelection] = useState('');
  const [next, setNext] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [picks, setPicks] = useState<GamePick[]>(
    rematch?.players ?? [{ heroCardId: '', aspects: [] }]
  );
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [date, setDate] = useState(today);
  const [won, setWon] = useState<boolean>();
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  const deck = decks.find((d) => source === `deck:${d.id}`);
  const session = sessions.find((s) => source === `session:${s.code}`);
  const { audience, input } = gameSource(drafts, deck, session);
  const linked = campaigns.find((c) => c.id === session?.campaignId);
  const current =
    campaign ??
    (linked
      ? linked.next && linked.next === session?.villainSetCode
        ? linked
        : undefined
      : campaigns.find((c) => c.id === selection && c.next));
  const available = campaigns.filter(
    (c) => c.next && (!session?.villainSetCode || c.next === session.villainSetCode)
  );
  const lineup =
    session?.players ??
    picks.map((p, i) =>
      i === 0 && deck ? { heroCardId: deck.heroCardId, aspects: deck.aspects } : p
    );
  const issue = gameLineup(lineup, heroes);
  function step(value: boolean) {
    setNext(value);
    setError(null);
    requestAnimationFrame(() => title.current?.focus());
  }
  async function submit(
    event: FormEvent<HTMLFormElement>,
    scenario: Pick<GameInput, 'villainSetCode' | 'modularSetCodes' | 'expert'>
  ) {
    event.preventDefault();
    if (busy || won === undefined || typeof issue === 'string') return;
    if (!next) {
      step(true);
      return;
    }
    onBusy(true);
    setError(null);
    try {
      await onLog({
        ...scenario,
        ...input,
        won,
        playedOn: date,
        campaignId: current?.id,
        players: lineup,
      });
      location.assign(current ? `/games?campaign=${encodeURIComponent(current.id)}` : '/games');
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      setError(cause);
      onBusy(false);
    }
  }
  return (
    <>
      <div className="space-y-1">
        <DialogTitle className="outline-none" ref={title} tabIndex={-1}>
          {next ? 'Scenario & notes' : rematch ? 'Log rematch' : 'Log game'}
        </DialogTitle>
        <DialogDescription>
          {next
            ? 'Step 2 of 2 · Check the setup you played.'
            : 'Step 1 of 2 · Record a result and lineup.'}
        </DialogDescription>
      </div>
      <ScenarioForm
        busy={busy}
        campaign={current}
        error={error}
        key={`${audience}:${current?.id ?? ''}`}
        next={next}
        notes={input.notes}
        onBack={() => step(false)}
        onNotes={(value) => setDrafts((drafts) => ({ ...drafts, [audience]: value }))}
        onSubmit={submit}
        options={options}
        ready={!!date && won !== undefined && typeof issue !== 'string'}
        rematch={
          !session && (!current || current.next === rematch?.villainSetCode) ? rematch : undefined
        }
        session={session}
      >
        <label className="ob-field">
          <span>Played with</span>
          <select
            className="ob-control"
            onChange={(e) => {
              const value = e.target.value;
              const room = sessions.find((s) => value === `session:${s.code}`);
              if (
                room?.campaignId ||
                (room?.villainSetCode && room.villainSetCode !== current?.next)
              )
                setSelection('');
              setSource(value);
            }}
            value={source}
          >
            <option value="manual">Manual entry</option>
            {!!decks.length && (
              <optgroup label="My decks">
                {decks.map((d) => (
                  <option key={d.id} value={`deck:${d.id}`}>
                    {d.name} · {heroes.find((h) => h.id === d.heroCardId)?.name} ·{' '}
                    {d.aspects.join(' / ')}
                  </option>
                ))}
              </optgroup>
            )}
            {!!sessions.length && (
              <optgroup label="Completed sessions">
                {sessions.map((s) => (
                  <option key={s.code} value={`session:${s.code}`}>
                    {s.name} · {s.code}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        {campaign || linked ? (
          <p className="text-sm [overflow-wrap:anywhere]">
            {current
              ? `${current.name} · ${options.sets.find((s) => s.setCode === current.next)?.setName}`
              : 'This campaign has moved past this scenario. This result will be logged as a standalone game.'}
          </p>
        ) : (
          !!available.length && (
            <CampaignSelect
              campaigns={available}
              onChange={setSelection}
              sets={options.sets}
              value={selection}
            />
          )
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="ob-field min-w-0">
            <span>Date played</span>
            <input
              className="ob-control"
              max={today()}
              onChange={(e) => setDate(e.target.value)}
              required
              type="date"
              value={date}
            />
          </label>
          <fieldset className="space-y-1">
            <legend className="font-semibold">Result</legend>
            <div className="mc-segments grid grid-cols-2 [&>button]:min-h-11">
              {[true, false].map((value) => (
                <button
                  aria-pressed={won === value}
                  key={String(value)}
                  onClick={() => setWon(value)}
                  type="button"
                >
                  {value ? 'Win' : 'Loss'}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        {session && (
          <p className="text-sm text-muted-foreground">
            One result and notes will appear for all {lineup.length} players. Each player can see
            their own saved card list.
          </p>
        )}
        {lineup.map((player, i) => (
          <div className="space-y-2 border-t pt-3" key={i}>
            {!session && !i && lineup.length > 1 && <strong>You</strong>}
            {session || (deck && i === 0) ? (
              <div className="flex flex-wrap items-center gap-2">
                <strong>{heroes.find((h) => h.id === player.heroCardId)?.name}</strong>
                {player.aspects.map((a) => (
                  <AspectChip aspect={a} key={a} />
                ))}
              </div>
            ) : (
              <>
                {i > 0 && (
                  <div className="flex items-center justify-between">
                    <strong>Player {i + 1}</strong>
                    <button
                      className="mc-action"
                      onClick={() => setPicks(picks.filter((_, j) => i !== j))}
                      type="button"
                    >
                      <X aria-hidden className="size-4" />
                      Remove
                    </button>
                  </div>
                )}
                <HeroAspectFields
                  aspects={player.aspects}
                  available={[...SELECTABLE_ASPECTS]}
                  heroes={heroes}
                  heroId={player.heroCardId}
                  onChange={(heroCardId, aspects) =>
                    setPicks(picks.map((p, j) => (i === j ? { heroCardId, aspects } : p)))
                  }
                />
              </>
            )}
          </div>
        ))}
        {!session && picks.length < MAX_PLAYERS && (
          <button
            className="mc-action"
            onClick={() => setPicks([...picks, { heroCardId: '', aspects: [] }])}
            type="button"
          >
            <Plus aria-hidden className="size-4" />
            Add another hero
          </button>
        )}
        {!session && (
          <p className="text-sm text-muted-foreground">
            {deck
              ? 'Your saved deck list will be captured as it is now.'
              : rematch
                ? 'This rematch uses the same heroes and setup without sharing a result or copying saved lists.'
                : 'Manual entries track heroes and aspects without a deck list.'}{' '}
            Only you will see this game.
          </p>
        )}
        {typeof issue === 'string' && lineup.every((p) => p.heroCardId) && (
          <p className="text-sm text-muted-foreground" role="status">
            {issue}
          </p>
        )}
      </ScenarioForm>
    </>
  );
}

function ScenarioForm({
  busy,
  campaign,
  children,
  error,
  next,
  notes,
  onBack,
  onNotes,
  onSubmit,
  options,
  ready,
  rematch,
  session,
}: {
  busy: boolean;
  campaign?: Campaign;
  children: React.ReactNode;
  error: Error | null;
  next: boolean;
  notes: string;
  onBack: () => void;
  onNotes: (value: string) => void;
  onSubmit: (
    event: FormEvent<HTMLFormElement>,
    scenario: Pick<GameInput, 'villainSetCode' | 'modularSetCodes' | 'expert'>
  ) => Promise<void>;
  options: GameOptions;
  ready: boolean;
  rematch?: GameRematch;
  session?: GameOptions['sessions'][number];
}) {
  const initial =
    rematch ??
    (campaign?.next && !session?.villainSetCode
      ? {
          villainSetCode: campaign.next,
          modularSetCodes: session?.modularSetCodes.length
            ? session.modularSetCodes
            : recommendedModules(options.sets, campaign.next),
        }
      : session);
  const { fields, value } = useScenario(options.sets, initial, !!campaign);
  const [expert, setExpert] = useState(rematch?.expert ?? false);
  const usesExpertSet = difficultyOptions(options.sets, value.villainSetCode).expert;
  return (
    <form
      className="min-w-0 space-y-4"
      onSubmit={(event) =>
        void onSubmit(event, {
          ...value,
          villainSetCode: value.villainSetCode ?? '',
          expert: usesExpertSet ? value.modularSetCodes.some((c) => EXPERT_SETS.has(c)) : expert,
        })
      }
    >
      <fieldset className="min-w-0 space-y-4" disabled={busy || next} hidden={next}>
        {children}
      </fieldset>
      <fieldset className="min-w-0 space-y-4" disabled={busy || !next} hidden={!next}>
        <legend className="mb-1 font-semibold">Villain</legend>
        {fields}
        {!usesExpertSet && (
          <label className="ob-choice min-h-11">
            <input checked={expert} onChange={(e) => setExpert(e.target.checked)} type="checkbox" />
            Expert mode
          </label>
        )}
        <label className="ob-field">
          <span>{session ? `Notes for the group · ${session.code}` : 'Notes'} (optional)</span>
          <textarea
            className="ob-control"
            maxLength={4000}
            name="notes"
            onChange={(e) => onNotes(e.target.value)}
            placeholder="What worked? What would you change?"
            rows={3}
            value={notes}
          />
        </label>
      </fieldset>
      {error && <LobbyError error={error} />}
      <div className="flex items-center justify-end gap-3 border-t pt-3">
        {next && (
          <Button className="mr-auto" disabled={busy} onClick={onBack} variant="secondary">
            <ArrowLeft aria-hidden className="size-4" />
            Back
          </Button>
        )}
        <Button disabled={busy || !ready || (next && !value.villainSetCode)} type="submit">
          {busy ? (
            'Saving…'
          ) : next ? (
            'Save game'
          ) : (
            <>
              Next: Scenario <ArrowRight aria-hidden className="size-4" />
            </>
          )}
        </Button>
      </div>
    </form>
  );
}

function today() {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
