import { cn } from '@/lib/utils';

import type { Aspect } from '@/lib/db';

type Props = {
  className?: string;
  /** Map of aspect → card count. Aspects with 0 are dropped from the bar. */
  counts: Partial<Record<Aspect, number>>;
};

const ORDER: Aspect[] = ['Aggression', 'Justice', 'Leadership', 'Protection', 'Pool', 'Basic'];

/**
 * Horizontal stacked bar visualizing how many cards in a deck belong to each
 * aspect. Segment colors come from `--color-aspect-{slug}` CSS variables.
 * Renders nothing when total = 0.
 */
export default function AspectBreakdown({ className, counts }: Props) {
  const total = ORDER.reduce((s, a) => s + (counts[a] ?? 0), 0);
  if (total === 0) return null;

  const segments = ORDER.map((aspect) => ({
    aspect,
    count: counts[aspect] ?? 0,
  })).filter((s) => s.count > 0);

  return (
    <div className={cn('space-y-2', className)}>
      <div aria-hidden className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
        {segments.map(({ aspect, count }) => (
          <div
            className="h-full"
            key={aspect}
            style={{
              backgroundColor: `var(--color-aspect-${aspect.toLowerCase()}, var(--color-aspect-basic))`,
              width: `${(count / total) * 100}%`,
            }}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono text-muted-foreground">
        {segments.map(({ aspect, count }) => (
          <div className="flex items-center gap-1.5" key={aspect}>
            <span
              aria-hidden
              className="size-2 rounded-full"
              style={{
                backgroundColor: `var(--color-aspect-${aspect.toLowerCase()}, var(--color-aspect-basic))`,
              }}
            />
            <span>
              {aspect} <span className="text-foreground">{count}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
