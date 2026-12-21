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
import { useLayoutEffect, useMemo, useRef, useState } from 'react';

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
import { filterDecks } from '@/lib/deckLibrary';
import { cn } from '@/lib/utils';

import type { ComponentProps } from 'react';

import type { DeckFilters, DeckSummary } from '@/lib/deckLibrary';

export default function DeckLibrary({ decks, onDelete = deleteDeck, ...importProps }: Props) {
  const [items, setItems] = useState(decks);
  const [importing, setImporting] = useState(false);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [deleted, setDeleted] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const importer = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const focusIndex = useRef<number | null>(null);
  const heroes = useMemo(
    () => [...new Set(items.map(({ hero }) => hero))].sort((a, b) => a.localeCompare(b, 'en')),
    [items]
  );
  const matches = filterDecks(items, filters);

  useLayoutEffect(() => {
    if (importing) importer.current?.querySelector('textarea')?.focus();
  }, [importing]);

  useLayoutEffect(() => {
    const index = focusIndex.current;
    if (index === null) return;
    focusIndex.current = null;
    const links = list.current?.querySelectorAll<HTMLAnchorElement>('h2 a');
    (links?.[index] ?? links?.[index - 1] ?? heading.current)?.focus();
  }, [items]);

  function updateFilters(patch: Partial<DeckFilters>) {
    setDeleted('');
    setFilters({ ...filters, ...patch });
  }

  async function remove(deck: DeckSummary, index: number) {
    await onDelete(deck.id);
    const reset = matches.length === 1 && items.length > 1;
    if (reset) setFilters(EMPTY_FILTERS);
    focusIndex.current = reset ? 0 : index;
    setDeleted(`Deleted “${deck.name}”.${reset ? ' Filters cleared.' : ''}`);
    setItems((current) => current.filter(({ id }) => id !== deck.id));
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl" ref={heading} tabIndex={-1}>
          My decks
        </h1>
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
      <div hidden={!importing} id="deck-import" ref={importer}>
        <ImportDeck {...importProps} />
      </div>
      {items.length > 0 && (
        <div
          aria-label="Saved deck filters"
          className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[2fr_1fr_1fr_auto]"
          role="search"
        >
          <label className="ob-field col-span-2 min-w-0 sm:col-span-1">
            <span>Deck name</span>
            <input
              className="ob-control"
              onChange={(event) => updateFilters({ query: event.target.value })}
              placeholder="Search decks…"
              ref={search}
              type="search"
              value={filters.query}
            />
          </label>
          <label className="ob-field min-w-0">
            <span>Hero</span>
            <select
              className="ob-control"
              onChange={(event) => updateFilters({ hero: event.target.value })}
              value={filters.hero}
            >
              <option value="">All heroes</option>
              {heroes.map((hero) => (
                <option key={hero}>{hero}</option>
              ))}
            </select>
          </label>
          <label className="ob-field min-w-0">
            <span>Legality</span>
            <select
              className="ob-control"
              onChange={(event) => updateFilters({ status: event.target.value })}
              value={filters.status}
            >
              <option value="">All statuses</option>
              {['Legal', 'Draft', 'Needs edits', 'Unavailable'].map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </label>
          <button
            className="mc-action col-span-2 justify-self-start sm:col-span-1"
            disabled={!filters.hero && !filters.query && !filters.status}
            onClick={() => {
              updateFilters(EMPTY_FILTERS);
              search.current?.focus();
            }}
            type="button"
          >
            Clear filters
          </button>
        </div>
      )}
      <p
        className="text-sm text-muted-foreground [overflow-wrap:anywhere] empty:sr-only"
        role="status"
      >
        {deleted && `${deleted} `}
        {items.length > 0 &&
          (matches.length
            ? `${matches.length} of ${items.length} ${items.length === 1 ? 'deck' : 'decks'}`
            : 'No matching decks. Try a different name or clear the filters.')}
      </p>
      {matches.length ? (
        <ul
          aria-label="Saved decks"
          className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"
          ref={list}
        >
          {matches.map((deck, index) => (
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
                <DeleteDeck deck={deck} onDelete={() => remove(deck, index)} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        !items.length &&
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
      <DialogContent
        onCloseAutoFocus={(event) => {
          if (busy) event.preventDefault();
        }}
        showCloseButton={!busy}
      >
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

const EMPTY_FILTERS: DeckFilters = { hero: '', query: '', status: '' };

type Props = ComponentProps<typeof ImportDeck> & {
  decks: DeckSummary[];
  onDelete?: typeof deleteDeck;
};
