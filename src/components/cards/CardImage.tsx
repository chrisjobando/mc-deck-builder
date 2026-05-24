import CardTextOnly, { type CardTextOnlyCard } from '@/components/cards/CardTextOnly';
import { cn } from '@/lib/utils';

type Props = {
  card: CardTextOnlyCard & { imageUrl?: string | null };
  className?: string;
  /** Forwarded to `CardTextOnly` when imageUrl is null. See its docstring. */
  compact?: boolean;
  /** Image-loading priority. Leave default (`lazy`) for grids. */
  loading?: 'eager' | 'lazy';
};

/**
 * Renders a card image when `imageUrl` is set; otherwise falls through to
 * `CardTextOnly`. Wrapped in a 5:7 aspect-ratio box so grids stay even.
 */
export default function CardImage({ card, className, compact, loading = 'lazy' }: Props) {
  if (!card.imageUrl) {
    return <CardTextOnly card={card} className={className} compact={compact} />;
  }

  return (
    <div className={cn('aspect-[5/7] overflow-hidden rounded-lg bg-card', className)}>
      <img
        alt={card.name}
        className="size-full object-cover"
        loading={loading}
        src={card.imageUrl}
      />
    </div>
  );
}
