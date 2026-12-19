import { Minus, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Props = {
  count: number;
  disabled?: boolean;
  disableInc?: boolean;
  layout?: 'deck' | 'pool';
  name: string;
  onDec: () => void;
  onInc: () => void;
};

export default function QuantityControl({
  count,
  disabled,
  disableInc,
  layout,
  name,
  onDec,
  onInc,
}: Props) {
  const deck = layout === 'deck';
  const size = cn(
    layout && 'size-9 min-h-9 pointer-coarse:size-11',
    deck &&
      'size-8 min-h-8 border-transparent bg-transparent shadow-none enabled:hover:bg-secondary disabled:opacity-35'
  );
  return (
    <div
      aria-label={`${name} copies`}
      className={cn(
        'flex shrink-0 items-center justify-between gap-1',
        deck && 'gap-0',
        !layout && 'rounded-lg bg-card'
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
        variant={deck ? 'secondary' : undefined}
      >
        <Plus className="size-4" />
      </Button>
    </div>
  );
}
