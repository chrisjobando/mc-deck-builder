import { dialogInteractions } from '@/components/ui/dialogInteractions';

type Options = { bottom?: boolean; busy?: () => boolean; wide?: boolean };

export function dialogLayout({ bottom, busy, wide }: Options = {}) {
  return (node: Element) => {
    const dialog = node.closest('dialog');
    if (!dialog) return;
    const previousStyle = dialog.getAttribute('style');
    const cleanupInteractions = dialogInteractions(node as HTMLElement, { swipeDown: bottom });
    dialog.style.margin = bottom ? 'auto auto 0' : 'auto';
    if (wide) dialog.style.width = 'min(48rem, 92vw)';
    if (bottom) {
      Object.assign(dialog.style, {
        borderRadius: 'var(--ob-radius) var(--ob-radius) 0 0',
        height: 'auto',
        maxHeight: '90dvh',
        transform: 'none',
        width: '100%',
      });
    }
    function guard(event: Event) {
      if (!busy?.()) return;
      if (
        event.type === 'cancel' ||
        (event.target instanceof Element &&
          event.target.closest('button') &&
          !node.contains(event.target))
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }
    dialog.addEventListener('cancel', guard, true);
    dialog.addEventListener('click', guard, true);
    return () => {
      cleanupInteractions?.();
      if (previousStyle === null) dialog.removeAttribute('style');
      else dialog.setAttribute('style', previousStyle);
      dialog.removeEventListener('cancel', guard, true);
      dialog.removeEventListener('click', guard, true);
    };
  };
}
