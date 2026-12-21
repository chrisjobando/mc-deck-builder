import { useCallback, useLayoutEffect, useRef } from 'react';

import { playCardFlight } from '@/components/cards/cardFlight';

import type { Draft, Target } from '@/components/builder/useDeckBuilder';
import type { BuilderCard } from '@/lib/builder-data';

type Location = Target | 'pool';
type Point = { x: number; y: number };
type Transfer = {
  card: BuilderCard;
  from?: Point;
  quantity: number;
  source: Location;
  target: Location;
};

function canAnimate() {
  return (
    !!Element.prototype.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function center(element: Element | null, top = 0, bottom = innerHeight): Point | null {
  if (!element) return null;
  const box = element.getBoundingClientRect();
  const y = box.top + box.height / 2;
  if (!box.width || !box.height || y < top || y > bottom) return null;
  return { x: box.left + box.width / 2, y };
}

function deckPoint(id: string, target: Target) {
  const panel = Array.from(document.querySelectorAll('[data-deck-panel]')).find(
    (element) => element.clientHeight > 0
  );
  if (!panel) return center(document.querySelector('[data-deck-toggle]'));

  const bounds = panel.getBoundingClientRect();
  const top = Math.max(0, bounds.top);
  const bottom = Math.min(innerHeight, bounds.bottom);
  const row = panel.querySelector(`[data-pile="${target}"] [data-deck-card="${CSS.escape(id)}"]`);
  const count = panel.querySelector(`[data-pile-count="${target}"]`);
  return (
    center(row, top, bottom) ??
    center(count, top, bottom) ??
    (target === 'cards' ? center(panel.querySelector('[data-deck-total]'), top, bottom) : null) ?? {
      x: bounds.left + 40,
      y: bottom - 20,
    }
  );
}

function fly(card: BuilderCard, from: Point, to: Point) {
  const copy = document.createElement('div');
  copy.className =
    'grid h-28 w-20 place-items-center overflow-hidden rounded-md border border-input bg-card text-center text-xs font-semibold shadow-lg';
  copy.style.left = `${from.x}px`;
  copy.style.top = `${from.y}px`;
  copy.textContent = card.name;
  if (card.imageUrl) {
    const image = new Image();
    image.alt = '';
    image.className =
      card.type === 'player_side_scheme'
        ? 'mc-scheme-portrait bg-card'
        : 'absolute inset-0 size-full bg-card object-contain';
    image.onerror = () => image.remove();
    image.src = card.imageUrl;
    copy.append(image);
  }

  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const turn = dx < 0 ? -1 : 1;
  const arc = Math.min(64, Math.max(0, (from.y + to.y) / 2 - 72));
  return playCardFlight(
    copy,
    [
      {
        transform: 'translate(-50%, -50%) scale(.38)',
        opacity: 0.8,
        easing: 'cubic-bezier(.32,0,.68,.64)',
      },
      {
        offset: 0.45,
        transform: `translate(-50%, -50%) translate(${dx * 0.45}px, ${dy * 0.45 - arc}px) perspective(500px) rotateY(${turn * 18}deg) rotateZ(${turn * 10}deg)`,
        opacity: 1,
        easing: 'cubic-bezier(.32,.36,.68,1)',
      },
      {
        offset: 0.9,
        transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) scale(.4)`,
        opacity: 1,
      },
      {
        transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) scale(.32)`,
        opacity: 0,
      },
    ],
    380
  );
}

function point(id: string, location: Location) {
  return location === 'pool' ? poolPoint(id) : deckPoint(id, location);
}

function poolPoint(id: string) {
  const back = center(document.querySelector('[data-pool-return]'));
  if (back) return back;
  const details = document.querySelector('[data-pool-details]');
  if (details) return center(details.querySelector('.mc-art')) ?? center(details);

  const row = document.querySelector(`[data-pool-card="${CSS.escape(id)}"]`);
  const toolbar = document.querySelector('[data-pool-toolbar]');
  const top = toolbar?.getBoundingClientRect().bottom;
  return (
    center(row?.querySelector('img:not([hidden])') ?? row, top) ??
    center(toolbar?.querySelector('h2') ?? null) ??
    center(document.querySelector('[data-pool-aspects]'))
  );
}

export function useCardTransfer({ cards, sideboard }: Draft) {
  const pending = useRef<Transfer | null>(null);
  const piles = useRef({ cards, sideboard });

  useLayoutEffect(() => {
    piles.current = { cards, sideboard };
    const transfer = pending.current;
    pending.current = null;
    if (!transfer || !canAnimate()) return;
    const { card, quantity, source, target } = transfer;
    const pile = source === 'pool' ? target : source;
    if (pile === 'pool') return;
    const count = piles.current[pile].find((entry) => entry.cardId === card.id)?.quantity ?? 0;
    if (count !== quantity + (source === 'pool' ? 1 : -1)) return;
    const from = transfer.from ?? point(card.id, source);
    if (!from) return;
    const to = point(card.id, target);
    if (to && (to.x !== from.x || to.y !== from.y)) return fly(card, from, to);
  }, [cards, sideboard]);

  return useCallback((card: BuilderCard, source: Location, target: Location) => {
    pending.current = null;
    const pile = source === 'pool' ? target : source;
    if (source === target || pile === 'pool' || !canAnimate()) return;
    const quantity = piles.current[pile].find((entry) => entry.cardId === card.id)?.quantity ?? 0;
    if (source !== 'pool' && !quantity) return;
    // Only a disappearing source needs a layout read before the change is confirmed.
    if (source !== 'pool' && quantity === 1) {
      const from = deckPoint(card.id, source);
      if (from) pending.current = { card, from, quantity, source, target };
    } else {
      pending.current = { card, quantity, source, target };
    }
  }, []);
}
