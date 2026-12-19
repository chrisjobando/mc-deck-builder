'use client';

import { ArrowDownToLine, ArrowUpFromLine } from 'lucide-react';

import CardRowName from '@/components/cards/CardRowName';
import CardTile from '@/components/cards/CardTile';
import QuantityControl from '@/components/cards/QuantityControl';
import ResourcePips from '@/components/cards/ResourcePips';
import { formatCost } from '@/lib/cardFormatting';
import { cn } from '@/lib/utils';

import type { CardTileCard as CardListItemCard } from '@/components/cards/CardTile';
import type { PrintedResources } from '@/components/cards/ResourcePips';

type Props = {
  card: CardListItemCard;
  className?: string;
  count: number;
  disabled?: boolean;
  /** Disable +1 (e.g. at max copies / unique already at 1). */
  disableInc?: boolean;
  move?: { disabled: boolean; onClick: () => void; to: 'deck' | 'sideboard' };
  onDec: (card: CardListItemCard) => void;
  onInc: (card: CardListItemCard) => void;
  resources?: PrintedResources;
};

export default function CardListItem({
  card,
  className,
  count,
  disabled,
  disableInc,
  move,
  onDec,
  onInc,
  resources,
}: Props) {
  const MoveIcon = move?.to === 'deck' ? ArrowUpFromLine : ArrowDownToLine;
  const moveLabel = move && `Move one copy of ${card.name} to ${move.to}`;
  return (
    <div
      className={cn(
        'grid grid-cols-[minmax(0,1fr)_auto_auto] items-center hover:bg-muted focus-within:bg-muted',
        className
      )}
    >
      <CardTile
        card={card}
        className="flex min-h-10 items-center gap-1.5 pr-1 text-sm focus-visible:-outline-offset-2 pointer-coarse:min-h-11"
        count={count}
        countLabel={move?.to === 'deck' ? 'sideboard' : 'deck'}
      >
        <span className="w-5 shrink-0 text-center text-xs font-semibold text-muted-foreground tabular-nums">
          {card.cost !== null && (
            <>
              <span className="sr-only">Cost </span>
              {formatCost(card.cost)}
            </>
          )}
        </span>
        <span
          className="mc-pool-name relative isolate flex min-w-0 flex-1 items-center self-stretch font-semibold group-hover:text-ring"
          data-deck-card={card.id}
        >
          <CardRowName card={card} compact />
        </span>
        {resources && (
          <span className="flex shrink-0 items-center gap-0.5 text-xs leading-none text-muted-foreground">
            <ResourcePips card={resources} />
          </span>
        )}
      </CardTile>
      <QuantityControl
        count={count}
        disabled={disabled}
        disableInc={disableInc}
        layout="deck"
        name={card.name}
        onDec={() => onDec(card)}
        onInc={() => onInc(card)}
      />
      {move && (
        <button
          aria-label={moveLabel}
          className="grid size-8 place-items-center rounded-md text-muted-foreground enabled:hover:bg-secondary enabled:hover:text-ring disabled:opacity-40 pointer-coarse:size-11"
          disabled={disabled || move.disabled}
          onClick={move.onClick}
          title={moveLabel}
          type="button"
        >
          <MoveIcon aria-hidden className="size-4" />
        </button>
      )}
    </div>
  );
}

export type { CardListItemCard };
