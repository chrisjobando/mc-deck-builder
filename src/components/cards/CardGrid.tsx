'use client';

import CardTile from '@/components/cards/CardTile';
import { groupHeroCopies } from '@/lib/heroSets';
import { cn } from '@/lib/utils';

import type { CardTileCard } from '@/components/cards/CardTile';
import type { PrintedResources } from '@/components/cards/ResourcePips';
import type { DeckCard } from '@/lib/db';

type Props = {
  cards: (CardTileCard & PrintedResources & Pick<DeckCard, 'setType'>)[];
  className?: string;
  /** Show the printed set quantity and stack repeated cards in hero sets. */
  showSetQuantity?: boolean;
};

/**
 * Read-only hero sets on profiles and in the builder. Leave room for the fan
 * without changing the hit area of individual tiles.
 */
export default function CardGrid({ cards, className, showSetQuantity }: Props) {
  const stacks = showSetQuantity ? groupHeroCopies(cards) : cards.map((card) => [card]);
  return (
    <div
      className={cn(
        'grid grid-cols-2 gap-5 pt-3 pr-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5',
        className
      )}
    >
      {stacks.map((copies) => (
        <CardTile
          card={copies[0]}
          copies={showSetQuantity ? copies : undefined}
          key={copies[0].id}
          showCaption
          showSetQuantity={showSetQuantity}
        />
      ))}
    </div>
  );
}
