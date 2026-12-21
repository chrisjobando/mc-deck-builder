import { X } from 'lucide-react';

import { CardDetails } from '@/components/cards/CardTile';
import ResourcePips from '@/components/cards/ResourcePips';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

import type { BrowseCard } from '@/lib/builder-data';

export default function CompareCards({ cards, onChange }: Props) {
  return (
    <div className="ob-surface mc-panel sticky top-20 z-10 flex flex-wrap items-center gap-2 p-3">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3" role="status">
        {!cards.length && <span className="text-sm">Choose two cards</span>}
        {cards.map((card) => (
          <button
            aria-label={`Remove ${card.name} from comparison`}
            className="mc-action min-w-0 max-w-full"
            key={card.id}
            onClick={() => onChange(cards.filter((chosen) => chosen.id !== card.id))}
            type="button"
          >
            <span className="truncate">{card.name}</span>
            <X aria-hidden className="size-4 shrink-0" />
          </button>
        ))}
      </div>
      <Dialog>
        <DialogTrigger className="ob-button" disabled={cards.length !== 2}>
          Compare ({cards.length}/2)
        </DialogTrigger>
        <DialogContent aria-describedby={undefined} className="gap-3 p-3 sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Compare cards</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 sm:gap-6">
            {cards.map((card) => (
              <section className="min-w-0 space-y-3 [overflow-wrap:anywhere]" key={card.id}>
                <h3 className="font-semibold">{card.name}</h3>
                <CardDetails card={card} stacked>
                  <div className="flex flex-wrap gap-2 text-sm">
                    <ResourcePips card={card} showLabels />
                  </div>
                </CardDetails>
                <p className="text-xs text-muted-foreground">{card.packs.join(' · ')}</p>
              </section>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

type Props = { cards: BrowseCard[]; onChange: (cards: BrowseCard[]) => void };
