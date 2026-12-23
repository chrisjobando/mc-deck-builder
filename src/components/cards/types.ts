import type { PrintedStats } from '@/lib/cardFormatting';
import type { DeckCard } from '@/lib/db';

export type CardListItemCard = CardTileCard;

export type CardTextOnlyCard = PrintedStats &
  Pick<DeckCard, 'aspect' | 'cost' | 'heroId' | 'isUnique' | 'name' | 'text' | 'traits' | 'type'>;

export type CardTileCard = CardTextOnlyCard & Pick<DeckCard, 'id' | 'imageUrl' | 'quantity'>;

export type PrintedResources = Pick<
  DeckCard,
  'resourceEnergy' | 'resourceMental' | 'resourcePhysical' | 'resourceWild'
>;
