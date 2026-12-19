'use client';

import AspectChip from '@/components/cards/AspectChip';
import QuantityControl from '@/components/cards/QuantityControl';
import { displayAspect, formatCost } from '@/lib/cardFormatting';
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
  disabled?: boolean;
  /** Disable +1 (e.g. at max copies / unique already at 1). */
  disableInc?: boolean;
  onDec: (card: CardListItemCard) => void;
  onInc: (card: CardListItemCard) => void;
};

/**
 * Horizontal row used inside the deck pane: tiny thumbnail + name + cost + aspect chip
 * on the left, compact −/N/+ stepper on the right.
 */
export default function CardListItem({
  card,
  className,
  count,
  disabled,
  disableInc,
  onDec,
  onInc,
}: Props) {
  return (
    <div
      className={cn(
        'flex items-center gap-2 rounded-lg px-1 py-2.5 hover:bg-muted focus-within:bg-muted',
        className
      )}
    >
      <span className="mc-art aspect-[5/7] h-11 shrink-0 overflow-hidden">
        {card.imageUrl && (
          <img
            alt=""
            className="size-full object-cover"
            loading="lazy"
            onError={(event) => {
              event.currentTarget.hidden = true;
            }}
            src={card.imageUrl}
          />
        )}
      </span>
      <span className="grid size-6 shrink-0 place-items-center rounded-md border bg-background text-xs font-bold tabular-nums empty:invisible">
        {formatCost(card.cost)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold leading-snug [overflow-wrap:anywhere]">
          {card.isUnique ? <span aria-label="Unique">◇ </span> : null}
          {card.name}
        </div>
        <div className="mt-1 flex items-center gap-1.5">
          <AspectChip aspect={displayAspect(card)} size="xs" />
        </div>
      </div>
      <QuantityControl
        compact
        count={count}
        disabled={disabled}
        disableInc={disableInc}
        name={card.name}
        onDec={() => onDec(card)}
        onInc={() => onInc(card)}
      />
    </div>
  );
}

export type { CardListItemCard };
