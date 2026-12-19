import { ChartColumn, ChevronDown } from 'lucide-react';

import AspectBreakdown from '@/components/cards/AspectBreakdown';
import CostCurveChart from '@/components/cards/CostCurveChart';
import { formatType } from '@/lib/cardFormatting';
import { deckStats } from '@/lib/deckStats';

import type { BuilderCard } from '@/lib/builder-data';
import type { DeckJson } from '@/lib/types';

export default function DeckBreakdown({ cards, kit, lookup }: Props) {
  const stats = cards.every(({ cardId }) => lookup.has(cardId))
    ? deckStats(cards, lookup, kit)
    : null;
  return (
    <details className="mc-disclosure">
      <summary>
        <ChartColumn aria-hidden className="size-4 text-muted-foreground" />
        <span className="flex-1">Deck statistics</span>
        {stats && stats.averageCost !== null && (
          <span className="text-sm font-normal text-muted-foreground tabular-nums">
            Avg. {stats.averageCost.toFixed(1)}
          </span>
        )}
        <ChevronDown aria-hidden className="size-4" />
      </summary>
      {!stats ? (
        <p className="ob-notice" data-kind="error">
          Remove unknown cards to see deck statistics.
        </p>
      ) : (
        <div className="space-y-4 pb-3 text-sm">
          <div className="space-y-2">
            <h4 className="font-semibold">Card types including signatures</h4>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(stats.types)
                .sort(([a], [b]) => a.localeCompare(b, 'en'))
                .map(([type, count]) => (
                  <span className="mc-badge" key={type}>
                    {formatType(type)} <strong className="tabular-nums">{count}</strong>
                  </span>
                ))}
            </div>
          </div>
          <h4 className="font-semibold">Cost curve</h4>
          <CostCurveChart counts={stats.costs} heightClass="h-16" />
          <h4 className="font-semibold">Printed resources</h4>
          <dl className="grid grid-cols-2 gap-2">
            {RESOURCES.map(([key, glyph]) => (
              <div className="mc-stat" key={key}>
                <dt className="flex items-center gap-1.5 capitalize">
                  <span aria-hidden className="marvel-glyph text-base text-ring">
                    {glyph}
                  </span>
                  {key}
                </dt>
                <dd>{stats.resources[key]}</dd>
              </div>
            ))}
          </dl>
          {cards.length > 0 && (
            <div className="space-y-2">
              <h4 className="font-semibold">Chosen cards by aspect</h4>
              <AspectBreakdown counts={stats.aspects} />
            </div>
          )}
        </div>
      )}
    </details>
  );
}

type Props = {
  cards: DeckJson;
  kit: BuilderCard[];
  lookup: ReadonlyMap<string, BuilderCard>;
};

const RESOURCES = [
  ['energy', 'e'],
  ['mental', 'm'],
  ['physical', 'p'],
  ['wild', 'w'],
] as const;
