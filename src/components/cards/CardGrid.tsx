'use client';

import CardTile from '@/components/cards/CardTile';
import { cn } from '@/lib/utils';

import type { CardTileCard } from '@/components/cards/CardTile';

type Props = {
  cards: CardTileCard[];
  className?: string;
  /** Forwarded to each tile — show the printed set quantity (bottom-right). */
  showSetQuantity?: boolean;
};

/**
 * Static responsive grid of `CardTile`s — a single island rather than one
 * island per tile. Read-only (no Add button); hover previews + click dialogs
 * still work. Used on the hero detail page; the builder pool uses its own
 * filtered grid.
 */
export default function CardGrid({ cards, className, showSetQuantity }: Props) {
  return (
    <div
      className={cn(
        'grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5',
        className
      )}
    >
      {cards.map((card) => (
        <CardTile card={card} key={card.id} showCaption showSetQuantity={showSetQuantity} />
      ))}
    </div>
  );
}
