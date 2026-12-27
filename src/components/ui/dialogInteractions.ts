import { tick } from 'svelte';

export function dialogInteractions(
  node: HTMLElement,
  options: { beforeClose?: () => void; swipeDown?: boolean } = {}
) {
  const dialog = node.closest('dialog');
  if (!dialog) return;
  const controller = new AbortController();
  const { signal } = controller;
  const heading = options.swipeDown
    ? (node.querySelector<HTMLElement>(':scope > header') ??
      dialog.querySelector<HTMLElement>('.ob-dialog-heading'))
    : null;
  const previousTouchAction = heading?.style.touchAction;
  if (heading) heading.style.touchAction = 'none';
  let start: { outside: boolean; swipe: boolean; time: number; x: number; y: number } | undefined;

  function close() {
    if (!dialog?.dispatchEvent(new Event('cancel', { cancelable: true }))) return;
    options.beforeClose?.();
    dialog.close();
  }
  function outside(event: PointerEvent) {
    const box = dialog!.getBoundingClientRect();
    return (
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom
    );
  }
  dialog.addEventListener(
    'pointerdown',
    (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      const target = event.target as Element;
      const swipe =
        !!heading?.contains(target) && !target.closest('a,button,input,select,textarea');
      start = {
        outside: event.target === dialog && outside(event),
        swipe,
        time: event.timeStamp,
        x: event.clientX,
        y: event.clientY,
      };
      if (swipe) dialog.setPointerCapture(event.pointerId);
    },
    { signal }
  );
  dialog.addEventListener(
    'pointermove',
    (event) => {
      if (!start?.swipe) return;
      const distance = Math.max(0, event.clientY - start.y);
      dialog.style.transform = `translateY(${distance}px)`;
    },
    { signal }
  );
  dialog.addEventListener(
    'pointerup',
    (event) => {
      if (!start) return;
      const distance = event.clientY - start.y;
      const velocity = distance / Math.max(1, event.timeStamp - start.time);
      const dismiss =
        (start.outside && event.target === dialog && outside(event)) ||
        (start.swipe &&
          Math.abs(event.clientX - start.x) < distance &&
          (distance > 80 || (distance > 20 && velocity > 0.5)));
      if (start.swipe) dialog.style.removeProperty('transform');
      start = undefined;
      if (dismiss) close();
    },
    { signal }
  );
  dialog.addEventListener(
    'pointercancel',
    () => {
      if (start?.swipe) dialog.style.removeProperty('transform');
      start = undefined;
    },
    { signal }
  );

  return () => {
    controller.abort();
    if (start?.swipe) dialog.style.removeProperty('transform');
    if (heading) heading.style.touchAction = previousTouchAction ?? '';
  };
}

export function drawerInteractions(node: HTMLElement) {
  return dialogInteractions(node, { swipeDown: true });
}

export async function focusStep(headingId: string, animate = false) {
  await tick();
  const heading = document.getElementById(headingId);
  const dialog = heading?.closest('dialog[open]');
  if (!heading || !dialog) return;
  dialog.scrollTop = 0;
  const body = dialog.querySelector<HTMLElement>('.mc-step-body');
  if (body) body.scrollTop = 0;
  heading.focus({ preventScroll: true });

  // Only Next/Back opt in. Reversing hides the old fieldset and cancels its animation.
  if (!animate) return;
  const incoming = body?.querySelector(':scope > fieldset:not([hidden])');
  if (!incoming?.getAnimations) return;
  incoming.classList.add('mc-step-enter');
  await Promise.allSettled(incoming.getAnimations().map((animation) => animation.finished));
  incoming.classList.remove('mc-step-enter');
}
