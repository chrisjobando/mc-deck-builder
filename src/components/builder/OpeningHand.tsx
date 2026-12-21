import { Check, Layers, Shuffle, Star } from 'lucide-react';
import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { highlightChanges } from '@/components/builder/deckAnalysis';
import CardImage from '@/components/cards/CardImage';
import ResourcePips from '@/components/cards/ResourcePips';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { compareCardNames, costBucket, formatCost } from '@/lib/cardFormatting';
import {
  drawOdds,
  handResources,
  mulligan,
  percentage,
  printedIcons,
  shuffle,
} from '@/lib/openingHand';
import { cn } from '@/lib/utils';

import type { BuilderCard } from '@/lib/builder-data';

function Analysis({
  pile,
  priorities,
  size,
}: {
  pile: BuilderCard[];
  priorities: string[];
  size: number;
}) {
  const [view, setView] = useState<'initial' | 'hand' | 'odds'>('initial');
  const odds = view === 'odds';
  const [order, setOrder] = useState(() => shuffle(pile));
  const [selected, setSelected] = useState(new Set<number>());
  const [redrawn, setRedrawn] = useState(false);
  const slots = useRef<HTMLDivElement>(null);
  const hand = redrawn ? mulligan(order, size, selected) : order.slice(0, size);
  const { covered, icons, priced } = handResources(hand);
  const tooMany = size + selected.size > pile.length;

  useLayoutEffect(() => {
    if (redrawn && slots.current)
      return highlightChanges(Array.from(slots.current.querySelectorAll('[data-redrawn]')));
  }, [redrawn]);

  function deal() {
    setOrder(shuffle(pile));
    setSelected(new Set());
    setRedrawn(false);
  }

  return (
    <>
      <div className="space-y-1">
        <DialogTitle className="min-h-11">Deck analysis</DialogTitle>
        <DialogDescription>
          {pile.length} cards · {size}-card alter-ego hand. No sideboard or setup effects.
        </DialogDescription>
      </div>
      <div
        aria-label="Analysis view"
        className="mc-segments grid grid-cols-2 [&>button]:min-h-11 [&>button]:px-1"
        role="group"
      >
        <button aria-pressed={!odds} onClick={() => odds && setView('hand')} type="button">
          Opening hand
        </button>
        <button aria-pressed={odds} onClick={() => setView('odds')} type="button">
          Draw odds
        </button>
      </div>
      <div className="min-h-32 overflow-y-auto overscroll-contain p-1.5" hidden={odds}>
        <p className="mb-3 text-sm text-muted-foreground" role="status">
          {redrawn
            ? `Replaced ${selected.size} of ${size}. Draw a new hand to try again.`
            : tooMany
              ? `Only ${pile.length - size} cards remain. Select fewer cards.`
              : 'Select cards to replace. One mulligan per hand.'}
          {priorities.length > 0 && ' Stars mark the author’s mulligan priorities.'}
          {redrawn && (
            <span className="sr-only">
              New cards:{' '}
              {hand
                .filter((_, index) => selected.has(index))
                .map((card) => card.name)
                .join(', ')}
              .
            </span>
          )}
        </p>
        <div
          className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(5.25rem,1fr))] sm:items-start sm:gap-3"
          ref={slots}
        >
          {hand.map((card, index) => {
            const marked = selected.has(index);
            return (
              <button
                aria-pressed={redrawn ? undefined : marked}
                className={cn(
                  'min-w-0 rounded-lg text-left enabled:hover:text-ring max-sm:flex max-sm:items-center max-sm:gap-2 max-sm:border max-sm:p-1.5',
                  marked && 'max-sm:border-ring max-sm:bg-secondary'
                )}
                data-redrawn={(marked && redrawn) || undefined}
                disabled={redrawn}
                key={index}
                onClick={() => setSelected(toggle(selected, index))}
                type="button"
              >
                <div
                  aria-hidden
                  className={cn(
                    'relative w-[32%] shrink-0 rounded-lg sm:w-full',
                    marked && 'sm:ring-2 sm:ring-ring sm:ring-offset-2 sm:ring-offset-card'
                  )}
                >
                  <CardImage card={card} compact loading="eager" />
                  {marked && (
                    <span className="absolute inset-x-0 bottom-0 hidden items-center justify-center gap-1 rounded-b-lg bg-primary py-1 text-xs font-bold text-primary-foreground sm:flex">
                      <Check aria-hidden className="size-3" /> {redrawn ? 'New' : 'Replace'}
                    </span>
                  )}
                </div>
                <span className="block min-w-0 sm:mt-2">
                  <span className="sr-only">{index + 1}. </span>
                  <span className="block text-sm font-semibold leading-tight [overflow-wrap:anywhere]">
                    {priorities.includes(card.name) && (
                      <>
                        <Star aria-hidden className="mr-1 inline size-4 fill-current text-ring" />
                        <span className="sr-only">Mulligan priority: </span>
                      </>
                    )}
                    {card.name}
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                    {card.cost !== null && <span>Cost {formatCost(card.cost)}</span>}
                    <ResourcePips card={card} />
                  </span>
                  {marked && (
                    <span className="block text-xs font-bold text-ring sm:sr-only">
                      {redrawn ? 'New' : 'Replace'}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-4 border-t pt-3 text-sm">
          <p aria-live="polite" className="font-semibold tabular-nums">
            {icons} printed resources{priced > 0 && ` · ${covered} of ${priced} costs covered`}
          </p>
          <p className="text-muted-foreground">
            Each cost uses only the other cards’ icons. Ignores abilities and payment restrictions.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap justify-between gap-2 max-sm:[&>button]:px-2" hidden={odds}>
        <Button onClick={deal} variant="secondary">
          <Shuffle aria-hidden className="size-4" /> New hand
        </Button>
        <Button disabled={redrawn || !selected.size || tooMany} onClick={() => setRedrawn(true)}>
          {redrawn ? 'Mulligan used' : `Mulligan (${selected.size})`}
        </Button>
      </div>
      <div className="flex min-h-0 flex-col gap-3 text-sm" hidden={!odds}>
        {view !== 'initial' && <DrawOdds pile={pile} size={size} />}
      </div>
    </>
  );
}

const DrawOdds = memo(function DrawOdds({ pile, size }: { pile: BuilderCard[]; size: number }) {
  const [draws, setDraws] = useState(size);
  const [selected, setSelected] = useState(new Set<string>());
  const { expensive, multi, titles } = useMemo(() => {
    const counts = new Map<string, number>();
    for (const card of pile) counts.set(card.name, (counts.get(card.name) ?? 0) + 1);
    return {
      expensive: pile.filter((card) => costBucket(card) === 4).length,
      multi: pile.filter((card) => printedIcons(card) >= 2).length,
      titles: [...counts].sort(([a], [b]) => compareCardNames(a, b)),
    };
  }, [pile]);
  const groups = titles.filter(([name]) => selected.has(name)).map(([, copies]) => copies);
  const chance = (copies: number) => drawOdds(pile.length, draws, [copies]);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 font-medium">
          Cards drawn
          <select
            className="ob-control w-20"
            onChange={(event) => setDraws(Number(event.target.value))}
            value={draws}
          >
            {pile.map((_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
        <button
          className="mc-action"
          disabled={!selected.size}
          onClick={() => setSelected(new Set())}
          type="button"
        >
          Clear ({selected.size})
        </button>
      </div>
      <div className="space-y-1 rounded-lg bg-secondary px-3 py-2" role="status">
        {selected.size > 0 ? (
          <p className="flex items-center justify-between gap-3 font-semibold">
            At least one of each selected title
            <strong className="text-xl tabular-nums">
              {percentage(drawOdds(pile.length, draws, groups))}
            </strong>
          </p>
        ) : (
          <p className="font-semibold">Select titles to see the odds of drawing them together.</p>
        )}
        <p>Fresh shuffle, before any mulligan.</p>
      </div>
      <div className="min-h-32 overflow-y-auto overscroll-contain">
        <dl className="mb-2 flex flex-wrap justify-between gap-x-4 gap-y-1 tabular-nums">
          <div className="flex gap-2">
            <dt>At least one card costing 4+</dt>
            <dd className="font-semibold">{percentage(chance(expensive))}</dd>
          </div>
          <div className="flex gap-2">
            <dt>No card with 2+ printed icons</dt>
            <dd className="font-semibold">{percentage(1 - chance(multi))}</dd>
          </div>
        </dl>
        <div className="sticky top-0 z-10 flex justify-between border-b bg-card py-2 text-xs font-semibold text-muted-foreground">
          <span>{titles.filter(([, copies]) => copies === 1).length} single-copy titles</span>
          <span>At least one</span>
        </div>
        <div className="divide-y">
          {titles.map(([name, copies]) => (
            <label
              className="ob-choice flex min-h-11 w-full gap-2 px-1 hover:bg-muted has-checked:bg-secondary"
              key={name}
            >
              <input
                checked={selected.has(name)}
                className="scroll-mt-12"
                onChange={() => setSelected(toggle(selected, name))}
                type="checkbox"
              />
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{name}</span>
              <span className="text-muted-foreground">×{copies}</span>
              <span className="w-16 text-right tabular-nums">{percentage(chance(copies))}</span>
            </label>
          ))}
        </div>
      </div>
    </>
  );
});

export default function OpeningHand({
  pile,
  priorities = [],
  size,
}: {
  pile: BuilderCard[] | null;
  priorities?: string[];
  size: number | null;
}) {
  if (!pile || !size || pile.length < size) {
    return (
      <p className="text-sm text-muted-foreground">
        {!size
          ? 'The alter-ego hand size is unavailable.'
          : !pile
            ? 'Resolve deck size or card errors to draw a hand.'
            : `Add cards to draw a full hand of ${size}.`}
      </p>
    );
  }
  return (
    <Dialog>
      <DialogTrigger className="ob-button w-full gap-2" data-variant="secondary">
        <Layers aria-hidden className="size-4 shrink-0" /> <span>Opening hand & draw odds</span>
      </DialogTrigger>
      <DialogContent className="flex max-h-[90dvh] flex-col gap-3 p-3 sm:max-w-3xl sm:p-5">
        <Analysis pile={pile} priorities={priorities} size={size} />
      </DialogContent>
    </Dialog>
  );
}

function toggle<T>(values: Set<T>, item: T) {
  const next = new Set(values);
  if (next.has(item)) next.delete(item);
  else next.add(item);
  return next;
}
