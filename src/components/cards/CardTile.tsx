'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';

import AspectChip from '@/components/cards/AspectChip';
import CardImage from '@/components/cards/CardImage';
import TypeChip from '@/components/cards/TypeChip';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import { displayAspect, formatCardText, formatTraits } from '@/lib/cardFormatting';
import { cn } from '@/lib/utils';

import type { DeckCard } from '@/lib/db';

type CardTileCard = Pick<
  DeckCard,
  | 'aspect'
  | 'cost'
  | 'heroId'
  | 'id'
  | 'imageUrl'
  | 'isUnique'
  | 'name'
  | 'quantity'
  | 'text'
  | 'traits'
  | 'type'
>;

type Props = {
  card: CardTileCard;
  className?: string;
  /** Current number of copies in the deck. If > 0, shown as a count badge. */
  count?: number;
  /** When true, the Add button is hidden / disabled (illegal, at max, unowned…). */
  disabled?: boolean;
  /** Optional callback when the Add button is clicked. If omitted, no Add button renders. */
  onAdd?: (card: CardTileCard) => void;
  /**
   * Show the card's set quantity (copies printed in the product) in the
   * bottom-right when there's no deck count. Used on browse / hero pages where
   * there's no deck context.
   */
  showSetQuantity?: boolean;
};

/**
 * Card grid tile. Used in `/browse` and the builder's pool pane.
 *
 * Interaction:
 *  - **Hover/focus** opens a `HoverCard` showing card text, traits, and chips.
 *  - **Click** opens a `Dialog` with a larger image, full info, and an Add button
 *    (when `onAdd` is provided).
 *  - Add button on the tile itself is a separate click target with `stopPropagation`.
 */
export default function CardTile({
  card,
  className,
  count,
  disabled,
  onAdd,
  showSetQuantity,
}: Props) {
  const [open, setOpen] = useState(false);
  const aspect = displayAspect(card);
  const formattedText = card.text ? formatCardText(card.text) : '';
  const traits = formatTraits(card.traits);
  const canAdd = !!onAdd && !disabled;
  const inDeck = count && count > 0 ? count : 0;

  return (
    <>
      <HoverCard openDelay={250}>
        <HoverCardTrigger asChild>
          <button
            aria-label={`${card.name} — open details`}
            className={cn(
              'group relative block w-full overflow-hidden rounded-lg text-left ring-offset-background transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
              disabled ? 'opacity-60' : 'hover:scale-[1.02]',
              className
            )}
            onClick={() => setOpen(true)}
            type="button"
          >
            <CardImage card={card} compact />
            {/* No cost badge over real art — the card image already shows the
                cost. CardTextOnly renders its own cost circle when imageUrl
                is null (no art to read it from). */}
            {/* Bottom-right: deck count (primary) takes priority; otherwise the
                card's set quantity (neutral) when requested. */}
            {inDeck > 0 ? (
              <span className="absolute bottom-1.5 right-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 font-mono text-xs font-bold text-primary-foreground shadow-sm">
                ×{inDeck}
              </span>
            ) : showSetQuantity && card.quantity != null ? (
              <span className="absolute bottom-1.5 right-1.5 flex h-6 min-w-6 items-center justify-center rounded-full border border-border bg-background/90 px-1.5 font-mono text-xs font-semibold text-foreground shadow-sm backdrop-blur">
                ×{card.quantity}
              </span>
            ) : null}
            {/* Add affordance, top-right on hover */}
            {canAdd ? (
              <span
                aria-hidden
                className="absolute right-1.5 top-1.5 inline-flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground opacity-0 shadow-sm transition group-hover:opacity-100"
                onClick={(e) => {
                  e.stopPropagation();
                  onAdd?.(card);
                }}
                role="button"
              >
                <Plus className="size-4" />
              </span>
            ) : null}
          </button>
        </HoverCardTrigger>
        <HoverCardContent align="start" className="space-y-2" side="right">
          <div className="flex flex-wrap items-center gap-1.5">
            <AspectChip aspect={aspect} size="xs" />
            <TypeChip size="xs" type={card.type} />
            {card.isUnique ? (
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Unique
              </span>
            ) : null}
            {inDeck > 0 ? (
              <span className="ml-auto rounded-full bg-primary px-2 py-0.5 font-mono text-[11px] font-bold text-primary-foreground">
                ×{inDeck} in deck
              </span>
            ) : null}
          </div>
          <div className="text-sm font-semibold">{card.name}</div>
          {traits.length > 0 ? (
            <div className="italic text-[11px] text-muted-foreground">{traits.join(' · ')}</div>
          ) : null}
          {formattedText ? (
            <div
              className="text-[12px] leading-relaxed text-foreground"
              dangerouslySetInnerHTML={{ __html: formattedText }}
            />
          ) : null}
        </HoverCardContent>
      </HoverCard>

      <Dialog onOpenChange={setOpen} open={open}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{card.name}</DialogTitle>
            <DialogDescription asChild>
              <div className="flex flex-wrap items-center gap-1.5">
                <AspectChip aspect={aspect} size="xs" />
                <TypeChip size="xs" type={card.type} />
                {card.cost != null ? (
                  <span className="font-mono text-xs text-muted-foreground">Cost {card.cost}</span>
                ) : null}
                {card.isUnique ? (
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Unique
                  </span>
                ) : null}
                {inDeck > 0 ? (
                  <span className="rounded-full bg-primary px-2 py-0.5 font-mono text-[11px] font-bold text-primary-foreground">
                    ×{inDeck} in deck
                  </span>
                ) : null}
              </div>
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-[1fr_1.4fr]">
            <CardImage card={card} loading="eager" />
            <div className="space-y-3">
              {traits.length > 0 ? (
                <div className="italic text-sm text-muted-foreground">{traits.join(' · ')}</div>
              ) : null}
              {formattedText ? (
                <div
                  className="text-sm leading-relaxed text-foreground"
                  dangerouslySetInnerHTML={{ __html: formattedText }}
                />
              ) : null}
            </div>
          </div>
          {onAdd ? (
            <DialogFooter>
              <Button
                disabled={disabled}
                onClick={() => {
                  onAdd(card);
                  setOpen(false);
                }}
              >
                <Plus className="size-4" />
                Add to deck
              </Button>
            </DialogFooter>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

export type { CardTileCard };
