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
 * Neutral pill for a Marvel Champions card type.
 *
 * Marvel Champions does not assign canonical colors to card types (only to
 * aspects), so this chip is intentionally monochrome. The type label is
 * rendered via `formatType` (snake_case → Title Case).
 */
export default function TypeChip({ className, size = 'sm', type }: Props) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border border-border/60 bg-muted/60 font-semibold tracking-wide text-muted-foreground',
        size === 'xs' ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-1 text-xs',
        className
      )}
    >
      {formatType(type)}
    </span>
  );
}
