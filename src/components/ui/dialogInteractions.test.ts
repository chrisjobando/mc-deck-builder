import { describe, expect, it, vi } from 'vitest';

import { dialogInteractions } from '@/components/ui/dialogInteractions';

function fixture() {
  const dialog = Object.assign(new EventTarget(), {
    close: vi.fn(),
    getBoundingClientRect: () => ({ bottom: 200, left: 100, right: 200, top: 100 }),
  });
  const node = { closest: () => dialog } as unknown as HTMLElement;
  const pointer = (name: string, x = 0, y = 0) =>
    Object.assign(new Event(name), {
      button: 0,
      clientX: x,
      clientY: y,
      isPrimary: true,
    });
  const backdropClick = () => {
    dialog.dispatchEvent(pointer('pointerdown'));
    dialog.dispatchEvent(pointer('pointerup'));
  };
  return { backdropClick, dialog, node, pointer };
}

describe('native dialog backdrop dismissal', () => {
  it('closes on a complete backdrop gesture and removes listeners on teardown', () => {
    const { backdropClick, dialog, node } = fixture();
    const beforeClose = vi.fn();
    const destroy = dialogInteractions(node, { beforeClose });
    backdropClick();
    expect(beforeClose).toHaveBeenCalledOnce();
    expect(dialog.close).toHaveBeenCalledOnce();
    destroy?.();
    backdropClick();
    expect(dialog.close).toHaveBeenCalledOnce();
  });

  it('honors cancel prevention so saving guards cannot be bypassed', () => {
    const { backdropClick, dialog, node } = fixture();
    const beforeClose = vi.fn();
    dialog.addEventListener('cancel', (event) => event.preventDefault());
    const destroy = dialogInteractions(node, { beforeClose });
    backdropClick();
    expect(beforeClose).not.toHaveBeenCalled();
    expect(dialog.close).not.toHaveBeenCalled();
    destroy?.();
  });

  it('does not discard a form when selection starts inside and ends over the backdrop', () => {
    const { dialog, node, pointer } = fixture();
    const destroy = dialogInteractions(node);
    dialog.dispatchEvent(pointer('pointerdown', 150, 150));
    dialog.dispatchEvent(pointer('pointerup', 10, 150));
    expect(dialog.close).not.toHaveBeenCalled();
    destroy?.();
  });
});
