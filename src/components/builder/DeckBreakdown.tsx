import { ChartColumn, ChevronDown } from 'lucide-react';
import { memo, useState } from 'react';

import { getDeckStats } from '@/components/builder/deckAnalysis';
import OpeningHand from '@/components/builder/OpeningHand';
import AspectBreakdown from '@/components/cards/AspectBreakdown';
import CostCurveChart from '@/components/cards/CostCurveChart';
import ResourceChart from '@/components/cards/ResourceChart';
import { formatType } from '@/lib/cardFormatting';

import type { BuilderCard } from '@/lib/builder-data';
import type { DeckJson } from '@/lib/types';

export default memo(function DeckBreakdown({ cards, handSize, kit, lookup, pile }: Props) {
  const stats = getDeckStats(cards, lookup, kit, pile);
  return <DeckStatistics handSize={handSize} stats={stats} />;
});

export function DeckStatistics({
  expandOnDesktop,
  handSize,
  stats,
}: {
  expandOnDesktop?: boolean;
  handSize: number | null;
  stats: ReturnType<typeof getDeckStats>;
}) {
  const [mounted, setMounted] = useState(false);
  return (
    <details
      className="mc-disclosure"
      onToggle={(event) => {
        if (event.currentTarget.open) setMounted(true);
      }}
      ref={expandOnDesktop ? openOnDesktop : undefined}
    >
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
      {!mounted ? null : !stats ? (
        <p className="ob-notice" data-kind="error">
          Statistics unavailable because the deck contains unknown cards.
        </p>
      ) : (
        <div className="space-y-4 pb-3 text-sm">
          <OpeningHand pile={stats.pile} size={handSize} />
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
          <ResourceChart counts={stats.resources} />
          {Object.keys(stats.aspects).length > 0 && (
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
  handSize: number | null;
  kit: BuilderCard[];
  lookup: ReadonlyMap<string, BuilderCard>;
  pile?: BuilderCard[] | null;
};

export { getDeckStats };

function openOnDesktop(element: HTMLDetailsElement | null) {
  if (element) element.open = window.matchMedia('(min-width: 64rem)').matches;
}
