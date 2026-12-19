import type { deckStats } from '@/lib/deckStats';

const PERCENT = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });
const RESOURCES = [
  ['energy', 'e', 'var(--color-aspect-justice)'],
  ['mental', 'm', 'var(--color-aspect-leadership)'],
  ['physical', 'p', 'var(--color-aspect-aggression)'],
  ['wild', 'w', 'var(--color-aspect-protection)'],
] as const;

export default function ResourceChart({
  counts,
}: {
  counts: ReturnType<typeof deckStats>['resources'];
}) {
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  let offset = 0;
  const segments = RESOURCES.map(([key, glyph, base]) => {
    const count = counts[key];
    const share = total ? count / total : 0;
    const color = `color-mix(in oklab, ${base} var(--resource-mix), var(--muted-foreground))`;
    const segment = { key, glyph, color, count, share, offset };
    offset += share;
    return segment;
  });
  return (
    <div className="space-y-2 [--resource-mix:82%] dark:[--resource-mix:62%]">
      <h4 className="font-semibold">Printed resources</h4>
      <div className="flex flex-wrap items-center justify-center gap-4 tabular-nums">
        <div className="relative grid size-28 shrink-0 place-items-center">
          <svg
            aria-hidden
            className="absolute inset-0 size-full -rotate-90"
            fill="none"
            strokeWidth="15"
            viewBox="0 0 100 100"
          >
            <circle cx="50" cy="50" r="42" stroke="var(--muted)" />
            {segments.map(({ key, color, offset, share }) => (
              <circle
                className="motion-safe:transition-[stroke-dasharray,stroke-dashoffset] motion-safe:duration-(--ob-menu) motion-safe:ease-(--ob-ease)"
                cx="50"
                cy="50"
                key={key}
                pathLength="100"
                r="42"
                stroke={color}
                strokeDasharray={`${share * 100} 100`}
                strokeDashoffset={-offset * 100}
              />
            ))}
          </svg>
          <span className="grid text-center">
            <strong className="text-2xl leading-tight">{total}</strong>
            <span className="text-xs text-muted-foreground">{total === 1 ? 'icon' : 'icons'}</span>
          </span>
        </div>
        <dl className="min-w-0 flex-[1_1_10rem] space-y-1.5">
          {segments.map(({ key, glyph, color, count, share }) => (
            <div className="flex items-center justify-between gap-1" key={key}>
              <dt className="flex items-center gap-1.5 capitalize">
                <span
                  aria-hidden
                  className="grid size-5 place-items-center rounded-full border text-xs"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${color} 24%, var(--card))`,
                    borderColor: color,
                  }}
                >
                  <span className="marvel-glyph">{glyph}</span>
                </span>
                {key}
              </dt>
              <dd className="flex items-baseline gap-1">
                <strong>{count}</strong>
                <span className="w-12 text-right text-xs text-muted-foreground">
                  {PERCENT.format(share)}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
