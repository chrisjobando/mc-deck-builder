import { ArrowLeft, Check, Copy, Globe, Link2, Lock, Pencil, Trophy } from 'lucide-react';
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
import { deckCardList } from '@/lib/deckLibrary';

import type { DeckJson } from '@/lib/types';

function CopyList({ entries, label }: { entries: DeckJson; label: string }) {
  const [status, setStatus] = useState('');
  const text = deckCardList(entries);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(`${label} copied.`);
    } catch {
      setStatus('Couldn’t copy automatically. Select and copy the list above.');
    }
  }

  return (
    <div className="space-y-2">
      <label className="ob-field">
        <span>{label}</span>
        <textarea
          className="ob-control resize-y font-mono text-sm"
          onFocus={(event) => event.target.select()}
          readOnly
          rows={Math.min(5, entries.length)}
          value={text}
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={copy} variant="secondary">
          Copy {label.toLowerCase()}
        </Button>
        <span className="text-sm" role="status">
          {status}
        </span>
      </div>
    </div>
  );
}

export default function DeckToolbar({
  editable,
  id,
  isPublic,
  lists,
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
        {owner && editable && (
          <a className="ob-button sm:order-last" href={`/build?deck=${encodeURIComponent(id)}`}>
            <Pencil aria-hidden className="size-4" />
            <span>Edit deck</span>
          </a>
        )}
        <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
          {lists && (lists.cards.length > 0 || lists.sideboard.length > 0) && (
            <Dialog>
              <DialogTrigger className="mc-action">
                <Copy aria-hidden className="size-4" /> Copy card list
              </DialogTrigger>
              <DialogContent>
                <DialogTitle>Copy card list</DialogTitle>
                <DialogDescription>
                  {lists.cards.length
                    ? `Paste the main deck codes into Import and choose ${lists.hero} (${lists.aspects.join(' / ')}). Signature cards are included automatically.`
                    : 'This deck has no chosen main deck cards.'}
                  {lists.sideboard.length > 0 &&
                    ' Keep the sideboard separate. Import treats every pasted card as a main deck card.'}
                </DialogDescription>
                {lists.cards.length > 0 && <CopyList entries={lists.cards} label="Main deck" />}
                {lists.sideboard.length > 0 && (
                  <CopyList entries={lists.sideboard} label="Sideboard" />
                )}
              </DialogContent>
            </Dialog>
          )}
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
  lists?: { aspects: string[]; cards: DeckJson; hero: string; sideboard: DeckJson };
  onVisibility?: typeof setDeckVisibility;
  owner: boolean;
};
