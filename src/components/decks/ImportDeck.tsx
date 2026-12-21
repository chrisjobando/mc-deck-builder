import { useState } from 'react';

import ErrorAlert from '@/components/app/ErrorAlert';
import AspectMark from '@/components/cards/AspectMark';
import { importDeck } from '@/components/decks/deckActions';
import { Button } from '@/components/ui/button';
import { signInWithReturn } from '@/lib/clientFetch';
import { DeckInputError, isRecord } from '@/lib/deckInput';
import { getMaxAspects, isAspect } from '@/lib/deckRules';

import type { FormEvent } from 'react';

import type { ImportRequest } from '@/components/decks/deckActions';
import type { HeroListItem } from '@/components/heroes/HeroCardTile';
import type { Aspect } from '@/lib/types';

export function HeroAspectFields({
  aspects,
  available,
  heroId,
  heroes,
  locked,
  onChange,
  unavailable,
}: Pick<Props, 'heroes' | 'available'> & {
  aspects: Aspect[];
  heroId: string;
  locked?: boolean;
  onChange: (id: string, aspects: Aspect[]) => void;
  unavailable?: (id: string) => string | undefined;
}) {
  const hero = heroes.find(({ id }) => id === heroId);
  const limit = getMaxAspects(hero ?? null);
  return (
    <div className="min-w-0 space-y-3">
      <label className="ob-field">
        <span>Hero</span>
        <select
          className="ob-control"
          disabled={locked}
          onChange={(event) => onChange(event.target.value, [])}
          required
          value={heroId}
        >
          <option value="">Choose a hero</option>
          {heroes.map(({ id, name, packName }) => {
            const taken = unavailable?.(id);
            return (
              <option disabled={!!taken} key={id} value={id}>
                {name}
                {packName && ` · ${packName}`}
                {taken && ` · Taken by ${taken}`}
              </option>
            );
          })}
        </select>
      </label>
      {hero && (
        <fieldset className="min-w-0">
          <legend className="mb-2 font-semibold">
            {limit === 1 ? 'Choose an aspect' : `Choose ${limit} aspects`}
          </legend>
          <div className="flex flex-wrap gap-2">
            {[...new Set([...available, ...aspects])].map((aspect) => {
              const active = aspects.includes(aspect);
              return (
                <Button
                  aria-pressed={active}
                  disabled={!active && limit > 1 && aspects.length >= limit}
                  key={aspect}
                  onClick={() =>
                    onChange(
                      heroId,
                      active
                        ? aspects.filter((item) => item !== aspect)
                        : limit === 1
                          ? [aspect]
                          : [...aspects, aspect]
                    )
                  }
                  variant="secondary"
                >
                  <AspectMark aspect={aspect} compact />
                  {aspect}
                </Button>
              );
            })}
          </div>
        </fieldset>
      )}
    </div>
  );
}

export default function ImportDeck({ available, heroes, onImport = importDeck, review }: Props) {
  const [input, setInput] = useState('');
  const [heroId, setHeroId] = useState(review?.heroCardId ?? '');
  const [aspects, setAspects] = useState<Aspect[]>(review?.aspects ?? []);
  const [remoteHero, setRemoteHero] = useState<string | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const hero = heroes.find(({ id }) => id === heroId);
  const limit = getMaxAspects(hero ?? null);
  const textList = !!input.trim() && !/^(?:\d+$|https?:\/\/)/i.test(input.trim());
  const choose = textList || remoteHero !== undefined;
  const details = error instanceof DeckInputError ? error.details : {};

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const request = { input, ...(choose && { heroCardId: heroId, aspects }) };
      if (review) {
        await review.onPreview(request);
        setBusy(false);
        return;
      }
      const id = await onImport(request);
      window.location.assign(`/build?deck=${encodeURIComponent(id)}`);
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      if (cause instanceof DeckInputError && 'heroCardId' in cause.details) {
        const { heroCardId, aspects } = cause.details;
        setRemoteHero(typeof heroCardId === 'string' ? heroCardId : null);
        setHeroId(typeof heroCardId === 'string' ? heroCardId : '');
        setAspects(Array.isArray(aspects) ? aspects.filter(isAspect) : []);
      }
      setError(cause);
      setBusy(false);
    }
  }

  return (
    <form
      className={review ? 'space-y-4' : 'ob-surface mc-panel space-y-4 p-4 sm:p-6'}
      onSubmit={submit}
    >
      {!review && (
        <div>
          <h2 className="text-xl font-semibold">Import a deck</h2>
          <p className="text-sm text-muted-foreground">
            Import creates a private deck and opens it in the builder.
          </p>
        </div>
      )}
      <fieldset
        className={review ? 'grid min-w-0 gap-4' : 'grid min-w-0 gap-4 md:grid-cols-2'}
        disabled={busy}
      >
        <label className="ob-field min-w-0">
          <span>MarvelCDB link, decklist ID or card list</span>
          <textarea
            aria-describedby={error ? 'import-error' : undefined}
            aria-invalid={!!error}
            className="ob-control min-h-36 resize-y"
            onChange={(event) => {
              setInput(event.target.value);
              if (remoteHero !== undefined) {
                setRemoteHero(undefined);
                setHeroId(review?.heroCardId ?? '');
                setAspects(review?.aspects ?? []);
              }
              setError(null);
            }}
            placeholder={'3x Drop Kick\n2x Chase Them Down\n1x Mockingbird'}
            required
            rows={5}
            value={input}
          />
        </label>
        {choose ? (
          <HeroAspectFields
            aspects={aspects}
            available={available}
            heroes={heroes}
            heroId={heroId}
            locked={!textList && !!remoteHero}
            onChange={(id, next) => {
              setHeroId(id);
              setAspects(next);
              setError(null);
            }}
          />
        ) : review ? null : (
          <div className="space-y-2 text-sm text-muted-foreground md:pt-7">
            <p>Use a shared MarvelCDB link or the number from a published decklist.</p>
            <p>
              For a card list, put one card per line. Your hero’s signature cards are included
              automatically.
            </p>
          </div>
        )}
      </fieldset>
      {error && (
        <div className="[overflow-wrap:anywhere]" id="import-error">
          <ErrorAlert
            description={
              <ul className="space-y-1">
                {Array.isArray(details.unresolved) &&
                  details.unresolved.map(
                    (name, index) =>
                      typeof name === 'string' && (
                        <li key={`unknown-${index}`}>Not found: {name}</li>
                      )
                  )}
                {Array.isArray(details.ambiguous) &&
                  details.ambiguous.map(
                    (entry, index) =>
                      isRecord(entry) &&
                      typeof entry.name === 'string' &&
                      Array.isArray(entry.candidates) && (
                        <li key={`ambiguous-${index}`}>
                          Multiple matches for “{entry.name}”: {entry.candidates.join(', ')}.
                          Include the quantity and code, e.g. <code>1x {entry.candidates[0]}</code>.
                        </li>
                      )
                  )}
                {Array.isArray(details.errors) &&
                  details.errors.map(
                    (entry, index) =>
                      isRecord(entry) &&
                      typeof entry.message === 'string' && <li key={index}>{entry.message}</li>
                  )}
                {error instanceof DeckInputError && error.status === 401 && (
                  <li>
                    <a
                      className="underline"
                      href={signInWithReturn('/decks')}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Sign in
                    </a>
                  </li>
                )}
              </ul>
            }
            title={error.message}
          />
        </div>
      )}
      <Button
        disabled={busy || !input.trim() || (choose && (!hero || aspects.length !== limit))}
        type="submit"
      >
        {review ? (busy ? 'Checking…' : 'Review deck') : busy ? 'Importing…' : 'Import & edit'}
      </Button>
    </form>
  );
}

type Props = {
  available: Aspect[];
  heroes: Pick<HeroListItem, 'id' | 'isMultiAspect' | 'name' | 'packName'>[];
  onImport?: typeof importDeck;
  review?: {
    aspects: Aspect[];
    heroCardId: string;
    onPreview: (input: ImportRequest) => Promise<void>;
  };
};
