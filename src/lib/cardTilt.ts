export function enableCardTilt() {
  const motion = window.matchMedia(
    '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
  );
  let active: HTMLElement | null = null;
  let frame = 0;
  let x = 0;
  let y = 0;

  function reset() {
    if (!active) return;
    cancelAnimationFrame(frame);
    frame = 0;
    active.removeAttribute('data-tilting');
    active.style.removeProperty('--tilt-x');
    active.style.removeProperty('--tilt-y');
    active.removeEventListener('pointerleave', reset);
    active = null;
  }

  function paint() {
    frame = 0;
    if (!active?.isConnected) return reset();
    // Measure the stationary frame, not the artwork rotating inside it.
    const box = active.getBoundingClientRect();
    if (!box.width || !box.height) return reset();
    const horizontal = (x - box.left) / box.width;
    const vertical = (y - box.top) / box.height;
    active.toggleAttribute('data-tilting', true);
    active.style.setProperty('--tilt-x', String(Math.max(0, Math.min(1, horizontal))));
    active.style.setProperty('--tilt-y', String(Math.max(0, Math.min(1, vertical))));
  }

  function move(event: PointerEvent) {
    if (!motion.matches || event.pointerType === 'touch' || event.buttons) return;
    const card = event.target instanceof Element && event.target.closest<HTMLElement>('.mc-tilt');
    if (!card) return reset();
    if (card !== active) {
      reset();
      active = card;
      active.addEventListener('pointerleave', reset);
    }
    x = event.clientX;
    y = event.clientY;
    if (!frame) frame = requestAnimationFrame(paint);
  }

  document.addEventListener('pointermove', move, { passive: true });
  document.addEventListener('pointerdown', reset);
  document.addEventListener('pointercancel', reset);
  window.addEventListener('blur', reset);
  window.addEventListener('pagehide', reset);
  motion.addEventListener('change', reset);
  return () => {
    reset();
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerdown', reset);
    document.removeEventListener('pointercancel', reset);
    window.removeEventListener('blur', reset);
    window.removeEventListener('pagehide', reset);
    motion.removeEventListener('change', reset);
  };
}
