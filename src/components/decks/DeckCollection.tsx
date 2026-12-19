import { Check, ChevronRight } from 'lucide-react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

import type { DeckOwnership } from '@/lib/deckLibrary';

export default function DeckCollection({
  name,
  ownership,
}: {
  name: string;
  ownership: DeckOwnership;
}) {
  if (!ownership) return null;
  if (ownership.unavailable) {
    return <p className="text-sm text-muted-foreground">Collection check unavailable</p>;
  }
  const { missing, missingHero } = ownership;
  const count = missing.reduce((sum, card) => sum + card.quantity - card.owned, 0);
  if (!count && !missingHero) {
    return (
      <p className="flex items-center gap-1 text-sm font-medium">
        <Check aria-hidden className="size-4" /> All cards owned
      </p>
    );
  }
  const label = [
    missingHero && 'hero kit',
    count > 0 && `${count} ${count === 1 ? 'copy' : 'copies'}`,
  ]
    .filter(Boolean)
    .join(' + ');
  return (
    <Dialog>
      <DialogTrigger className="mc-action relative text-sm">
        Missing {label}
        <span className="sr-only"> for {name}</span>
        <ChevronRight aria-hidden className="size-4 shrink-0" />
      </DialogTrigger>
      <DialogContent className="flex max-h-[85dvh] flex-col gap-3 overflow-hidden sm:max-w-lg">
        <DialogTitle className="pr-10">Missing from your collection</DialogTitle>
        <DialogDescription className="[overflow-wrap:anywhere]">
          {name} · Includes the hero kit, main deck and sideboard. Reprints count together.
        </DialogDescription>
        <ul className="min-h-0 divide-y overflow-y-auto overscroll-contain text-sm">
          {missingHero && (
            <li className="py-3">
              <strong>{missingHero.name} hero kit</strong>
              <p className="text-muted-foreground">{missingHero.pack}</p>
            </li>
          )}
          {missing.map((card) => (
            <li className="space-y-1 py-3" key={card.id}>
              <div className="flex flex-wrap justify-between gap-x-3">
                <strong>{card.name}</strong>
                <span className="tabular-nums">
                  {card.owned} of {card.quantity} owned
                </span>
              </div>
              <p className="text-muted-foreground">
                {card.products
                  .map((pack) => `${pack.name} ×${pack.copies}${pack.owned ? ' (owned)' : ''}`)
                  .join(' · ') || 'Pack information unavailable'}
              </p>
            </li>
          ))}
        </ul>
        <a className="mc-action self-start" href="/collection">
          Manage collection
        </a>
      </DialogContent>
    </Dialog>
  );
}
