import { ChevronRight, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import CampaignFields, { EMPTY_CAMPAIGN } from '@/components/games/CampaignFields';
import { archiveCampaign, archivedCampaigns } from '@/components/games/preferences';
import { LobbyError } from '@/components/sessions/LobbyForm';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { campaignPlan } from '@/lib/campaigns';
import { ALL_PACKS } from '@/lib/packs';

import type { FormEvent, ReactNode } from 'react';

import type { gameActions } from '@/components/games/requests';
import type { CampaignSummary, GameHistory, GameOptions } from '@/lib/games';

export function CampaignProgress({
  campaign,
  children,
  confirmed,
}: {
  campaign: NonNullable<GameHistory['campaign']>;
  children: ReactNode;
  confirmed?: string;
}) {
  const { scenarios, next, id, name, packCode } = campaign;
  const box = ALL_PACKS.find((pack) => pack.code === packCode)?.name;
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <h2 className="text-xl font-semibold">{name}</h2>
          <p className="text-sm text-muted-foreground">
            {box && box !== name && `${box} · `}
            {next
              ? `Scenario ${scenarios.indexOf(next) + 1} of ${scenarios.length}`
              : 'Campaign complete'}
          </p>
        </div>
      </div>
      <ol className="divide-y rounded-2xl border bg-card px-4 text-sm">
        {campaign.steps.map(({ id: code, label, wins, losses }, index) => {
          const attempts = wins + losses;
          const active = next === code;
          return (
            <li
              aria-current={active ? 'step' : undefined}
              className={`flex flex-wrap items-center gap-x-3 gap-y-1 py-3 motion-safe:transition-colors ${confirmed === code && wins ? 'bg-accent' : ''}`}
              key={code}
            >
              <span className="text-muted-foreground">{index + 1}.</span>
              <span className="min-w-0 grow basis-32 font-semibold [overflow-wrap:anywhere]">
                {label}
              </span>
              {attempts > 0 && (
                <span className="tabular-nums">
                  {attempts} {attempts === 1 ? 'attempt' : 'attempts'} · {wins}W · {losses}L
                </span>
              )}
              <span className={active ? 'mc-badge' : 'text-muted-foreground'}>
                {wins ? 'Won' : active ? (losses ? 'Retry' : 'Next') : 'Upcoming'}
              </span>
              {active && (
                <div className="mt-2 flex w-full flex-wrap items-center gap-x-4 gap-y-1">
                  {children}
                  <a className="mc-action" href={`/sessions?campaign=${encodeURIComponent(id)}`}>
                    New multiplayer session
                  </a>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export default function Campaigns({
  actions,
  campaigns,
  sets,
  viewer,
}: {
  actions: typeof gameActions;
  campaigns: CampaignSummary[];
  sets: GameOptions['sets'];
  viewer: string;
}) {
  const [archived, setArchived] = useState(new Set<string>());
  const [showArchived, setShowArchived] = useState(false);
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState(EMPTY_CAMPAIGN);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const count = campaigns.filter((c) => archived.has(c.id)).length;
  useEffect(() => {
    try {
      setArchived(archivedCampaigns(viewer));
    } catch {
      setNotice('Could not read the archive in this browser.');
    }
  }, [viewer]);
  function updateArchive(campaign: CampaignSummary) {
    try {
      const archive = !archived.has(campaign.id);
      setArchived(archiveCampaign(viewer, campaign.id, archive));
      setNotice(`${campaign.name} ${archive ? 'archived' : 'restored'} in this browser.`);
      if (archive && !showArchived) toggle.current?.focus();
    } catch {
      setNotice('Could not save the archive in this browser. Check storage settings.');
    }
  }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const id = await actions.createCampaign(draft);
      location.assign(`/games?campaign=${encodeURIComponent(id)}`);
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      setBusy(false);
      setError(cause);
    }
  }
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">My campaigns</h2>
        <Dialog
          onOpenChange={(value) => {
            if (busy) return;
            setOpen(value);
            setError(null);
            setDraft(EMPTY_CAMPAIGN);
          }}
          open={open}
        >
          <DialogTrigger asChild>
            <Button>
              <Plus aria-hidden className="size-4" />
              New campaign
            </Button>
          </DialogTrigger>
          <DialogContent showCloseButton={!busy}>
            <DialogTitle>New campaign</DialogTitle>
            <DialogDescription>
              Win to advance, or retry after a loss. Only you can see campaign progress.
            </DialogDescription>
            <form className="min-w-0 space-y-4" onSubmit={create}>
              <fieldset className="min-w-0 space-y-4" disabled={busy}>
                <CampaignFields draft={draft} onChange={setDraft} sets={sets} />
              </fieldset>
              {error && <LobbyError error={error} />}
              <div className="flex justify-end">
                <Button
                  disabled={busy || typeof campaignPlan(draft, sets) === 'string'}
                  type="submit"
                >
                  {busy ? 'Starting…' : 'Start campaign'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      {!campaigns.length ? (
        <p className="ob-notice">
          Choose a box to track each scenario, retry losses and keep your game notes together.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="text-muted-foreground">
              Archiving hides a campaign here in this browser only. Games stay in your history.
            </p>
            <button
              aria-pressed={showArchived}
              className="mc-action"
              onClick={() => setShowArchived(!showArchived)}
              ref={toggle}
              type="button"
            >
              {showArchived ? 'Hide archived' : 'Show archived'} ({count})
            </button>
          </div>
          <p className="text-sm [overflow-wrap:anywhere]" role="status">
            {notice}
          </p>
          {!showArchived && count === campaigns.length ? (
            <p className="ob-notice">All campaigns are archived.</p>
          ) : (
            <div className="divide-y rounded-2xl border bg-card px-4">
              {campaigns
                .filter((c) => showArchived || !archived.has(c.id))
                .toSorted((a, b) => Number(!a.next) - Number(!b.next))
                .map((c) => {
                  const { wins, losses } = c;
                  return (
                    <div
                      className="flex flex-wrap items-center justify-between gap-x-4 py-2"
                      key={c.id}
                    >
                      <a
                        className="flex min-w-0 grow basis-72 items-center gap-3 py-2 hover:underline"
                        href={`/games?campaign=${encodeURIComponent(c.id)}`}
                      >
                        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                          <strong className="block">{c.name}</strong>
                          <span className="text-sm text-muted-foreground">
                            {c.next
                              ? `${wins}/${c.scenarios.length} won · Next: ${sets.find((s) => s.setCode === c.next)?.setName ?? c.next}`
                              : 'Complete'}
                          </span>
                        </span>
                        <span className="text-sm tabular-nums">
                          {wins}W · {losses}L
                        </span>
                        <ChevronRight aria-hidden className="size-4" />
                      </a>
                      <button className="mc-action" onClick={() => updateArchive(c)} type="button">
                        {archived.has(c.id) ? 'Restore' : 'Archive'}
                        <span className="sr-only"> {c.name}</span>
                      </button>
                    </div>
                  );
                })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
