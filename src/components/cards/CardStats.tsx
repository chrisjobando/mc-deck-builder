import { Star } from 'lucide-react';

import { printedStats } from '@/lib/cardFormatting';
import { cn } from '@/lib/utils';

import type { PrintedStats } from '@/lib/cardFormatting';

export default function CardStats({
  card,
  compact,
}: {
  card: PrintedStats & { type: string };
  compact?: boolean;
}) {
  const stats = printedStats(card);
  if (!stats.length) return null;
  return (
    <span className={cn('flex flex-wrap items-center', compact ? 'gap-1' : 'gap-1.5')}>
      {stats.map(({ damage, label, value }) => (
        <StatPill compact={compact} damage={damage} key={label} label={label} value={value} />
      ))}
    </span>
  );
}

export function StatPill({
  compact,
  damage,
  label,
  value,
}: {
  compact?: boolean;
  damage?: number;
  label: string;
  value: number | string | null | undefined;
}) {
  return (
    <span className={cn('mc-stat', compact ? 'mc-stat-compact' : 'min-w-16')} data-stat={label}>
      <span className="grid justify-items-center">
        {label}
        {damage && (
          <span
            aria-label={`${damage} consequential damage`}
            className="flex"
            role="img"
            title={`${damage} consequential damage`}
          >
            {Array.from({ length: damage }, (_, i) => (
              <Star
                aria-hidden
                className={compact ? 'size-2' : 'size-3'}
                key={i}
                strokeWidth={2.5}
              />
            ))}
          </span>
        )}
      </span>
      <span>{value}</span>
    </span>
  );
}
