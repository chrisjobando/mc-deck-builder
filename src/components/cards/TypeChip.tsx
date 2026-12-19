import { formatType } from '@/lib/cardFormatting';
import { cn } from '@/lib/utils';

type Props = {
  className?: string;
  /** Compact `xs` vs default `sm`. Defaults to `sm`. */
  size?: 'sm' | 'xs';
  /** Card type code (e.g. `ally`, `event`, `player_side_scheme`). */
  type: string;
};

/**
 * Neutral badge for a Marvel Champions card type.
 *
 * Marvel Champions does not assign canonical colors to card types (only to
 * aspects), so this chip is intentionally monochrome. The type label is
 * rendered via `formatType` (snake_case → Title Case).
 */
export default function TypeChip({ className, size = 'sm', type }: Props) {
  return (
    <span className={cn('mc-badge', className)} data-size={size}>
      {formatType(type)}
    </span>
  );
}
