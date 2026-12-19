import { useState } from 'react';

import CardTextOnly from '@/components/cards/CardTextOnly';
import { cn } from '@/lib/utils';

import type { CardTextOnlyCard } from '@/components/cards/CardTextOnly';

type Props = {
  card: CardTextOnlyCard & { imageUrl?: string | null };
  className?: string;
  /** Forwarded to `CardTextOnly` when imageUrl is null. See its docstring. */
  compact?: boolean;
  /** Image-loading priority. Leave default (`lazy`) for grids. */
  loading?: 'eager' | 'lazy';
  selected?: boolean;
};

/**
 * Renders a card image when `imageUrl` is set; otherwise falls through to
 * `CardTextOnly`. Wrapped in a 5:7 aspect-ratio box so grids stay even.
 */
export default function CardImage({ card, className, compact, loading = 'lazy', selected }: Props) {
  const [failedUrl, setFailedUrl] = useState<string>();
  const [loadedUrl, setLoadedUrl] = useState<string>();
  const { imageUrl } = card;
  if (!imageUrl || failedUrl === imageUrl) {
    return (
      <CardTextOnly
        card={card}
        className={cn(
          'mc-art',
          selected && 'ring-2 ring-ring ring-offset-2 ring-offset-background',
          className
        )}
        compact={compact}
      />
    );
  }

  return (
    <div
      className={cn('mc-art aspect-[5/7] overflow-hidden', className)}
      data-loading={loadedUrl !== imageUrl || undefined}
      data-selected={selected || undefined}
    >
      <img
        alt={card.name}
        className="size-full object-contain"
        key={imageUrl}
        loading={loading}
        onError={() => setFailedUrl(imageUrl)}
        onLoad={() => setLoadedUrl(imageUrl)}
        ref={(image) => {
          if (image?.complete) {
            if (image.naturalWidth) setLoadedUrl(imageUrl);
            else setFailedUrl(imageUrl);
          }
        }}
        src={imageUrl}
      />
    </div>
  );
}
