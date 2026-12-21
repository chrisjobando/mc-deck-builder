import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { ApiError, needsSignIn, signInWithReturn } from '@/lib/clientFetch';
import { collectionGaps } from '@/lib/collectionGaps';
import { isRecord } from '@/lib/deckInput';

import type { GapCard } from '@/lib/collectionGaps';

type Choice = { id: string; name: string };

export default function DeckGaps({ owned }: { owned: ReadonlySet<string> }) {
  return (
    <Dialog>
      <DialogTrigger className="mc-action">Check a saved deck</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogTitle>Which packs fill the gaps?</DialogTitle>
        <DialogDescription>
          Compare one pack at a time against your current selection. Counts cover the main deck, not
          the hero kit or sideboard.
        </DialogDescription>
        <DeckPicker owned={owned} />
      </DialogContent>
    </Dialog>
  );
}

function DeckPicker({ owned }: { owned: ReadonlySet<string> }) {
  const [decks, setDecks] = useState<Choice[]>();
  const [id, setId] = useState('');
  const [cards, setCards] = useState<GapCard[]>();
  const [error, setError] = useState<Error>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      const url = '/api/user/collection-gaps' + (id ? `?deck=${encodeURIComponent(id)}` : '');
      const response = await fetch(url, { signal, cache: 'no-store', redirect: 'manual' });
      if (needsSignIn(response)) throw new ApiError(401, 'Your session expired.');
      const data: unknown = response.headers.get('content-type')?.includes('application/json')
        ? await response.json()
        : null;
      if (signal.aborted) return;
      if (!response.ok || !isRecord(data))
        throw new Error(
          isRecord(data) && typeof data.error === 'string'
            ? data.error
            : 'Could not load your decks.'
        );
      if (!id && Array.isArray(data.decks) && data.decks.every(isChoice)) setDecks(data.decks);
      else if (id && Array.isArray(data.cards) && data.cards.every(isGapCard)) setCards(data.cards);
      else throw new Error('The deck list was incomplete.');
    }
    load().catch((cause) => {
      if (!signal.aborted)
        setError(cause instanceof Error ? cause : new Error('Could not load deck details.'));
    });
    return () => controller.abort();
  }, [id, retry]);

  const gaps = cards && collectionGaps(cards, owned);
  return (
    <>
      {decks &&
        (decks.length ? (
          <label className="ob-field min-w-0">
            <span>My decks</span>
            <select
              className="ob-control"
              onChange={(e) => {
                setError(undefined);
                setCards(undefined);
                setId(e.target.value);
              }}
              value={id}
            >
              <option disabled value="">
                Select a deck
              </option>
              {decks.map((deck) => (
                <option key={deck.id} value={deck.id}>
                  {deck.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p>Save a deck first to compare your collection.</p>
        ))}
      {error ? (
        <div className="ob-notice" role="alert">
          {error.message}{' '}
          {error instanceof ApiError && error.status === 401 && (
            <a
              className="underline"
              href={signInWithReturn('/collection')}
              rel="noopener noreferrer"
              target="_blank"
            >
              Sign in
            </a>
          )}
          <Button
            onClick={() => {
              setError(undefined);
              setRetry((r) => r + 1);
            }}
            variant="secondary"
          >
            Retry
          </Button>
        </div>
      ) : (
        (!decks || (id && !cards)) && <p role="status">Checking your decks…</p>
      )}
      {gaps && (
        <div className="space-y-3 text-sm" role="status">
          {gaps.missing.length ? (
            <>
              <h3 className="font-semibold">
                Missing copies: {gaps.missing.reduce((sum, c) => sum + c.short, 0)}
              </h3>
              {gaps.packs.length ? (
                <ol className="divide-y">
                  {gaps.packs.slice(0, 5).map((pack) => (
                    <li className="flex items-center justify-between gap-3 py-2" key={pack.code}>
                      <span>{pack.name}</span>
                      <strong>
                        {pack.copies} {pack.copies === 1 ? 'copy' : 'copies'}
                      </strong>
                    </li>
                  ))}
                </ol>
              ) : (
                <p>No additional listed product covers these copies.</p>
              )}
              <details>
                <summary className="cursor-pointer font-semibold">Missing cards</summary>
                <ul>
                  {gaps.missing.map((c) => (
                    <li key={c.id}>
                      {c.short}× {c.name}
                    </li>
                  ))}
                </ul>
              </details>
            </>
          ) : (
            <p>No chosen cards are missing.</p>
          )}
        </div>
      )}
    </>
  );
}

function isChoice(card: unknown): card is Choice {
  return isRecord(card) && typeof card.id === 'string' && typeof card.name === 'string';
}

function isGapCard(card: unknown): card is GapCard {
  return (
    isChoice(card) &&
    'quantity' in card &&
    Number.isSafeInteger(card.quantity) &&
    'packQuantities' in card &&
    isRecord(card.packQuantities) &&
    Object.values(card.packQuantities).every(Number.isSafeInteger)
  );
}
