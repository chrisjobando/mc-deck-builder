import { Check, Layers, Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import CardTile from '@/components/cards/CardTile';
import QuantityControl from '@/components/cards/QuantityControl';
import { countOwned } from '@/lib/cardPool';
import {
  getAvailableAspects,
  getMaxAspects,
  getMaxCopies,
  isCardLegalForDeck,
  MAX_SIDEBOARD,
} from '@/lib/deckRules';

import type { Draft, Target, useDeckBuilder } from '@/components/builder/useDeckBuilder';
import type { BuilderCard } from '@/lib/builder-data';
import type { HeroCard } from '@/lib/db';

export default function CardPool({
  builder,
  hero,
  kit,
  onChange,
  ownedPacks,
  pool,
  precon,
}: Props) {
  const { dispatch, draft, saving, setTarget, target } = builder;
  const [query, setQuery] = useState('');
  const [ownedOnly, setOwnedOnly] = useState(ownedPacks.size > 0);
  const [visible, setVisible] = useState(PAGE);
  const limit = getMaxAspects(hero);
  const selected = draft.aspects;
  const ready = selected.length === limit;
  const available = new Set([...getAvailableAspects(ownedPacks), ...selected]);
  const sideCount = draft.sideboard.reduce((sum, entry) => sum + entry.quantity, 0);
  const counts = new Map(draft[target].map((entry) => [entry.cardId, entry.quantity]));
  const results = useMemo(() => {
    if (!ready) return [];
    const text = query.trim().toLowerCase();
    return pool.filter(
      (card) =>
        !card.heroId &&
        !card.setType &&
        isCardLegalForDeck(card, { heroId: hero.id, aspects: selected }) &&
        (!ownedOnly || countOwned(card, ownedPacks) > 0) &&
        (!text ||
          `${card.name} ${card.traits ?? ''} ${card.text ?? ''}`.toLowerCase().includes(text))
    );
  }, [pool, hero.id, selected, query, ownedOnly, ownedPacks, ready]);

  return (
    <section aria-label="Card pool" className="min-w-0 space-y-5">
      <fieldset className="ob-surface mc-panel min-w-0 p-4" disabled={saving}>
        <legend className="sr-only">Aspects</legend>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold">
            {limit === 1 ? 'Choose an aspect' : `Choose ${limit} aspects`}{' '}
            <span className="text-sm font-normal text-muted-foreground">· Basic is included</span>
          </p>
          {precon && !draft.cards.length && (
            <button
              className="mc-action"
              onClick={() => {
                dispatch({ type: 'precon', precon });
                setTarget('cards');
                setVisible(PAGE);
                setQuery('');
              }}
              type="button"
            >
              <Layers className="size-4" />
              Use starter deck
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {[...available].map((aspect) => {
            const active = selected.includes(aspect);
            return (
              <button
                aria-pressed={active}
                className="ob-button gap-2"
                data-variant="secondary"
                disabled={!active && limit > 1 && selected.length >= limit}
                key={aspect}
                onClick={() => {
                  dispatch({ type: 'aspect', aspect, limit });
                  setVisible(PAGE);
                }}
                type="button"
              >
                <span
                  aria-hidden
                  className="size-3 rounded-full"
                  style={{ backgroundColor: `var(--color-aspect-${aspect.toLowerCase()})` }}
                />
                {aspect}
                {active && <Check className="size-4" />}
              </button>
            );
          })}
        </div>
      </fieldset>
      {!ready ? (
        <div className="space-y-3">
          <h2 className="text-xl font-semibold">Signature cards</h2>
          <p className="text-sm text-muted-foreground">
            These cards are already in your deck. Choose{' '}
            {limit === 1 ? 'an aspect' : `${limit} aspects`} to add more.
          </p>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
            {kit.map((card) => (
              <CardTile card={card} key={card.id} showCaption showSetQuantity />
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-xl font-semibold">
              Card pool{' '}
              <span
                aria-live="polite"
                className="text-sm font-medium text-muted-foreground max-sm:sr-only"
              >
                {results.length} {results.length === 1 ? 'card' : 'cards'}
              </span>
            </h2>
            <div aria-label="Add cards to" className="mc-segments" role="group">
              {(['cards', 'sideboard'] as const).map((value) => (
                <button
                  aria-pressed={target === value}
                  className="max-sm:px-2"
                  key={value}
                  onClick={() => setTarget(value)}
                  type="button"
                >
                  {value === 'cards' ? 'Deck' : `Sideboard (${sideCount})`}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <label className="relative min-w-0 flex-1">
              <Search
                aria-hidden
                className="absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
              />
              <input
                aria-label="Search the card pool"
                className="ob-control pl-10"
                onChange={(e) => {
                  setQuery(e.target.value);
                  setVisible(PAGE);
                }}
                placeholder={`Search (${results.length})`}
                type="search"
                value={query}
              />
            </label>
            <label className="ob-choice">
              <input
                checked={ownedOnly}
                onChange={(e) => {
                  setOwnedOnly(e.target.checked);
                  setVisible(PAGE);
                }}
                role="switch"
                type="checkbox"
              />
              Owned only
            </label>
          </div>
          {!results.length && (
            <p className="ob-notice bg-card" role="status">
              No cards match. Try another search{ownedOnly ? ' or turn off Owned only' : ''}.
            </p>
          )}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4">
            {results.slice(0, visible).map((card) => {
              const count = counts.get(card.id) ?? 0;
              return (
                <div className="flex min-w-0 flex-col justify-between gap-2" key={card.id}>
                  <CardTile
                    card={card}
                    count={count}
                    countLabel={target === 'cards' ? 'deck' : 'sideboard'}
                    showCaption
                  />
                  <QuantityControl
                    count={count}
                    disabled={saving}
                    disableInc={
                      count >= getMaxCopies(card, hero.id) ||
                      (target === 'sideboard' && sideCount >= MAX_SIDEBOARD)
                    }
                    name={card.name}
                    onDec={() => onChange(card.id, -1, target)}
                    onInc={() => onChange(card.id, 1, target)}
                  />
                </div>
              );
            })}
          </div>
          {visible < results.length && (
            <button
              className="ob-button"
              data-variant="secondary"
              onClick={() => setVisible(visible + PAGE)}
              type="button"
            >
              Show more cards
            </button>
          )}
        </>
      )}
    </section>
  );
}

const PAGE = 24;

type Props = {
  builder: Pick<
    ReturnType<typeof useDeckBuilder>,
    'dispatch' | 'draft' | 'saving' | 'setTarget' | 'target'
  >;
  hero: Pick<HeroCard, 'id' | 'isMultiAspect'>;
  kit: BuilderCard[];
  onChange: (cardId: string, delta: 1 | -1, target: Target) => void;
  ownedPacks: ReadonlySet<string>;
  pool: BuilderCard[];
  precon?: Pick<Draft, 'aspects' | 'cards'>;
};
