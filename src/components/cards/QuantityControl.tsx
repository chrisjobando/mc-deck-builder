import { Minus, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Props = {
  compact?: boolean;
  count: number;
  disabled?: boolean;
  disableInc?: boolean;
  name: string;
  onDec: () => void;
  onInc: () => void;
};

export default function QuantityControl({
  compact,
  count,
  disabled,
  disableInc,
  name,
  onDec,
  onInc,
}: Props) {
  const size = compact ? 'size-9 min-h-9 pointer-coarse:size-11' : undefined;
  return (
    <div
      aria-label={`${name} copies`}
      className={cn(
        'flex shrink-0 items-center justify-between gap-1',
        !compact && 'rounded-lg bg-card'
      )}
      role="group"
    >
      <Button
        aria-label={`Remove one copy of ${name}`}
        className={size}
        disabled={disabled || count === 0}
        onClick={onDec}
        size="icon"
        variant="secondary"
      >
        <Minus className="size-4" />
      </Button>
      <span aria-live="polite" className="min-w-5 text-center text-sm font-semibold tabular-nums">
        {count}
      </span>
      <Button
        aria-label={`Add one copy of ${name}`}
        className={size}
        disabled={disabled || disableInc}
        onClick={onInc}
        size="icon"
      >
        <Plus className="size-4" />
      </Button>
    </div>
  );
}
