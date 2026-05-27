import AspectChip from '@/components/cards/AspectChip';
import TypeChip from '@/components/cards/TypeChip';
import { displayAspect, formatCardText, formatTraits } from '@/lib/cardFormatting';
import { cn } from '@/lib/utils';

import type { DeckCard } from '@/lib/db';

type CardLike = Pick<
  DeckCard,
  'aspect' | 'cost' | 'heroId' | 'isUnique' | 'name' | 'text' | 'traits' | 'type'
>;

type Props = {
  card: CardLike;
  className?: string;
  /**
   * Tile-size variant: drops AspectChip/TypeChip and traits to give the cost
   * circle + name + text the most room. Aspect is still conveyed by the
   * border color. Use inside `CardTile`; leave off for standalone renderings.
   */
  compact?: boolean;
};

/**
 * Text-only card placeholder used when `imageUrl` is null. The frame border
 * picks up the aspect color from `var(--color-aspect-{slug})`. In `compact`
 * mode the chip row + traits are dropped so the card breathes inside a tile.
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
            {card.cost}
          </div>
        ) : null}
        <div className="min-w-0 flex-1">
          <div className={cn('font-semibold leading-tight', compact ? 'text-base' : 'text-sm')}>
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
      {!compact && formattedText ? (
        <div
          className="line-clamp-6 text-[11px] leading-relaxed text-foreground"
          dangerouslySetInnerHTML={{ __html: formattedText }}
        />
      ) : null}
    </div>
  );
}

export type { CardLike as CardTextOnlyCard };
