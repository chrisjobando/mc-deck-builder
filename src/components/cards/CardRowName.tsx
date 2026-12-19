import { displayAspect } from '@/lib/cardFormatting';
import { cn } from '@/lib/utils';

import type { CardTileCard } from '@/components/cards/CardTile';

export default function CardRowName({ card, compact }: { card: CardTileCard; compact?: boolean }) {
  const aspect = displayAspect(card);
  return (
    <>
      {card.imageUrl && (
        <img
          alt=""
          className={cn(
            'pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-full max-w-64 object-cover',
            compact && 'max-w-28 opacity-15'
          )}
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
          className={cn('size-2 shrink-0', compact ? 'rounded-full' : 'rounded-sm')}
          style={{ backgroundColor: `var(--color-aspect-${aspect.toLowerCase()})` }}
          title={aspect}
        />
        <span className="sr-only">{aspect}</span>
        <span className={cn('min-w-0', compact ? 'truncate' : '[overflow-wrap:anywhere]')}>
          {card.isUnique && (
            <>
              <span aria-hidden>◆ </span>
              <span className="sr-only">Unique </span>
            </>
          )}
          {card.name}
        </span>
      </span>
    </>
  );
}
