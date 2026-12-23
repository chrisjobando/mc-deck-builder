import { afterEach, describe, expect, it, vi } from 'vitest';

import { guardDialog } from '@/components/sessions/dialogGuard';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('busy native dialogs', () => {
  it('prevents Escape while saving and restores closing after saving', () => {
    const dialog = new EventTarget();
    const guard = guardDialog({ closest: () => dialog } as unknown as HTMLElement, true);
    const saving = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(saving);
    expect(saving.defaultPrevented).toBe(true);

    guard.update(false);
    const ready = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(ready);
    expect(ready.defaultPrevented).toBe(false);
    guard.destroy();
  });

  it('blocks the native Close button without blocking form controls', () => {
    class ElementStub {
      constructor(private close: boolean) {}
      closest() {
        return this.close ? this : null;
      }
    }
    vi.stubGlobal('Element', ElementStub);
    const dialog = new EventTarget();
    const guard = guardDialog({ closest: () => dialog } as unknown as HTMLElement, true);
    function click(close: boolean) {
      const event = new Event('click', { cancelable: true });
      Object.defineProperty(event, 'target', { value: new ElementStub(close) });
      dialog.dispatchEvent(event);
      return event;
    }
    expect(click(true).defaultPrevented).toBe(true);
    expect(click(false).defaultPrevented).toBe(false);
    guard.destroy();
  });

  it('removes its event listeners when the dialog content unmounts', () => {
    const dialog = new EventTarget();
    const guard = guardDialog({ closest: () => dialog } as unknown as HTMLElement, true);
    guard.destroy();
    const event = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });
});
