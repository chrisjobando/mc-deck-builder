import {
  ArrowDownToLine,
  CircleCheck,
  Globe,
  Layers,
  Lock,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';

import EmptyState from '@/components/app/EmptyState';
import ErrorAlert from '@/components/app/ErrorAlert';
import AspectChip from '@/components/cards/AspectChip';
import { deleteDeck } from '@/components/decks/deckActions';
import DeckCollection from '@/components/decks/DeckCollection';
import ImportDeck from '@/components/decks/ImportDeck';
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
import { cn } from '@/lib/utils';

import type { ComponentProps } from 'react';

import type { DeckSummary } from '@/lib/deckLibrary';

export default function DeckLibrary({ decks, onDelete = deleteDeck, ...importProps }: Props) {
  const [items, setItems] = useState(decks);
  const [importing, setImporting] = useState(false);
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">My decks</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            aria-controls="deck-import"
            aria-expanded={importing}
            onClick={() => setImporting(!importing)}
            variant="secondary"
          >
            <ArrowDownToLine aria-hidden className="size-4" />
            <span>Import</span>
          </Button>
          <a className="ob-button" href="/build">
            <Plus aria-hidden className="size-4" />
            <span>New deck</span>
          </a>
        </div>
      </header>
      <div hidden={!importing} id="deck-import">
        <ImportDeck {...importProps} />
      </div>
      {items.length ? (
        <ul aria-label="Saved decks" className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((deck) => (
            <li className="ob-surface relative flex min-w-0 flex-col p-4" key={deck.id}>
              <div className="flex flex-1 items-start gap-4">
                <div className="mc-art relative aspect-[5/7] w-20 shrink-0 overflow-hidden">
                  <Layers aria-hidden className="mx-auto h-full text-muted-foreground" />
                  {deck.imageUrl && (
                    <img
                      alt=""
                      className="absolute inset-0 size-full object-cover"
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.hidden = true;
                      }}
                      src={deck.imageUrl}
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <h2 className="text-xl font-bold leading-tight tracking-tight [overflow-wrap:anywhere]">
                    <a
                      aria-label={`View ${deck.name}`}
                      className="after:absolute after:inset-0 after:rounded-[inherit] hover:text-ring focus-visible:text-ring"
                      href={`/decks/${encodeURIComponent(deck.id)}`}
                    >
                      {deck.name}
                    </a>
                  </h2>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm font-medium">
                    <span>{deck.hero}</span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 text-xs',
                        deck.isPublic ? 'text-ring' : 'text-muted-foreground'
                      )}
                    >
                      {deck.isPublic ? (
                        <Globe aria-hidden className="size-3.5" />
                      ) : (
                        <Lock aria-hidden className="size-3.5" />
                      )}
                      {deck.isPublic ? 'Public' : 'Private'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {deck.aspects.map((aspect) => (
                      <AspectChip aspect={aspect} key={aspect} size="xs" />
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 text-sm tabular-nums">
                    {deck.total !== undefined && <span>{deck.total} cards</span>}
                    <span
                      className={cn(
                        'flex items-center gap-1 font-medium',
                        deck.status === 'Legal'
                          ? 'text-(--ob-success)'
                          : deck.status === 'Draft'
                            ? 'text-muted-foreground'
                            : 'text-destructive'
                      )}
                    >
                      {deck.status === 'Legal' && <CircleCheck aria-hidden className="size-4" />}
                      {deck.status === 'Draft' && <Pencil aria-hidden className="size-3.5" />}
                      {deck.status}
                    </span>
                  </div>
                  <DeckCollection name={deck.name} ownership={deck.ownership} />
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between border-t pt-1">
                <span className="text-sm text-muted-foreground">Updated {deck.updated}</span>
                {deck.total !== undefined && (
                  <a
                    aria-label={`Edit ${deck.name}`}
                    className="mc-action relative ml-auto px-2"
                    href={`/build?deck=${encodeURIComponent(deck.id)}`}
                  >
                    Edit
                  </a>
                )}
                <DeleteDeck
                  deck={deck}
                  onDelete={async () => {
                    await onDelete(deck.id);
                    setItems((current) => current.filter(({ id }) => id !== deck.id));
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        !importing && (
          <EmptyState
            body="Choose a hero to build a new deck, or import one from MarvelCDB or a card list."
            icon={Layers}
            title="No saved decks yet"
          />
        )
      )}
    </div>
  );
}

function DeleteDeck({ deck, onDelete }: { deck: DeckSummary; onDelete: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [open, setOpen] = useState(false);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await onDelete();
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      setError(cause);
      setBusy(false);
    }
  }

  return (
    <Dialog
      onOpenChange={(next) => {
        if (busy) return;
        setError(null);
        setOpen(next);
      }}
      open={open}
    >
      <DialogTrigger
        aria-label={`Delete ${deck.name}`}
        className="relative z-10 grid size-11 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
      >
        <Trash2 aria-hidden className="size-4" />
      </DialogTrigger>
      <DialogContent showCloseButton={!busy}>
        <DialogTitle>Delete this deck?</DialogTitle>
        <DialogDescription className="[overflow-wrap:anywhere]">
          This permanently deletes “{deck.name}” and its sideboard. This can’t be undone.
        </DialogDescription>
        {error && (
          <ErrorAlert
            description={
              error instanceof DeckInputError &&
              error.status === 401 && (
                <a
                  className="underline"
                  href={signInWithReturn('/decks')}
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
            <Button disabled={busy} variant="secondary">
              Cancel
            </Button>
          </DialogClose>
          <Button
            className="border-destructive text-destructive"
            disabled={busy}
            onClick={remove}
            variant="secondary"
          >
            {busy ? 'Deleting…' : 'Delete deck'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type Props = ComponentProps<typeof ImportDeck> & {
  decks: DeckSummary[];
  onDelete?: typeof deleteDeck;
};
