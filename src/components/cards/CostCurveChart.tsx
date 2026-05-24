import { COST_BUCKETS } from '@/lib/cardFormatting';
import { cn } from '@/lib/utils';

type Props = {
  className?: string;
  /** Map cost-bucket index (0..4) → count. Index 4 is "4+". */
  counts: Record<number, number>;
  /** Height of the chart in Tailwind units. Defaults to `h-24`. */
  heightClass?: string;
};

/**
 * Cost-curve histogram with one bar per `COST_BUCKETS` entry (0, 1, 2, 3, 4+).
 * Pure CSS/divs — no chart lib. Bars scale to the tallest bucket.
 */
export default function CostCurveChart({ className, counts, heightClass = 'h-24' }: Props) {
  const values = COST_BUCKETS.map((i) => counts[i] ?? 0);
  const max = Math.max(1, ...values);

  return (
    <div className={cn('w-full space-y-2', className)}>
      <div className={cn('flex w-full items-end gap-1.5', heightClass)}>
        {values.map((n, i) => {
          const pct = (n / max) * 100;
          return (
            <div className="flex flex-1 flex-col items-stretch justify-end" key={i}>
              <div
                aria-hidden
                className="rounded-t-sm bg-primary transition-all"
                style={{ height: `${Math.max(pct, n > 0 ? 6 : 2)}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex w-full gap-1.5 text-center text-[10px] font-mono text-muted-foreground">
        {COST_BUCKETS.map((bucket, i) => (
          <div className="flex-1" key={i}>
            <div className="font-semibold text-foreground">{values[i]}</div>
            <div>{bucket === 4 ? '4+' : bucket}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
