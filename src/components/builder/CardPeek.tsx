import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import CardImage from '@/components/cards/CardImage';

import type { Ref } from 'react';

import type { BuilderCard } from '@/lib/builder-data';

export default function CardPeek({ onDismiss, peek, pickingUp, ref }: Props) {
  const [shown, setShown] = useState<ReturnType<typeof placeCard>>(null);

  useEffect(() => {
    if (peek?.row === shown?.row) return;
    const timer = window.setTimeout(
      () => {
        setShown(peek ? placeCard(peek) : null);
      },
      !peek ? 150 : shown ? 35 : 140
    );
    return () => window.clearTimeout(timer);
  }, [peek, shown]);

  useEffect(() => {
    if (!peek) return;
    const row = peek.row;
    function dismiss() {
      onDismiss(null);
    }
    function scroll() {
      // Tabbing can scroll the newly focused row into view before the draw starts.
      if (shown?.row !== row && row.contains(document.activeElement)) return;
      dismiss();
    }
    function keyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') dismiss();
    }
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', dismiss);
    window.addEventListener('blur', dismiss);
    window.addEventListener('keydown', keyDown);
    return () => {
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('blur', dismiss);
      window.removeEventListener('keydown', keyDown);
    };
  }, [peek, shown, onDismiss]);

  if (!shown) return null;
  return createPortal(
    <div
      aria-hidden
      className="mc-card-peek pointer-events-none fixed top-0 left-0 z-30"
      data-above={shown.above}
      data-open={!!peek}
      ref={ref}
      style={{ ...shown.style, visibility: pickingUp ? 'hidden' : undefined }}
    >
      <CardImage
        card={shown.card}
        className="w-full bg-card shadow-xl"
        key={shown.card.id}
        loading="eager"
      />
    </div>,
    document.body
  );
}

export type Peek = { card: BuilderCard; row: HTMLLIElement };

type Props = {
  onDismiss: (peek: null) => void;
  peek: Peek | null;
  pickingUp: boolean;
  ref: Ref<HTMLDivElement>;
};

function placeCard({ card, row }: Peek) {
  if (!row.isConnected) return null;
  const bounds = row.getBoundingClientRect();
  const controls = row.querySelector('[role="group"]')?.getBoundingClientRect();
  if (!controls || bounds.bottom < 0 || bounds.top > innerHeight) return null;
  // Draw toward the larger gap, keeping the selected row and the stepper column clear.
  const toolbar = row.closest('section')?.querySelector('[data-pool-toolbar]');
  const toolbarBottom = toolbar?.getBoundingClientRect().bottom ?? 80;
  const belowSpace = innerHeight - bounds.bottom - 16;
  // Allow the preview over filters if neither side has room for a readable card.
  const tight = Math.max(bounds.top - toolbarBottom, belowSpace) < 240;
  const aboveSpace = bounds.top - (tight ? 80 : toolbarBottom);
  const above = aboveSpace >= belowSpace;
  const landscape = card.type === 'player_side_scheme';
  const ratio = landscape ? 7 / 5 : 5 / 7;
  const width = Math.min(
    landscape ? 336 : 240,
    controls.left - bounds.left - 38,
    (Math.max(aboveSpace, belowSpace) - 18) * ratio
  );
  const height = width / ratio;
  if (height < 140) return null;
  const left = controls.left - width - 22;
  const top = above ? bounds.top - height - 12 : bounds.bottom + 12;
  return { above, card, row, style: { translate: `${left}px ${top}px`, width } };
}
