import { memo } from 'react';

import CardStats from '@/components/cards/CardStats';
import QuantityControl from '@/components/cards/QuantityControl';
import ResourcePips from '@/components/cards/ResourcePips';
import { displayAspect, formatCost, formatType } from '@/lib/cardFormatting';
import { cn } from '@/lib/utils';

import type { Peek } from '@/components/builder/CardPeek';
import type { Target } from '@/components/builder/useDeckBuilder';
import type { BuilderCard } from '@/lib/builder-data';

export const PoolRow = memo(function PoolRow({
  card,
  count,
  disabled,
  full,
  inDeck,
  max,
  onChange,
  onOpen,
  onPeek,
  owned,
  target,
}: Props) {
  const aspect = displayAspect(card);
  const color = `var(--color-aspect-${aspect.toLowerCase()})`;
  const type = formatType(card.type);
  return (
    <li
      className={cn(
        'flex items-center gap-2 border-l-4 border-l-transparent pr-2 hover:bg-muted focus-within:bg-muted pointer-coarse:py-1',
        count > 0 && 'bg-secondary/50'
      )}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onPeek(null);
      }}
      onFocus={(event) => {
        if (event.target.matches(':focus-visible')) onPeek({ card, row: event.currentTarget });
      }}
      onPointerCancel={() => onPeek(null)}
      onPointerEnter={(event) => {
        if (event.pointerType !== 'touch') onPeek({ card, row: event.currentTarget });
      }}
      onPointerLeave={() => onPeek(null)}
      style={{ borderLeftColor: inDeck ? color : undefined }}
    >
      <button
        aria-haspopup="dialog"
        className="flex min-h-10 min-w-0 flex-1 items-center gap-2 py-1 pl-2 text-left text-sm focus-visible:-outline-offset-2"
        onClick={(event) => onOpen(card, event.currentTarget)}
        type="button"
      >
        <span className="grid size-6 shrink-0 place-items-center rounded-md border bg-background text-xs font-bold tabular-nums empty:invisible">
          {card.cost !== null && (
            <>
              <span className="sr-only">Cost </span>
              {formatCost(card.cost)}
            </>
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1 self-stretch @xl:flex-row @xl:items-center @xl:gap-2">
          <span
            className="mc-pool-name relative isolate flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1 self-stretch font-semibold leading-tight"
            data-pool-card={card.id}
          >
            {card.imageUrl && (
              <img
                alt=""
                className="pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-full max-w-64 object-cover"
                decoding="async"
                draggable={false}
                fetchPriority="low"
                loading="lazy"
                onError={(event) => {
                  event.currentTarget.hidden = true;
                }}
                src={card.imageUrl}
              />
            )}
            <span className="flex min-w-0 flex-auto items-center gap-1.5">
              <span
                aria-hidden
                className="size-2 shrink-0 rounded-sm"
                style={{ backgroundColor: color }}
                title={aspect}
              />
              <span className="sr-only">{aspect}</span>
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {card.isUnique && (
                  <>
                    <span aria-hidden>◆ </span>
                    <span className="sr-only">Unique </span>
                  </>
                )}
                {card.name}
              </span>
            </span>
            <CardStats card={card} compact />
          </span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="w-auto @xl:w-16" title={type}>
              {card.type === 'player_side_scheme' ? 'PSS' : type}
            </span>
            <span className="flex items-center gap-0.5 text-sm leading-none text-foreground @xl:w-10">
              <ResourcePips card={card} />
            </span>
            <span className="text-[0.6875rem] font-medium uppercase tabular-nums @xl:w-9">
              Max {max}
            </span>
            {owned !== null && (
              <span className="mc-badge justify-center tabular-nums @xl:w-16" data-size="xs">
                {owned} owned
              </span>
            )}
          </span>
        </span>
      </button>
      <QuantityControl
        compact
        count={count}
        disabled={disabled}
        disableInc={full || count >= max}
        name={card.name}
        onDec={() => onChange(card.id, -1, target)}
        onInc={() => onChange(card.id, 1, target)}
      />
    </li>
  );
});

type Props = {
  card: BuilderCard;
  count: number;
  disabled: boolean;
  full: boolean;
  inDeck: boolean;
  max: number;
  onChange: (id: string, delta: 1 | -1, target: Target) => void;
  onOpen: (card: BuilderCard, trigger: HTMLButtonElement) => void;
  onPeek: (peek: Peek | null) => void;
  owned: number | null;
  target: Target;
};
