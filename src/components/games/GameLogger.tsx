import { useEffect, useState } from 'react';

import GameForm from '@/components/games/GameForm';
import { rememberResult } from '@/components/games/preferences';
import { LobbyError } from '@/components/sessions/LobbyForm';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

import type { ReactElement } from 'react';

import type { gameActions } from '@/components/games/requests';
import type { Campaign } from '@/lib/campaigns';
import type { GameOptions, GameRematch } from '@/lib/games';

export default function GameLogger({
  actions,
  campaign,
  children,
  preset,
  rematch,
  viewer,
}: {
  actions: typeof gameActions;
  campaign: Campaign | null;
  children: ReactElement;
  preset?: string;
  rematch?: GameRematch;
  viewer: string;
}) {
  const [source, setSource] = useState(preset ?? 'manual');
  const [open, setOpen] = useState(!!preset);
  const [saving, setSaving] = useState(false);
  const [options, setOptions] = useState<GameOptions>();
  const [error, setError] = useState<Error>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const { signal } = controller;
    actions.options(signal).then(
      (result) => {
        if (!signal.aborted) setOptions(result);
      },
      (cause) => {
        if (!signal.aborted) setError(cause);
      }
    );
    return () => controller.abort();
  }, [actions, attempt, open]);
  const unavailable =
    options &&
    source !== 'manual' &&
    !options.decks.some((deck) => `deck:${deck.id}` === source) &&
    !options.sessions.some((room) => `session:${room.code}` === source);
  const stale =
    options &&
    campaign &&
    !options.campaigns.some((c) => c.id === campaign.id && c.next === campaign.next);
  return (
    <Dialog
      onOpenChange={(value) => {
        if (saving) return;
        setOpen(value);
        if (!value) {
          setOptions(undefined);
          setError(undefined);
          if (unavailable) setSource('manual');
        }
      }}
      open={open}
    >
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-lg" showCloseButton={!saving}>
        {options && !unavailable && !stale ? (
          <GameForm
            busy={saving}
            campaign={campaign ?? undefined}
            initialSource={source}
            onBusy={setSaving}
            onLog={async (input) => {
              await actions.log(input);
              rememberResult(viewer, input);
            }}
            options={options}
            rematch={rematch}
          />
        ) : (
          <>
            <DialogTitle>Log game</DialogTitle>
            <DialogDescription role="status">
              {stale
                ? 'Campaign progress changed. Reload to see the next scenario.'
                : unavailable
                  ? 'That deck or completed session is unavailable. Only the host can log a session.'
                  : error
                    ? 'Game options unavailable.'
                    : 'Loading game options…'}
            </DialogDescription>
            {error && (
              <>
                <LobbyError error={error} />
                <Button
                  onClick={() => {
                    setError(undefined);
                    setAttempt(attempt + 1);
                  }}
                >
                  Try again
                </Button>
              </>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
