'use client';

import { Minus, Plus } from 'lucide-react';

import AspectChip from '@/components/cards/AspectChip';
import { displayAspect } from '@/lib/cardFormatting';
import { cn } from '@/lib/utils';

import type { DeckCard } from '@/lib/db';

type CardListItemCard = Pick<
  DeckCard,
  'aspect' | 'cost' | 'heroId' | 'id' | 'imageUrl' | 'isUnique' | 'name' | 'type'
>;

type Props = {
  card: CardListItemCard;
  className?: string;
  count: number;
  /** Disable +1 (e.g. at max copies / unique already at 1). */
  disableInc?: boolean;
  onDec: (card: CardListItemCard) => void;
  onInc: (card: CardListItemCard) => void;
};

/**
 * Horizontal row used inside the deck pane: tiny thumbnail + name + cost + aspect chip
 * on the left, compact −/N/+ stepper on the right.
 */
export default function CardListItem({ card, className, count, disableInc, onDec, onInc }: Props) {
  return (
    <div
      className={cn(
        'group flex items-center gap-2 rounded-md border border-transparent px-2 py-1.5 transition-colors hover:border-border/60 hover:bg-card/40',
        className
      )}
    >
      {card.imageUrl ? (
        <img
          alt=""
          className="aspect-[5/7] h-10 flex-shrink-0 rounded-sm object-cover"
          loading="lazy"
          src={card.imageUrl}
        />
      ) : (
        <div className="aspect-[5/7] h-10 flex-shrink-0 rounded-sm bg-muted" />
      )}
      {card.cost != null ? (
        <span className="flex size-6 flex-shrink-0 items-center justify-center rounded-full bg-muted font-mono text-xs font-bold">
          {card.cost}
        </span>
      ) : null}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">
          {card.isUnique ? <span aria-label="Unique">◇ </span> : null}
          {card.name}
        </div>
        <div className="mt-0.5 flex items-center gap-1.5">
          <AspectChip aspect={displayAspect(card)} size="xs" />
        </div>
      </div>
      <div className="flex flex-shrink-0 items-center gap-1">
        <button
          aria-label={`Remove one copy of ${card.name}`}
          className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => onDec(card)}
          type="button"
        >
          <Minus className="size-3.5" />
        </button>
        <span className="w-6 text-center font-mono text-sm font-semibold tabular-nums">
          {count}
        </span>
        <button
          aria-label={`Add one copy of ${card.name}`}
          className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
          disabled={disableInc}
          onClick={() => onInc(card)}
          type="button"
        >
          <Plus className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

export type { CardListItemCard };
