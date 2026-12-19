import { ChevronDown, Layers } from 'lucide-react';

import CardGrid from '@/components/cards/CardGrid';

import type { BuilderCard } from '@/lib/builder-data';
import type { HeroSet } from '@/lib/heroSets';

export default function HeroSets({ extras, signature }: Props) {
  return (
    <div className="divide-y divide-border border-y">
      <details className="mc-disclosure">
        <summary>
          <Layers aria-hidden className="size-4 text-muted-foreground" />
          <span className="flex-1">{signature.name}</span>
          <span className="text-sm font-normal text-muted-foreground tabular-nums">
            {signature.count}
          </span>
          <ChevronDown aria-hidden className="size-4" />
        </summary>
        <div className="pb-3 text-sm">
          {signature.cards.map((card) => (
            <div className="flex justify-between gap-2 py-1" key={card.id}>
              {card.name}
              <span className="tabular-nums">×{card.quantity}</span>
            </div>
          ))}
        </div>
      </details>
      {extras.map(({ name, count, cards }) => (
        <details className="mc-disclosure" key={name}>
          <summary>
            <Layers aria-hidden className="size-4 text-ring" />
            <span className="flex-1">{name}</span>
            <span className="text-sm font-normal text-muted-foreground tabular-nums">{count}</span>
            <ChevronDown aria-hidden className="size-4" />
          </summary>
          <p className="mb-3 text-sm text-muted-foreground">
            Separate from your deck and sideboard. Not counted toward deck size.
          </p>
          <CardGrid
            cards={cards}
            className="grid-cols-2 pb-4 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-2"
            showSetQuantity
          />
        </details>
      ))}
    </div>
  );
}

type Props = {
  extras: HeroSet<BuilderCard>[];
  signature: HeroSet<BuilderCard>;
};
