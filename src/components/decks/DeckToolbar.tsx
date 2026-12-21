import { ArrowLeft, Check, Globe, Link2, Lock, Pencil, Trophy } from 'lucide-react';
import { useState } from 'react';

import ErrorAlert from '@/components/app/ErrorAlert';
import { setDeckVisibility } from '@/components/decks/deckActions';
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
import { signInWithReturn } from '@/lib/clientFetch';
import { DeckInputError } from '@/lib/deckInput';

export default function DeckToolbar({
  editable,
  id,
  isPublic,
  onVisibility = setDeckVisibility,
  owner,
}: Props) {
  const [published, setPublished] = useState(isPublic);
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [copied, setCopied] = useState(false);
  const [manualLink, setManualLink] = useState('');
  const path = `/decks/${encodeURIComponent(id)}`;

  async function copyLink() {
    const url = new URL(path, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setManualLink('');
      setCopied(true);
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      setCopied(false);
      setManualLink(url);
    }
  }

  async function updateVisibility() {
    setPending(true);
    setError(null);
    try {
      await onVisibility(id, !published);
      setPublished(!published);
      setCopied(false);
      setManualLink('');
      setConfirm(false);
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      setError(cause);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <a className="mc-action" href={owner ? '/decks' : '/heroes'}>
          <ArrowLeft aria-hidden className="size-4" />
          {owner ? 'My decks' : 'All heroes'}
        </a>
        <div className="flex flex-wrap items-center gap-2">
          {published && editable && (
            <Button onClick={copyLink} variant="secondary">
              {copied ? (
                <Check aria-hidden className="size-4" />
              ) : (
                <Link2 aria-hidden className="size-4" />
              )}
              <span aria-live="polite">{copied ? 'Copied' : 'Copy link'}</span>
            </Button>
          )}
          {owner && (editable || published) && (
            <>
              {editable && (
                <a className="mc-action" href={`/games?deck=${encodeURIComponent(id)}`}>
                  <Trophy aria-hidden className="size-4" /> Log game
                </a>
              )}
              <Dialog
                onOpenChange={(open) => {
                  if (pending) return;
                  setError(null);
                  setConfirm(open);
                }}
                open={confirm}
              >
                <DialogTrigger className="ob-button" data-variant="secondary">
                  {published ? (
                    <Globe aria-hidden className="size-4" />
                  ) : (
                    <Lock aria-hidden className="size-4" />
                  )}
                  <span>{published ? 'Make private' : 'Make public'}</span>
                </DialogTrigger>
                <DialogContent showCloseButton={!pending}>
                  <DialogTitle>
                    {published ? 'Make this deck private?' : 'Make this deck public?'}
                  </DialogTitle>
                  <DialogDescription>
                    {published
                      ? 'Only you will be able to view this deck. Previously shared links will stop working for others.'
                      : 'Anyone with the link will see your display name, deck, strategy, sideboard and future saved changes. Only you can edit it.'}
                  </DialogDescription>
                  {error && (
                    <ErrorAlert
                      description={
                        error instanceof DeckInputError &&
                        error.status === 401 && (
                          <a
                            className="underline"
                            href={signInWithReturn(path)}
                            rel="noopener noreferrer"
                            target="_blank"
                          >
                            Sign in
                          </a>
                        )
                      }
                      title={error.message}
                    />
                  )}
                  <DialogFooter>
                    <DialogClose asChild>
                      <Button disabled={pending} variant="secondary">
                        Cancel
                      </Button>
                    </DialogClose>
                    <Button disabled={pending} onClick={updateVisibility}>
                      {pending ? 'Saving…' : published ? 'Make private' : 'Make public'}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
              {editable && (
                <a className="ob-button" href={`/build?deck=${encodeURIComponent(id)}`}>
                  <Pencil aria-hidden className="size-4" />
                  <span>Edit deck</span>
                </a>
              )}
            </>
          )}
        </div>
      </div>
      {manualLink && (
        <label className="ob-field">
          <span role="status">Couldn’t copy automatically. Copy this link instead:</span>
          <input
            className="ob-control"
            onFocus={(event) => event.target.select()}
            readOnly
            value={manualLink}
          />
        </label>
      )}
    </div>
  );
}

type Props = {
  editable: boolean;
  id: string;
  isPublic: boolean;
  onVisibility?: typeof setDeckVisibility;
  owner: boolean;
};
