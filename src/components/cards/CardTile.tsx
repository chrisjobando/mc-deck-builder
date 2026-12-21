'use client';

import { Plus } from 'lucide-react';
import { useId, useState, useSyncExternalStore } from 'react';

import AspectChip from '@/components/cards/AspectChip';
import CardImage from '@/components/cards/CardImage';
import CardStats from '@/components/cards/CardStats';
import ResourcePips from '@/components/cards/ResourcePips';
import TypeChip from '@/components/cards/TypeChip';
import { useCardPickup } from '@/components/cards/useCardPickup';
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

import type { CSSProperties, ReactNode } from 'react';

import type { PrintedResources } from '@/components/cards/ResourcePips';
import type { PrintedStats } from '@/lib/cardFormatting';
import type { DeckCard } from '@/lib/db';

export function CardDetails({
  card,
  children,
  count,
  countLabel = 'deck',
  stacked,
}: Pick<Props, 'card' | 'count' | 'countLabel'> & { children?: ReactNode; stacked?: boolean }) {
  const landscape = card.type === 'player_side_scheme';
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
        {landscape && <CardStats card={card} />}
        {!!count && (
          <span className="mc-count">
            ×{count} in {countLabel}
          </span>
        )}
      </div>
      <div className={cn('grid gap-4', !landscape && !stacked && 'sm:grid-cols-[1fr_1.4fr]')}>
        <div className={cn('mx-auto w-full space-y-3', !landscape && 'max-w-64')}>
          <CardImage card={card} className="w-full" loading="eager" />
          {children}
        </div>
        <div className="space-y-3">
          {!landscape && <CardStats card={card} />}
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

type CardTileCard = PrintedStats &
  Pick<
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

function CopySelector({
  copies,
  index,
  onSelect,
}: {
  copies: readonly PrintedResources[];
  index: number;
  onSelect: (index: number) => void;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="sr-only">Inspect copies</legend>
      <div className="mc-segments grid w-full auto-cols-fr grid-flow-col gap-0.5 p-0.5">
        {copies.map((copy, position) => (
          <label
            className="min-h-11 min-w-0 cursor-pointer gap-0.5 px-0 py-1 leading-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
            key={position}
          >
            <input
              checked={index === position}
              className="sr-only"
              name={name}
              onChange={() => onSelect(position)}
              type="radio"
              value={position}
            />
            <span>
              <span className="sr-only">Copy </span>
              {position + 1}
            </span>
            <span className="flex items-center gap-0.5 text-base">
              <ResourcePips card={copy} />
            </span>
          </label>
        ))}
      </div>
      <div
        aria-live="polite"
        className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm"
      >
        <span className="text-muted-foreground tabular-nums">
          Copy {index + 1} of {copies.length}
        </span>
        <ResourcePips card={copies[index]} showLabels />
      </div>
    </fieldset>
  );
}

type Props = {
  action?: ReactNode;
  card: CardTileCard;
  /** A compact trigger can share the tile's hover preview and details dialog. */
  children?: ReactNode;
  className?: string;
  copies?: readonly (CardTileCard & PrintedResources)[];
  /** Current number of copies in the deck. If > 0, shown as a count badge. */
  count?: number;
  countLabel?: 'deck' | 'sideboard' | 'extra set';
  /** When true, the Add button is hidden / disabled (illegal, at max, unowned…). */
  disabled?: boolean;
  inline?: boolean;
  /** Optional callback when the Add button is clicked. If omitted, no Add button renders. */
  onAdd?: (card: CardTileCard) => void;
  ownedPackNames?: ReadonlySet<string>;
  packs?: readonly { name: string; quantity: number }[];
  selectedPacks?: ReadonlySet<string>;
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
  action,
  card,
  children,
  className,
  copies,
  count,
  countLabel = 'deck',
  disabled,
  inline,
  onAdd,
  ownedPackNames,
  packs,
  selectedPacks,
  showCaption,
  showSetQuantity,
}: Props) {
  const Wrapper = inline ? 'span' : 'div';
  const canHover = useSyncExternalStore(
    subscribeHover,
    () => hoverQuery?.matches ?? false,
    () => false
  );
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(false);
  const [index, setIndex] = useState(0);
  const { destination, trigger } = useCardPickup();
  const formattedText = preview && card.text ? formatCardText(card.text) : '';
  const traits = preview ? formatTraits(card.traits) : [];
  const canAdd = !!onAdd && !disabled;
  const inDeck = count && count > 0 ? count : 0;
  const stackSize = copies?.length ?? card.quantity;
  const included = selectedPacks?.size
    ? packs?.filter(({ name }) => selectedPacks.has(name))
    : packs;
  const acrossPacks = included && included.length > 1;
  const quantity = acrossPacks ? included.reduce((sum, pack) => sum + pack.quantity, 0) : stackSize;
  let ownership: string | null = null;
  if (ownedPackNames?.size && packs?.length) {
    const total = packs.reduce((sum, pack) => sum + pack.quantity, 0);
    const owned = packs.reduce(
      (sum, pack) => sum + (ownedPackNames.has(pack.name) ? pack.quantity : 0),
      0
    );
    ownership = `${owned} of ${total} owned`;
  }
  const active = copies?.[index];
  const stacked = copies && stackSize > 1 && !acrossPacks;
  const countDescription = inDeck
    ? `, ${inDeck} in ${countLabel}`
    : acrossPacks
      ? `, ${quantity} copies across ${included.length} packs`
      : stacked
        ? `, ${quantity} copies`
        : '';

  const detailsButton = (
    <button
      aria-haspopup="dialog"
      aria-label={
        children
          ? undefined
          : `${card.name} — open details${countDescription}${ownership ? `, ${ownership}` : ''}`
      }
      className={cn(
        'group relative block w-full rounded-lg text-left focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ring',
        disabled && 'opacity-60',
        className
      )}
      onClick={() => {
        setIndex(0);
        setPreview(false);
        setOpen(true);
      }}
      ref={trigger}
      type="button"
    >
      {children ??
        (copies ? (
          <div className="mc-card-stack" data-lifted={open}>
            {copies.map((copy, position) => {
              const depth = open && position > index ? position - 1 : position;
              const style: CSSProperties & { '--depth': number; '--offset': string } = {
                '--depth': depth,
                '--offset': `${depth * Math.min(4, 12 / Math.max(1, stackSize - 1))}px`,
              };
              return (
                <div
                  aria-hidden
                  className="mc-stack-copy"
                  data-current={index === position}
                  key={`${copy.id}-${position}`}
                  style={style}
                >
                  <CardImage card={copy} className="w-full" compact />
                </div>
              );
            })}
          </div>
        ) : (
          <CardImage card={card} className="w-full" compact selected={inDeck > 0} />
        ))}
      {!children && !showCaption && (inDeck > 0 || showSetQuantity) && (
        <span className="mc-count absolute right-2 bottom-2">×{inDeck || quantity}</span>
      )}
      {!children && showCaption && (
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
              ×{inDeck || quantity}
            </span>
          )}
        </span>
      )}
      {ownership && (
        <span className="block text-xs font-medium text-muted-foreground tabular-nums">
          {ownership}
        </span>
      )}
    </button>
  );

  return (
    <>
      <Wrapper className="relative min-w-0">
        {canHover ? (
          <HoverCard
            onOpenChange={(next) => {
              // A delayed focus preview must not cover a dialog opened in the meantime.
              if (next && (open || trigger.current?.closest('[aria-hidden="true"]'))) return;
              setPreview(next);
            }}
            open={preview && !open}
            openDelay={250}
          >
            <HoverCardTrigger asChild>{detailsButton}</HoverCardTrigger>
            <HoverCardContent
              align="start"
              className="space-y-2"
              side={children ? 'left' : 'right'}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <AspectChip aspect={displayAspect(card)} size="xs" />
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
              <CardStats card={card} />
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
        {action}
      </Wrapper>

      <Dialog onOpenChange={setOpen} open={open}>
        <DialogContent
          aria-describedby={undefined}
          className="sm:max-w-2xl"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus({ preventScroll: true });
          }}
          ref={destination}
        >
          <DialogHeader>
            <DialogTitle>{card.name}</DialogTitle>
          </DialogHeader>
          <CardDetails card={active ?? card} count={inDeck} countLabel={countLabel}>
            {stacked && <CopySelector copies={copies} index={index} onSelect={setIndex} />}
            {acrossPacks && active && (
              <div className="flex flex-wrap justify-center gap-2 text-sm">
                <ResourcePips card={active} showLabels />
              </div>
            )}
          </CardDetails>
          {packs && packs.length > 0 && (
            <section aria-label="Available in" className="min-w-0 space-y-3 border-t pt-4">
              <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold">
                Available in
                <span className="mc-count">
                  {selectedPacks?.size ? (
                    `${quantity} ${quantity === 1 ? 'copy' : 'copies'} in selection`
                  ) : (
                    <>
                      {acrossPacks && `${quantity} copies · `}
                      {packs.length} {packs.length === 1 ? 'pack' : 'packs'}
                    </>
                  )}
                </span>
                {ownership && <span className="text-sm text-muted-foreground">{ownership}</span>}
              </h3>
              <ol className="grid gap-x-5 divide-y divide-border/60 text-sm sm:grid-cols-2">
                {packs.map(({ name, quantity }) => (
                  <li
                    className={cn(
                      'flex items-baseline justify-between gap-2 py-2',
                      selectedPacks?.has(name) && 'font-semibold text-ring'
                    )}
                    key={name}
                  >
                    <span>
                      {selectedPacks?.has(name) && <span className="sr-only">Selected: </span>}
                      {name}
                      {ownedPackNames?.has(name) && (
                        <span className="text-xs text-(--ob-success)"> · Owned</span>
                      )}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">×{quantity}</span>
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
