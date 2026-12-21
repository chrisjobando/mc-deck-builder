import { ArrowLeft, Check, ChevronDown, Lock, Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import DeckGaps from '@/components/account/DeckGaps';
import { saveCollection, useUnsavedSettings } from '@/components/account/settings';
import SettingsActions from '@/components/account/SettingsActions';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { compareCardNames } from '@/lib/cardFormatting';
import { ALL_PACKS, ALWAYS_OWNED_CODES, CYCLES } from '@/lib/packs';
import { cn } from '@/lib/utils';

import type { FormEvent } from 'react';

import type { HeroListItem } from '@/components/heroes/HeroCardTile';
import type { CollectionSettings, Pack } from '@/lib/packs';

type Card = { id: string; name: string; packCodes: string[] };

export default function Collection({ cards, heroes, initial, onSave = saveCollection }: Props) {
  const [saved, setSaved] = useState(initial);
  const [tracking, setTracking] = useState(initial.collectionTracking);
  const [owned, setOwned] = useState(() => new Set([...ALWAYS_OWNED_CODES, ...initial.ownedPacks]));
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const selected = ALL_PACKS.filter((pack) => owned.has(pack.code));
  const dirty =
    tracking !== saved.collectionTracking ||
    ALL_PACKS.some(
      (pack) => !pack.alwaysOwned && owned.has(pack.code) !== saved.ownedPacks.includes(pack.code)
    );
  const configured = saved.ownedPacks.length > 0 || !saved.collectionTracking;
  useUnsavedSettings(dirty || busy);

  const missing = useMemo(
    () => cards.filter((card) => !card.packCodes.some((code) => owned.has(code))),
    [cards, owned]
  );
  const heroCount = heroes.filter((hero) => hero.packCode && owned.has(hero.packCode)).length;
  const term = query.trim().toLowerCase();
  const cycles = CYCLES.map((cycle) => ({
    ...cycle,
    packs: cycle.packs.filter((pack) => {
      if (filter === 'Owned' && !owned.has(pack.code)) return false;
      if (filter === 'Missing' && owned.has(pack.code)) return false;
      return (
        !term ||
        `${cycle.name} ${pack.name} ${TYPES[pack.type]}`.toLowerCase().includes(term) ||
        heroes.some(
          (hero) =>
            hero.packCode === pack.code &&
            [hero.name, ...hero.aliases].some((name) => name.toLowerCase().includes(term))
        )
      );
    }),
  })).filter((cycle) => cycle.packs.length);
  const shown = cycles.flatMap((cycle) => cycle.packs);

  function change(packs: Pack[], add: boolean) {
    const next = new Set(owned);
    for (const pack of packs) {
      if (pack.alwaysOwned) continue;
      if (add) next.add(pack.code);
      else next.delete(pack.code);
    }
    setOwned(next);
    setConfirmed(false);
    setError(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (configured && !dirty)) return;
    setBusy(true);
    setError(null);
    try {
      const settings = await onSave({
        collectionTracking: tracking,
        ownedPacks: selected.map((pack) => pack.code),
      });
      setSaved(settings);
      setOwned(new Set([...ALWAYS_OWNED_CODES, ...settings.ownedPacks]));
      setConfirmed(true);
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="mx-auto max-w-6xl space-y-5" onSubmit={submit}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">My collection</h1>
        <a className="mc-action" href="/profile">
          <ArrowLeft aria-hidden className="size-4" /> Profile & settings
        </a>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <aside className="ob-surface mc-panel min-w-0 space-y-3 p-4 lg:sticky lg:top-20 lg:col-start-2 lg:row-start-1">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">Owned products</h2>
            <strong className="tabular-nums" role="status">
              <span
                className="inline-block motion-safe:animate-[mc-appear_var(--ob-select)_ease-out]"
                key={selected.length}
              >
                {selected.length}
              </span>{' '}
              / {ALL_PACKS.length}
            </strong>
          </div>
          <Progress
            aria-label="Owned products"
            aria-valuetext={`${selected.length} of ${ALL_PACKS.length} products`}
            value={(selected.length / ALL_PACKS.length) * 100}
          />
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <dt className="text-muted-foreground">Heroes</dt>
              <dd className="text-lg font-semibold tabular-nums">
                {heroCount} / {heroes.length}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Player cards</dt>
              <dd className="text-lg font-semibold tabular-nums">
                {cards.length - missing.length} / {cards.length}
              </dd>
            </div>
          </dl>
          <div className="flex flex-col items-start gap-x-4 sm:flex-row sm:flex-wrap lg:flex-col">
            <MissingCards cards={missing} />
            {tracking && <DeckGaps owned={owned} />}
          </div>
          <div className="border-t pt-2">
            <label className="ob-choice">
              <input
                checked={tracking}
                disabled={busy}
                onChange={(event) => {
                  setTracking(event.target.checked);
                  setConfirmed(false);
                  setError(null);
                }}
                role="switch"
                type="checkbox"
              />
              Track my collection
            </label>
            <p className="text-sm text-muted-foreground">
              {tracking
                ? 'Show ownership in Browse and My decks. The builder starts with Owned only.'
                : 'Your selections stay saved. Ownership filters and deck checks are off.'}
            </p>
          </div>
          <div className="hidden lg:block">{actions()}</div>
        </aside>
        <fieldset className="min-w-0 space-y-4 lg:col-start-1 lg:row-start-1" disabled={busy}>
          <legend className="sr-only">Choose products you own</legend>
          <div className="flex flex-wrap items-center gap-3">
            <label className="relative min-w-0 flex-1 basis-60">
              <Search
                aria-hidden
                className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                aria-label="Search collection"
                className="ob-control pl-10"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search packs, cycles or heroes"
                type="search"
                value={query}
              />
            </label>
            <div aria-label="Filter products" className="mc-segments" role="group">
              {['All', 'Owned', 'Missing'].map((option) => (
                <button
                  aria-pressed={filter === option}
                  key={option}
                  onClick={() => setFilter(option)}
                  type="button"
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
          {shown.length ? (
            <div className="flex flex-wrap items-center justify-between gap-x-4">
              <span className="text-sm text-muted-foreground" role="status">
                {shown.length} {shown.length === 1 ? 'product' : 'products'}
              </span>
              <div className="flex gap-4">
                <button
                  className="mc-action disabled:opacity-50"
                  disabled={shown.every((p) => owned.has(p.code))}
                  onClick={() => change(shown, true)}
                  type="button"
                >
                  {shown.length === ALL_PACKS.length ? 'Select all' : 'Select shown'}
                </button>
                <button
                  className="mc-action disabled:opacity-50"
                  disabled={!shown.some((p) => !p.alwaysOwned && owned.has(p.code))}
                  onClick={() => change(shown, false)}
                  type="button"
                >
                  {shown.length === ALL_PACKS.length ? 'Clear all' : 'Clear shown'}
                </button>
              </div>
            </div>
          ) : (
            <div className="ob-notice bg-card" role="status">
              <p>No matching products.</p>
              <button
                className="mc-action"
                onClick={() => {
                  setQuery('');
                  setFilter('All');
                }}
                type="button"
              >
                Reset filters
              </button>
            </div>
          )}
          {cycles.map(({ name, number, packs }) => {
            const count = packs.filter((p) => owned.has(p.code)).length;
            return (
              <section className="ob-surface min-w-0 p-4" key={number}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
                  <h2 className="text-base font-semibold">{name}</h2>
                  <button
                    aria-label={`${count === packs.length ? 'Clear' : 'Select'} ${name}`}
                    className="mc-action text-sm"
                    disabled={packs.every((p) => p.alwaysOwned)}
                    onClick={() => change(packs, count !== packs.length)}
                    type="button"
                  >
                    {count === packs.length ? 'Clear' : 'Select'}{' '}
                    <span className="tabular-nums text-muted-foreground">
                      {count}/{packs.length}
                    </span>
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {packs.map((pack) => {
                    const included = owned.has(pack.code);
                    const art = heroes.find((hero) => hero.packCode === pack.code)?.imageUrl;
                    return (
                      <label
                        className={cn(
                          'ob-choice min-w-0 gap-3 rounded-lg border p-2 has-focus-visible:outline-2 has-focus-visible:outline-ring',
                          included ? 'border-ring/60 bg-secondary' : 'hover:bg-muted'
                        )}
                        key={pack.code}
                      >
                        <input
                          aria-label={pack.name}
                          checked={included}
                          disabled={pack.alwaysOwned}
                          onChange={(event) => change([pack], event.target.checked)}
                          type="checkbox"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{pack.name}</span>
                          <span className="block text-xs font-normal text-muted-foreground">
                            {pack.alwaysOwned ? 'Always included' : TYPES[pack.type]}
                          </span>
                        </span>
                        {pack.alwaysOwned && <Lock aria-hidden className="size-4" />}
                        {art && (
                          <img
                            alt=""
                            className="h-11 w-9 rounded-md object-cover object-[center_24%]"
                            loading="lazy"
                            onError={(event) => {
                              event.currentTarget.hidden = true;
                            }}
                            src={art}
                          />
                        )}
                      </label>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </fieldset>
      </div>
      <div className="sticky bottom-0 z-10 border-t bg-card px-3 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))] lg:hidden">
        {actions()}
      </div>
    </form>
  );

  function actions() {
    return (
      <SettingsActions
        allowInitialSave={!configured}
        busy={busy}
        dirty={dirty}
        error={error}
        label="Save collection"
        onReset={() => {
          setTracking(saved.collectionTracking);
          setOwned(new Set([...ALWAYS_OWNED_CODES, ...saved.ownedPacks]));
          setError(null);
          setConfirmed(false);
        }}
        saved={confirmed}
      />
    );
  }
}

function MissingCards({ cards }: { cards: Card[] }) {
  return (
    <Dialog>
      <DialogTrigger className="mc-action" disabled={!cards.length}>
        {cards.length ? (
          <>
            {cards.length} missing player cards <ChevronDown aria-hidden className="size-4" />
          </>
        ) : (
          <>
            <Check aria-hidden className="size-4" /> All player cards owned
          </>
        )}
      </DialogTrigger>
      <DialogContent className="flex max-h-[85dvh] flex-col gap-3 overflow-hidden sm:max-w-lg">
        <DialogTitle>Missing player cards</DialogTitle>
        <DialogDescription>
          Cards not in your selection. Owning any listed pack adds that card. Reprints count once.
        </DialogDescription>
        <MissingList cards={cards} />
      </DialogContent>
    </Dialog>
  );
}

function MissingList({ cards }: { cards: Card[] }) {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(20);
  const sorted = useMemo(() => cards.toSorted((a, b) => compareCardNames(a.name, b.name)), [cards]);
  const term = query.trim().toLowerCase();
  const matches = term ? sorted.filter((card) => card.name.toLowerCase().includes(term)) : sorted;
  return (
    <>
      <input
        aria-label="Search missing cards"
        className="ob-control shrink-0"
        onChange={(event) => {
          setQuery(event.target.value);
          setLimit(20);
        }}
        placeholder="Search by card name"
        type="search"
        value={query}
      />
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        <ul className="divide-y">
          {matches.slice(0, limit).map((card) => (
            <li className="py-2" key={card.id}>
              <strong className="block text-sm">{card.name}</strong>
              <span className="text-sm text-muted-foreground">
                {card.packCodes
                  .map((code) => ALL_PACKS.find((p) => p.code === code)?.name ?? code)
                  .join(' · ')}
              </span>
            </li>
          ))}
        </ul>
        {!matches.length && (
          <p className="py-4" role="status">
            No matching cards.
          </p>
        )}
        {matches.length > limit && (
          <button className="mc-action" onClick={() => setLimit(limit + 20)} type="button">
            Show more ({matches.length - limit} remaining)
          </button>
        )}
      </div>
    </>
  );
}

type Props = {
  cards: Card[];
  heroes: (Pick<HeroListItem, 'name' | 'imageUrl' | 'aliases'> & { packCode: string | null })[];
  initial: CollectionSettings;
  onSave?: typeof saveCollection;
};

const TYPES = { expansion: 'Expansion', hero_pack: 'Hero pack', scenario: 'Scenario pack' };
