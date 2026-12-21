import { useCallback, useEffect, useRef } from 'react';

import { playCardFlight } from '@/components/cards/cardFlight';

function peakOffset(edge: number, size: number, offset: number, scale: number, viewport: number) {
  const center = edge + size / 2;
  const margin = Math.min(viewport / 2, size * scale * 0.6);
  return Math.max(margin, Math.min(viewport - margin, center + offset)) - center;
}

function pickUpCard(source: HTMLImageElement, target: HTMLImageElement, onReturn?: () => void) {
  if (!source.naturalWidth || source.src !== target.src) return;

  const from = source.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  if (!from.width || !from.height || !to.width || !to.height) return;

  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const rotation = getComputedStyle(source).getPropertyValue('--card-rotation') || '0deg';
  const quarterTurn = source.classList.contains('mc-scheme-portrait');
  const start = Math.min(source.offsetWidth / to.width, source.offsetHeight / to.height);
  const atSource = `translate(${dx}px, ${dy}px) rotate(${rotation}) scale(${start})`;
  const diagonal = Math.hypot(to.width, to.height);
  const lift = Math.min(
    Math.max(1, start) * 1.28,
    (innerWidth * 0.82) / (quarterTurn ? diagonal : to.width),
    (innerHeight * 0.82) / (quarterTurn ? diagonal : to.height)
  );
  const turn = dx > 0 ? 1 : -1;
  // Leave room for the corners as the card rotates near the viewport edges.
  const peakX = peakOffset(
    to.left,
    to.width,
    dx * 0.3,
    quarterTurn ? (lift * diagonal) / to.width : lift,
    innerWidth
  );
  const peakY = peakOffset(
    to.top,
    to.height,
    dy * 0.3 - 56,
    quarterTurn ? (lift * diagonal) / to.height : lift,
    innerHeight
  );

  // Travel above the backdrop and outside the scrollable dialog, without moving either hit target.
  const card = new Image();
  card.alt = '';
  card.src = source.currentSrc;
  card.className = 'max-w-none rounded-lg object-contain';
  Object.assign(card.style, {
    left: `${to.left}px`,
    top: `${to.top}px`,
    width: `${to.width}px`,
    height: `${to.height}px`,
  });
  const origin =
    source.closest<HTMLElement>('.mc-stack-copy') ??
    source.closest<HTMLElement>('.mc-tilt') ??
    source;
  const destination = target.closest<HTMLElement>('.mc-tilt') ?? target;
  const row = source.closest('[data-pool-card], [data-deck-card]');
  const finish = playCardFlight(
    card,
    onReturn
      ? [
          {
            transform: 'none',
            boxShadow: '0 2px 4px rgb(0 0 0 / 18%)',
            easing: 'ease-out',
          },
          {
            offset: 0.28,
            transform: `translate(${dx * 0.12}px, ${dy * 0.12 - 12}px) perspective(950px) rotateY(${turn * 7}deg) rotateZ(${turn * 3}deg) scale(1.04)`,
            boxShadow: '0 14px 26px -6px rgb(0 0 0 / 38%)',
            easing: 'cubic-bezier(.35,0,.3,1)',
          },
          { transform: atSource, boxShadow: 'none', opacity: row ? 0 : 1 },
        ]
      : [
          {
            transform: atSource,
            boxShadow: '0 2px 4px rgb(0 0 0 / 18%)',
            easing: 'cubic-bezier(.2,.65,.35,1)',
          },
          {
            offset: 0.5,
            transform: `translate(${peakX}px, ${peakY}px) perspective(950px) rotateX(-9deg) rotateY(${turn * 12}deg) rotateZ(${quarterTurn ? -36 : turn * 5}deg) scale(${lift})`,
            boxShadow: '0 30px 48px -8px rgb(0 0 0 / 48%)',
            easing: 'cubic-bezier(.45,0,.88,.5)',
          },
          {
            offset: 0.78,
            transform: 'scale(.985)',
            boxShadow: '0 1px 3px rgb(0 0 0 / 30%)',
            easing: 'ease-out',
          },
          {
            offset: 0.87,
            transform: `translateY(-3px) rotateZ(${-turn * 0.5}deg) scale(1.015)`,
            boxShadow: '0 5px 8px rgb(0 0 0 / 22%)',
            easing: 'ease-in-out',
          },
          { transform: 'none', boxShadow: 'none' },
        ],
    onReturn ? 260 : 480,
    () => {
      if (!row) origin.style.removeProperty('opacity');
      destination.style.removeProperty('opacity');
      onReturn?.();
    }
  );
  if (!finish) return;
  if (!row) origin.style.opacity = '0';
  destination.style.opacity = '0';
  return finish;
}

function sourceImage(trigger: HTMLElement | null) {
  const copy = trigger?.querySelector('.mc-stack-copy[data-current="true"]');
  return (copy ?? trigger)?.querySelector('img');
}

export function useCardPickup<T extends HTMLElement = HTMLButtonElement>(returnTo?: HTMLElement) {
  const trigger = useRef<T>(null);
  const returning = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => returning.current?.(), []);

  const destination = useCallback(
    (dialog: HTMLDivElement | null) => {
      if (!dialog) return;
      returning.current?.();
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (reduced.matches || !dialog.animate) return;
      const source = sourceImage(trigger.current);
      const target = dialog.querySelector<HTMLImageElement>('.mc-tilt img');
      if (!target) return;
      const finish = source && pickUpCard(source, target);

      // Radix marks the dialog closed before unmounting it. The return can outlast
      // that fade without blocking dismissal or delaying focus restoration.
      const observer = new MutationObserver(() => {
        if (!target.isConnected) finish?.();
        if (dialog.dataset.state !== 'closed') return;
        observer.disconnect();
        finish?.();
        if (reduced.matches) return;
        const art = dialog.querySelector<HTMLImageElement>('.mc-tilt img');
        const home = sourceImage(returnTo ?? trigger.current);
        if (!art?.naturalWidth || !home || !visible(art, dialog) || !visible(home)) return;
        returning.current = pickUpCard(home, art, () => {
          returning.current = undefined;
        });
      });
      observer.observe(dialog, { attributeFilter: ['data-state'], childList: true, subtree: true });
      return () => {
        observer.disconnect();
        finish?.();
      };
    },
    [returnTo]
  );
  return { destination, trigger };
}

function visible(image: HTMLImageElement, dialog?: HTMLElement) {
  const box = image.getBoundingClientRect();
  const clip = dialog?.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  return (
    box.width > 0 &&
    box.height > 0 &&
    x > 0 &&
    x < innerWidth &&
    y > (clip?.top ?? 0) &&
    y < (clip?.bottom ?? innerHeight)
  );
}
