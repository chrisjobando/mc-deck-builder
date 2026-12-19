import { memo } from 'react';

import CardImage from '@/components/cards/CardImage';
import QuantityControl from '@/components/cards/QuantityControl';
import { displayAspect, formatCost, formatType } from '@/lib/cardFormatting';
import { cn } from '@/lib/utils';

import type { Target } from '@/components/builder/useDeckBuilder';
import type { BuilderCard } from '@/lib/builder-data';

export function CardPeek({ card }: { card: BuilderCard }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed right-5 bottom-5 z-30 hidden w-[min(15rem,52dvh)] rounded-xl bg-card shadow-xl ring-1 ring-input lg:pointer-fine:block"
    >
      <CardImage card={card} loading="eager" />
    </div>
  );
}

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
  const resources = RESOURCES.filter(([key]) => card[key]);
  return (
    <li
      className={cn(
        'flex items-center gap-2 border-l-4 border-l-transparent pr-2 hover:bg-muted focus-within:bg-muted pointer-coarse:py-1',
        count > 0 && 'bg-secondary/50'
      )}
      onBlur={() => onPeek(null)}
      onFocus={() => onPeek(card)}
      onMouseEnter={() => onPeek(card)}
      onMouseLeave={() => onPeek(null)}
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
        <span className="flex min-w-0 flex-1 flex-col gap-1 @xl:flex-row @xl:items-center @xl:gap-2">
          <span className="flex min-w-0 flex-1 items-center gap-1.5 font-semibold leading-tight">
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-sm"
              style={{ backgroundColor: color }}
              title={aspect}
            />
            <span className="sr-only">{aspect}</span>
            <span className="[overflow-wrap:anywhere]">
              {card.isUnique && (
                <>
                  <span aria-hidden>◆ </span>
                  <span className="sr-only">Unique </span>
                </>
              )}
              {card.name}
            </span>
          </span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="w-auto @xl:w-16" title={type}>
              {card.type === 'player_side_scheme' ? 'PSS' : type}
            </span>
            <span className="flex items-center gap-0.5 text-sm leading-none text-foreground @xl:w-10">
              {resources.map(([key, glyph, label]) => (
                <span key={key} title={label}>
                  <span aria-hidden className="marvel-glyph">
                    {glyph.repeat(card[key] ?? 0)}
                  </span>
                  <span className="sr-only">
                    {card[key]} {label}
                  </span>
                </span>
              ))}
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
  onPeek: (card: BuilderCard | null) => void;
  owned: number | null;
  target: Target;
};

const RESOURCES = [
  ['resourceEnergy', 'e', 'Energy'],
  ['resourceMental', 'm', 'Mental'],
  ['resourcePhysical', 'p', 'Physical'],
  ['resourceWild', 'w', 'Wild'],
] as const;
