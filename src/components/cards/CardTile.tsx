'use client';

import { Plus } from 'lucide-react';
import { useRef, useState, useSyncExternalStore } from 'react';

import AspectChip from '@/components/cards/AspectChip';
import CardImage from '@/components/cards/CardImage';
import TypeChip from '@/components/cards/TypeChip';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import { displayAspect, formatCardText, formatCost, formatTraits } from '@/lib/cardFormatting';
import { cn } from '@/lib/utils';

import type { DeckCard } from '@/lib/db';

export function CardDetails({
  card,
  count,
  countLabel = 'deck',
}: Pick<Props, 'card' | 'count' | 'countLabel'>) {
  const traits = formatTraits(card.traits);
  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <AspectChip aspect={displayAspect(card)} size="xs" />
        <TypeChip size="xs" type={card.type} />
        {card.cost !== null && (
          <span className="font-mono text-xs text-muted-foreground">
            Cost {formatCost(card.cost)}
          </span>
        )}
        {card.isUnique && (
          <span className="mc-badge" data-size="xs">
            Unique
          </span>
        )}
        {!!count && (
          <span className="mc-count">
            ×{count} in {countLabel}
          </span>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_1.4fr]">
        <CardImage card={card} className="mx-auto w-full max-w-64" loading="eager" />
        <div className="space-y-3">
          {traits.length > 0 && (
            <div className="text-sm text-muted-foreground italic">{traits.join(' · ')}</div>
          )}
          {card.text && (
            <div
              className="text-sm leading-relaxed text-foreground"
              dangerouslySetInnerHTML={{ __html: formatCardText(card.text) }}
            />
          )}
        </div>
      </div>
    </>
  );
}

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
  countLabel?: 'deck' | 'sideboard';
  /** When true, the Add button is hidden / disabled (illegal, at max, unowned…). */
  disabled?: boolean;
  /** Optional callback when the Add button is clicked. If omitted, no Add button renders. */
  onAdd?: (card: CardTileCard) => void;
  packs?: readonly string[];
  showCaption?: boolean;
  /** Show printed copies when there is no deck count. */
  showSetQuantity?: boolean;
};

/**
 * Card grid tile. Used in `/browse` and the builder's pool pane.
 *
 * Interaction:
 *  - **Hover/focus** opens a `HoverCard` showing card text, traits, and chips.
 *  - **Click** opens a `Dialog` with a larger image, full info, and an Add button
 *    (when `onAdd` is provided).
 *  - Add is a separate button, never nested inside the details trigger.
 */
export default function CardTile({
  card,
  className,
  count,
  countLabel = 'deck',
  disabled,
  onAdd,
  packs,
  showCaption,
  showSetQuantity,
}: Props) {
  const canHover = useSyncExternalStore(
    subscribeHover,
    () => hoverQuery?.matches ?? false,
    () => false
  );
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const aspect = displayAspect(card);
  const formattedText = card.text ? formatCardText(card.text) : '';
  const traits = formatTraits(card.traits);
  const canAdd = !!onAdd && !disabled;
  const inDeck = count && count > 0 ? count : 0;

  const detailsButton = (
    <button
      aria-label={`${card.name} — open details${inDeck ? `, ${inDeck} in ${countLabel}` : ''}`}
      className={cn(
        'group relative block w-full rounded-lg text-left focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ring',
        disabled && 'opacity-60',
        className
      )}
      onClick={() => {
        setPreview(false);
        setOpen(true);
      }}
      ref={trigger}
      type="button"
    >
      <CardImage card={card} className="w-full" compact selected={inDeck > 0} />
      {!showCaption && (inDeck > 0 || showSetQuantity) && (
        <span className="mc-count absolute right-2 bottom-2">×{inDeck || card.quantity}</span>
      )}
      {showCaption && (
        <span className="mt-2 flex items-baseline gap-2 text-sm font-semibold">
          <span className="min-w-0 flex-1 leading-snug break-words group-hover:text-ring">
            {card.name}
          </span>
          {(showSetQuantity || inDeck > 0) && (
            <span
              className={cn(
                'mc-count px-1.5',
                !inDeck && 'border-border bg-card text-muted-foreground'
              )}
            >
              ×{inDeck || card.quantity}
            </span>
          )}
        </span>
      )}
    </button>
  );

  return (
    <>
      <div className="relative min-w-0">
        {canHover ? (
          <HoverCard onOpenChange={setPreview} open={preview && !open} openDelay={250}>
            <HoverCardTrigger asChild>{detailsButton}</HoverCardTrigger>
            <HoverCardContent align="start" className="space-y-2" side="right">
              <div className="flex flex-wrap items-center gap-1.5">
                <AspectChip aspect={aspect} size="xs" />
                <TypeChip size="xs" type={card.type} />
                {card.isUnique ? (
                  <span className="mc-badge" data-size="xs">
                    Unique
                  </span>
                ) : null}
                {inDeck > 0 ? (
                  <span className="mc-count">
                    ×{inDeck} in {countLabel}
                  </span>
                ) : null}
              </div>
              <div className="text-sm font-semibold">{card.name}</div>
              {traits.length > 0 ? (
                <div className="text-sm text-muted-foreground italic">{traits.join(' · ')}</div>
              ) : null}
              {formattedText ? (
                <div
                  className="text-sm leading-relaxed text-foreground"
                  dangerouslySetInnerHTML={{ __html: formattedText }}
                />
              ) : null}
            </HoverCardContent>
          </HoverCard>
        ) : (
          detailsButton
        )}
        {canAdd && (
          <button
            aria-label={`Add ${card.name} to deck`}
            className="ob-button mc-icon absolute top-1.5 right-1.5"
            onClick={() => onAdd(card)}
            type="button"
          >
            <Plus className="size-4" />
          </button>
        )}
      </div>

      <Dialog onOpenChange={setOpen} open={open}>
        <DialogContent
          aria-describedby={undefined}
          className="sm:max-w-2xl"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus({ preventScroll: true });
          }}
        >
          <DialogHeader>
            <DialogTitle>{card.name}</DialogTitle>
          </DialogHeader>
          <CardDetails card={card} count={inDeck} countLabel={countLabel} />
          {packs && packs.length > 0 && (
            <section aria-label="Available in" className="min-w-0 space-y-3 border-t pt-4">
              <h3 className="flex items-center gap-2 text-base font-semibold">
                Available in
                <span className="mc-count">
                  {packs.length} {packs.length === 1 ? 'pack' : 'packs'}
                </span>
              </h3>
              <ol className="flex flex-wrap gap-2">
                {packs.map((pack) => (
                  <li className="mc-badge" key={pack}>
                    {pack}
                  </li>
                ))}
              </ol>
            </section>
          )}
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

const hoverQuery =
  typeof window === 'undefined' ? null : window.matchMedia('(hover: hover) and (pointer: fine)');

function subscribeHover(notify: () => void) {
  hoverQuery?.addEventListener('change', notify);
  return () => hoverQuery?.removeEventListener('change', notify);
}
