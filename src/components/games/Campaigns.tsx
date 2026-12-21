import { ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';

import CampaignFields, { EMPTY_CAMPAIGN } from '@/components/games/CampaignFields';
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
import { gameStats } from '@/lib/games';
import { ALL_PACKS } from '@/lib/packs';

import type { FormEvent } from 'react';

import type { gameActions } from '@/components/games/requests';
import type { Campaign } from '@/lib/campaigns';
import type { GameOptions, GameRecord } from '@/lib/games';

export function CampaignProgress({
  campaign,
  games,
  sets,
}: {
  campaign: Campaign;
  games: GameRecord[];
  sets: GameOptions['sets'];
}) {
  const { scenarios, next, id, name, packCode } = campaign;
  const box = ALL_PACKS.find((pack) => pack.code === packCode)?.name;
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <h2 className="text-xl font-semibold">{name}</h2>
          <p className="text-sm text-muted-foreground">
            {box !== name && `${box} · `}
            {next
              ? `Scenario ${scenarios.indexOf(next) + 1} of ${scenarios.length}`
              : 'Campaign complete'}
          </p>
        </div>
        {next && (
          <a className="mc-action" href={`/sessions?campaign=${encodeURIComponent(id)}`}>
            New multiplayer session
          </a>
        )}
      </div>
      <ol className="divide-y rounded-2xl border bg-card px-4 text-sm">
        {scenarios.map((code, index) => {
          const attempts = games.filter((game) => game.villainSetCode === code);
          const { wins, losses } = gameStats(attempts);
          const active = next === code;
          return (
            <li
              aria-current={active ? 'step' : undefined}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3"
              key={code}
            >
              <span className="text-muted-foreground">{index + 1}.</span>
              <span className="min-w-0 flex-1 font-semibold">
                {sets.find((s) => s.setCode === code)?.setName ?? code}
              </span>
              {attempts.length > 0 && (
                <span className="tabular-nums">
                  {attempts.length} {attempts.length === 1 ? 'attempt' : 'attempts'} · {wins}W ·{' '}
                  {losses}L
                </span>
              )}
              <span className={active ? 'mc-badge' : 'text-muted-foreground'}>
                {wins ? 'Won' : active ? (losses ? 'Retry' : 'Next') : 'Upcoming'}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export default function Campaigns({
  actions,
  games,
  options,
}: {
  actions: typeof gameActions;
  games: GameRecord[];
  options: GameOptions;
}) {
  const { campaigns, sets } = options;
  const [draft, setDraft] = useState(EMPTY_CAMPAIGN);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<Error | null>(null);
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
        <div className="divide-y rounded-2xl border bg-card px-4">
          {campaigns
            .toSorted((a, b) => Number(!a.next) - Number(!b.next))
            .map((c) => {
              const { wins, losses } = gameStats(games.filter((g) => g.campaignId === c.id));
              return (
                <a
                  className="flex items-center gap-3 py-4 hover:underline"
                  href={`/games?campaign=${encodeURIComponent(c.id)}`}
                  key={c.id}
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
              );
            })}
        </div>
      )}
    </section>
  );
}
