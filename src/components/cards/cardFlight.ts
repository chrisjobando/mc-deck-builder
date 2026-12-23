export function playCardFlight(
  card: HTMLElement,
  frames: Keyframe[],
  duration: number,
  onCleanup?: () => void
) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches || !card.animate) return;

  card.setAttribute('aria-hidden', 'true');
  card.classList.add('pointer-events-none', 'fixed', 'z-[60]');
  if (typeof card.showPopover === 'function') {
    card.setAttribute('popover', 'manual');
    Object.assign(card.style, {
      background: 'transparent',
      border: '0',
      bottom: 'auto',
      margin: '0',
      overflow: 'visible',
      padding: '0',
      right: 'auto',
    });
  }
  document.body.append(card);
  // Native modal dialogs paint above z-index; the flight needs its own top-layer entry.
  if (card.hasAttribute('popover')) card.showPopover();
  const flight = card.animate(frames, { duration, fill: 'both' });
  const controller = new AbortController();
  const { signal } = controller;
  function finish() {
    if (signal.aborted) return;
    controller.abort();
    flight.cancel();
    card.remove();
    onCleanup?.();
  }
  flight.addEventListener('finish', finish, { signal });
  flight.addEventListener('cancel', finish, { signal });
  reduced.addEventListener('change', finish, { signal });
  window.addEventListener('pointerdown', finish, { capture: true, signal });
  window.addEventListener('keydown', finish, { capture: true, signal });
  window.addEventListener('resize', finish, { signal });
  window.addEventListener('scroll', finish, { capture: true, signal });
  window.addEventListener('pagehide', finish, { signal });
  return finish;
}
