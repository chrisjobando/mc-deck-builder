import { ArrowLeft, ArrowRight, ChevronDown, Search, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';

import ErrorAlert from '@/components/app/ErrorAlert';
import CampaignFields, { CampaignSelect, EMPTY_CAMPAIGN } from '@/components/games/CampaignFields';
import { saveLobby } from '@/components/sessions/requests';
import { Button } from '@/components/ui/button';
import { DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { campaignPlan } from '@/lib/campaigns';
import { ApiError, signInWithReturn } from '@/lib/clientFetch';
import { isMode } from '@/lib/lobby';
import {
  difficultyOptions,
  encounterSelection,
  EXPERT_SETS,
  matchingVillains,
  modulesForVillain,
  recommendedModules,
  STANDARD_SETS,
  villainBoxes,
} from '@/lib/scenario';
import { COLLECTION_MODES } from '@/lib/sessionConstants';

import type { FormEvent } from 'react';

import type { Campaign } from '@/lib/campaigns';
import type { CollectionMode } from '@/lib/db';
import type { EncounterSet } from '@/lib/lobby';
import type { LobbySnapshot } from '@/lib/sessions';

export function LobbyError({ error }: { error: Error }) {
  return (
    <ErrorAlert
      description={
        error instanceof ApiError &&
        error.status === 401 && (
          <>
            <a
              className="underline"
              href={signInWithReturn(location.pathname + location.search)}
              rel="noopener noreferrer"
              target="_blank"
            >
              Sign in (new tab)
            </a>
            , then retry here.
          </>
        )
      }
      title={error.message}
    />
  );
}

export default function LobbyForm({
  campaign,
  campaigns = [],
  initial,
  onSave = saveLobby,
  sets,
  userId,
}: {
  campaign?: Campaign;
  campaigns?: Campaign[];
  initial?: LobbySnapshot;
  onSave?: typeof saveLobby;
  sets: EncounterSet[];
  userId: string;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const [scenario, setScenario] = useState(false);
  const [name, setName] = useState(initial?.name ?? '');
  const [mode, setMode] = useState<CollectionMode>(initial?.collectionMode ?? 'combined');
  const [owner, setOwner] = useState(initial?.collectionOwnerId ?? userId);
  const [campaignId, setCampaignId] = useState(campaign?.id ?? '');
  const [draft, setDraft] = useState(EMPTY_CAMPAIGN);
  const creating = campaignId === 'new';
  const setup = useScenario(
    sets,
    initial ??
      (campaign?.next
        ? {
            villainSetCode: campaign.next,
            modularSetCodes: recommendedModules(sets, campaign.next),
          }
        : undefined),
    !!campaignId || initial?.scenarioLocked
  );
  const ready = !creating || typeof campaignPlan(draft, sets) !== 'string';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  function showScenario(next: boolean) {
    setError(null);
    setScenario(next);
    requestAnimationFrame(() => {
      title.current?.focus();
      title.current?.scrollIntoView({ block: 'nearest' });
    });
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !name.trim() || !ready) return;
    if (!scenario) {
      showScenario(true);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const code = await onSave(
        {
          name: name.trim(),
          collectionMode: mode,
          collectionOwnerId: mode === 'single' ? owner : null,
          ...setup.value,
          campaignId: !creating && campaignId ? campaignId : undefined,
          newCampaign: creating ? draft : undefined,
        },
        initial?.inviteCode
      );
      location.assign(`/sessions/${code}`);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause : new Error('Save not confirmed. Check My sessions.')
      );
      setBusy(false);
    }
  }
  const form = (
    <form className="min-w-0 space-y-4" onSubmit={submit}>
      <div className="space-y-1">
        <DialogTitle className="outline-none" ref={title} tabIndex={-1}>
          {scenario ? 'Scenario' : initial ? 'Edit setup' : 'New session'}
        </DialogTitle>
        <DialogDescription>
          {scenario
            ? campaignId || initial?.scenarioLocked
              ? 'Step 2 of 2 · Confirm the campaign setup.'
              : 'Step 2 of 2 · Choose a villain now or decide in the lobby.'
            : initial
              ? 'Step 1 of 2 · Changes apply to everyone in the lobby.'
              : 'Step 1 of 2 · Invite up to three teammates after setup.'}
        </DialogDescription>
      </div>
      <fieldset className="min-w-0 space-y-4" disabled={scenario || busy} hidden={scenario}>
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
        {!initial && (
          <CampaignSelect
            allowNew
            campaigns={campaigns}
            onChange={(id) => {
              setCampaignId(id);
              setDraft(EMPTY_CAMPAIGN);
              setup.choose(campaigns.find((c) => c.id === id)?.next ?? '');
            }}
            sets={sets}
            value={campaignId}
          />
        )}
        {creating && (
          <CampaignFields
            draft={draft}
            onChange={(value) => {
              setDraft(value);
              const plan = campaignPlan(value, sets);
              setup.choose(typeof plan === 'string' ? '' : plan.scenarios[0]);
            }}
            sets={sets}
          />
        )}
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
                {initial.participants
                  .filter((p) => !p.managed)
                  .map((p) => (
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
      </fieldset>
      {scenario && (
        <fieldset className="min-w-0 space-y-4" disabled={busy}>
          <legend className="sr-only">Scenario settings</legend>
          {setup.fields}
        </fieldset>
      )}
      {error && <LobbyError error={error} />}
      <div className="flex items-center justify-end gap-3 border-t pt-4">
        {scenario && (
          <Button
            className="mr-auto"
            disabled={busy}
            onClick={() => showScenario(false)}
            variant="secondary"
          >
            <ArrowLeft aria-hidden className="size-4" /> Back
          </Button>
        )}
        <Button disabled={!name.trim() || busy || !ready} type="submit">
          {!scenario ? (
            <>
              Next: Scenario <ArrowRight aria-hidden className="size-4" />
            </>
          ) : busy ? (
            'Saving…'
          ) : initial ? (
            'Save settings'
          ) : (
            'Create session'
          )}
        </Button>
      </div>
    </form>
  );
  return (
    <DialogContent
      className="sm:max-w-lg"
      onEscapeKeyDown={(event) => {
        if (busy) event.preventDefault();
      }}
      onInteractOutside={(event) => {
        if (busy) event.preventDefault();
      }}
      showCloseButton={!busy}
    >
      {form}
    </DialogContent>
  );
}

export function useScenario(
  sets: EncounterSet[],
  initial?: Pick<LobbySnapshot, 'villainSetCode' | 'modularSetCodes'>,
  locked = false
) {
  const [villain, setVillain] = useState(initial?.villainSetCode ?? '');
  const selection = encounterSelection(initial?.modularSetCodes ?? []);
  const [modules, setModules] = useState(selection.modules);
  const [standard, setStandard] = useState(selection.standard);
  const [expert, setExpert] = useState(selection.expert);
  const difficulty = difficultyOptions(sets, villain);
  const [query, setQuery] = useState('');
  const recommended = recommendedModules(sets, villain);
  const isRecommended =
    modules.length === recommended.length && recommended.every((code) => modules.includes(code));
  const matches = sets.filter(
    (s) =>
      s.setType === 'modular' &&
      `${s.setName} ${s.packName ?? ''}`.toLowerCase().includes(query.toLowerCase().trim())
  );
  function choose(next: string) {
    if (villain === next) return;
    setModules(modulesForVillain(sets, modules, villain, next));
    setVillain(next);
  }
  function remove(code: string) {
    setModules((current) => current.filter((item) => item !== code));
  }
  const fields = (
    <>
      {locked ? (
        <p className="font-semibold">
          {sets.find((s) => s.setCode === villain)?.setName ?? villain}
        </p>
      ) : (
        <VillainPicker onChange={choose} sets={sets} value={villain} />
      )}
      {difficulty.expert ? (
        <div className="grid grid-cols-2 gap-3">
          {difficulty.standard ? (
            <label className="ob-field min-w-0">
              <span className="text-sm font-semibold">Standard set</span>
              <select
                className="ob-control"
                onChange={(e) => setStandard(e.target.value)}
                value={standard}
              >
                {[...STANDARD_SETS].map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="self-center text-sm text-muted-foreground">
              Kingpin skips the Standard set.
            </p>
          )}
          <label className="ob-field min-w-0">
            <span className="text-sm font-semibold">Expert set</span>
            <select
              className="ob-control"
              onChange={(e) => setExpert(e.target.value)}
              value={expert}
            >
              <option value="">None</option>
              {[...EXPERT_SETS].map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          The Wrecking Crew uses neither Standard nor Expert sets.
        </p>
      )}
      <details className="mc-disclosure border-t">
        <summary>
          <span className="flex-1">Modular sets ({modules.length})</span>
          {recommended.length > 0 && (
            <span className="text-xs font-normal text-muted-foreground">
              {isRecommended ? 'Recommended' : 'Custom'}
            </span>
          )}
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
      {(modules.length > 0 || villain) && (
        <div aria-live="polite" className="flex flex-wrap items-center gap-x-4 gap-y-1">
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
          {recommended.length > 0 && !isRecommended && (
            <button className="mc-action" onClick={() => setModules(recommended)} type="button">
              Reset to recommended
            </button>
          )}
          {!recommended.length && villain && !modules.length && (
            <p className="text-sm text-muted-foreground">
              No named recommendations. Add modular sets as needed.
            </p>
          )}
        </div>
      )}
    </>
  );
  return {
    choose,
    fields,
    value: {
      villainSetCode: villain || null,
      modularSetCodes: [
        ...(difficulty.standard ? [standard] : []),
        ...(difficulty.expert && expert ? [expert] : []),
        ...modules,
      ],
    },
  };
}

function VillainPicker({
  onChange,
  sets,
  value,
}: {
  onChange: (code: string) => void;
  sets: EncounterSet[];
  value: string;
}) {
  const [changing, setChanging] = useState(false);
  const [box, setBox] = useState('');
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(-1);
  const id = useId();
  const changeButton = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const boxes = villainBoxes(sets);
  const selected = sets.find((set) => set.setCode === value);
  const matches = matchingVillains(sets, box, query);

  function choose(code: string) {
    onChange(code);
    setChanging(false);
    setQuery('');
    setBox('');
    setIndex(-1);
    requestAnimationFrame(() => (code ? changeButton : search).current?.focus());
  }

  return (
    <div className="space-y-2">
      {selected && !changing ? (
        <div className="flex items-center gap-3 border-b pb-3">
          <div aria-live="polite" className="min-w-0 flex-1">
            <strong className="block text-lg">{selected.setName}</strong>
            {selected.packName && selected.packName !== selected.setName && (
              <span className="text-sm text-muted-foreground">{selected.packName}</span>
            )}
          </div>
          <button
            className="mc-action"
            onClick={() => {
              setChanging(true);
              requestAnimationFrame(() => search.current?.focus());
            }}
            ref={changeButton}
            type="button"
          >
            Change
          </button>
          <Button
            aria-label="Clear villain"
            onClick={() => choose('')}
            size="icon"
            variant="secondary"
          >
            <X aria-hidden className="size-4" />
          </Button>
        </div>
      ) : (
        <>
          <div className="ob-field">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold" htmlFor={`${id}-box`}>
                Box or scenario pack
              </label>
              {changing && (
                <button className="mc-action" onClick={() => choose(value)} type="button">
                  Cancel change
                </button>
              )}
            </div>
            <select
              className="ob-control"
              id={`${id}-box`}
              onChange={(event) => {
                setBox(event.target.value);
                setIndex(-1);
              }}
              value={box}
            >
              <option value="">All boxes and scenario packs</option>
              {boxes.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </div>
          <input
            aria-activedescendant={matches[index] ? `${id}-${index}` : undefined}
            aria-autocomplete="list"
            aria-controls={`${id}-results`}
            aria-expanded="true"
            aria-label="Search villains"
            className="ob-control"
            onBlur={() => setIndex(-1)}
            onChange={(event) => {
              setQuery(event.target.value);
              setIndex(-1);
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === 'Enter') {
                event.preventDefault();
                const match = matches[index] ?? (matches.length === 1 ? matches[0] : null);
                if (match) choose(match.setCode);
              } else if (matches.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
                event.preventDefault();
                const next =
                  event.key === 'ArrowDown'
                    ? (index + 1) % matches.length
                    : index <= 0
                      ? matches.length - 1
                      : index - 1;
                setIndex(next);
                document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
              }
            }}
            placeholder="Search villains"
            ref={search}
            role="combobox"
            type="search"
            value={query}
          />
          <div
            aria-label="Villains"
            className="grid max-h-48 divide-y overflow-y-auto overscroll-contain rounded-lg border bg-card"
            id={`${id}-results`}
            key={`${box}:${query}`}
            role="listbox"
          >
            {matches.map((set, i) => (
              <button
                aria-selected={index === i || (index === -1 && value === set.setCode)}
                className="min-h-11 px-3 py-1 text-left hover:bg-muted aria-selected:bg-secondary"
                id={`${id}-${i}`}
                key={set.setCode}
                onClick={() => choose(set.setCode)}
                role="option"
                tabIndex={-1}
                type="button"
              >
                <span>
                  {set.setName}
                  {!box && set.packName && set.packName !== set.setName && (
                    <span className="block text-xs text-muted-foreground">{set.packName}</span>
                  )}
                </span>
              </button>
            ))}
            {!matches.length && (
              <p className="p-2 text-sm text-muted-foreground" role="status">
                No matching villains. {box ? 'Try another box or search.' : 'Try another name.'}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
