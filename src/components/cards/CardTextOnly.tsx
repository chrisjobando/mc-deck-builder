import AspectChip from '@/components/cards/AspectChip';
import CardStats from '@/components/cards/CardStats';
import TypeChip from '@/components/cards/TypeChip';
import { displayAspect, formatCardText, formatCost, formatTraits } from '@/lib/cardFormatting';
import { cn } from '@/lib/utils';

import type { PrintedStats } from '@/lib/cardFormatting';
import type { DeckCard } from '@/lib/db';

type CardLike = PrintedStats &
  Pick<DeckCard, 'aspect' | 'cost' | 'heroId' | 'isUnique' | 'name' | 'text' | 'traits' | 'type'>;

type Props = {
  card: CardLike;
  className?: string;
  /**
   * Tile-size variant: keep the cost, name and rules excerpt readable at grid size.
   */
  compact?: boolean;
};

/**
 * Text-only card placeholder used when `imageUrl` is null. The frame border
 * picks up the aspect color from `var(--color-aspect-{slug})`.
 */
export default function CardTextOnly({ card, className, compact = false }: Props) {
  const aspect = displayAspect(card);
  const aspectSlug = aspect.toLowerCase();
  const traits = formatTraits(card.traits);
  const formattedText = card.text ? formatCardText(card.text) : '';

  return (
    <div
      className={cn(
        'relative flex aspect-[5/7] flex-col gap-2 overflow-hidden rounded-lg border-2 bg-card text-card-foreground',
        compact ? 'p-2.5' : 'p-3',
        className
      )}
      style={{
        borderColor: `var(--color-aspect-${aspectSlug}, var(--color-aspect-basic))`,
      }}
    >
      {compact ? null : (
        <div className="flex flex-wrap items-center gap-1.5">
          <AspectChip aspect={aspect} size="xs" />
          <TypeChip size="xs" type={card.type} />
        </div>
      )}
      <div className="flex items-start gap-2">
        {card.cost != null ? (
          <div
            className={cn(
              'flex flex-shrink-0 items-center justify-center rounded-full bg-background font-mono font-bold',
              compact ? 'size-8 text-base' : 'size-7 text-sm'
            )}
          >
            {formatCost(card.cost)}
          </div>
        ) : null}
        <div className="min-w-0 flex-1">
          <div
            className={cn(
              'break-words font-heading font-semibold leading-tight',
              compact ? 'text-base' : 'text-sm'
            )}
          >
            {card.isUnique ? <span aria-label="Unique">◇ </span> : null}
            {card.name}
          </div>
          {!compact && traits.length > 0 ? (
            <div className="mt-0.5 italic text-[11px] text-muted-foreground">
              {traits.join(' · ')}
            </div>
          ) : null}
        </div>
      </div>
      {compact && (
        <div className="flex flex-wrap gap-1.5 border-t pt-2">
          <AspectChip aspect={aspect} size="xs" />
          <TypeChip size="xs" type={card.type} />
          <CardStats card={card} compact />
        </div>
      )}
      {formattedText ? (
        <div
          className="line-clamp-6 text-xs leading-relaxed text-foreground"
          dangerouslySetInnerHTML={{ __html: formattedText }}
        />
      ) : null}
    </div>
  );
}

export type { CardLike as CardTextOnlyCard };
