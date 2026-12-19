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
 * Compact grid slots stay portrait. Side schemes open in their reading orientation.
 */
export default function CardImage({ card, className, compact, loading = 'lazy', selected }: Props) {
  const [failedUrl, setFailedUrl] = useState<string>();
  const [loadedUrl, setLoadedUrl] = useState<string>();
  const { imageUrl } = card;
  const scheme = card.type === 'player_side_scheme';
  const landscape = scheme && !compact;
  if (!imageUrl || failedUrl === imageUrl) {
    return (
      <CardTextOnly
        card={card}
        className={cn(
          'mc-art',
          landscape && 'aspect-[7/5]',
          selected && 'ring-2 ring-ring ring-offset-2 ring-offset-background',
          className
        )}
        compact={compact}
      />
    );
  }

  return (
    <div
      className={cn('mc-tilt rounded-lg', landscape ? 'aspect-[7/5]' : 'aspect-[5/7]', className)}
    >
      <div
        className="mc-art relative size-full overflow-hidden"
        data-loading={loadedUrl !== imageUrl || undefined}
        data-selected={selected || undefined}
      >
        <img
          alt={card.name}
          className={scheme && compact ? 'mc-scheme-portrait' : 'size-full object-contain'}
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
    </div>
  );
}
