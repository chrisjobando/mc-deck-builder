import { ArrowRightLeft, X } from 'lucide-react';

import { canMoveCopy } from '@/components/builder/useDeckBuilder';
import { CardDetails } from '@/components/cards/CardTile';
import QuantityControl from '@/components/cards/QuantityControl';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { MAX_SIDEBOARD } from '@/lib/deckRules';

import type { Ref } from 'react';

import type { Target, useDeckBuilder } from '@/components/builder/useDeckBuilder';
import type { BuilderCard } from '@/lib/builder-data';

export default function PoolDetails({
  builder: { dispatch, draft, saving, target },
  counts,
  max,
  onChange,
  onClose,
  pickup,
  selection: { card, drawer, trigger },
  sideCount,
}: Props) {
  const other = target === 'cards' ? 'sideboard' : 'cards';
  const label = target === 'cards' ? 'Deck' : 'Sideboard';
  const destination = other === 'cards' ? 'deck' : 'sideboard';
  const full = sideCount >= MAX_SIDEBOARD;
  const controls = (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t pt-3">
      <div className="flex items-center gap-3">
        <strong className="text-sm">{label}</strong>
        <QuantityControl
          count={counts[target]}
          disabled={saving}
          disableInc={counts[target] >= max || (target === 'sideboard' && full)}
          name={card.name}
          onDec={() => onChange(card.id, -1, target)}
          onInc={() => onChange(card.id, 1, target)}
        />
      </div>
      <button
        className="mc-action disabled:opacity-60"
        disabled={saving || !canMoveCopy(draft, card.id, target, max)}
        onClick={() => dispatch({ type: 'move', cardId: card.id, from: target, max })}
        type="button"
      >
        <ArrowRightLeft aria-hidden className="size-4" />
        Move one to {destination} ({counts[other]})
      </button>
      {full && (
        <p className="w-full text-sm text-muted-foreground">
          Sideboard full ({MAX_SIDEBOARD}/{MAX_SIDEBOARD})
        </p>
      )}
    </div>
  );
  function restoreFocus(event: Event) {
    event.preventDefault();
    trigger.focus({ preventScroll: true });
    onClose();
  }
  return drawer ? (
    <Drawer defaultOpen>
      <DrawerContent
        aria-describedby={undefined}
        className="mx-auto max-w-xl"
        data-pool-details
        onCloseAutoFocus={restoreFocus}
      >
        <DrawerHeader>
          <DrawerTitle>{card.name}</DrawerTitle>
          <DrawerClose
            aria-label="Close card details"
            className="ob-button mc-icon"
            data-variant="secondary"
          >
            <X className="size-4" />
          </DrawerClose>
        </DrawerHeader>
        <div className="grid gap-3 overflow-y-auto overscroll-contain p-4">
          <CardDetails card={card} />
        </div>
        <div className="shrink-0 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{controls}</div>
      </DrawerContent>
    </Drawer>
  ) : (
    <Dialog defaultOpen>
      <DialogContent
        aria-describedby={undefined}
        className="sm:max-w-2xl"
        data-pool-details
        onCloseAutoFocus={restoreFocus}
        ref={pickup}
      >
        <DialogTitle>{card.name}</DialogTitle>
        <CardDetails card={card} />
        {controls}
      </DialogContent>
    </Dialog>
  );
}

export type PoolSelection = {
  card: BuilderCard;
  drawer: boolean;
  trigger: HTMLButtonElement;
};

type Props = {
  builder: Pick<ReturnType<typeof useDeckBuilder>, 'dispatch' | 'draft' | 'saving' | 'target'>;
  counts: Record<Target, number>;
  max: number;
  onChange: (id: string, delta: 1 | -1, target: Target) => void;
  onClose: () => void;
  pickup: Ref<HTMLDivElement>;
  selection: PoolSelection;
  sideCount: number;
};
