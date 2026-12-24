import { describe, expect, it, vi } from 'vitest';

import { guardDialog } from '@/components/sessions/dialogGuard';

describe('busy dialog dismissal', () => {
  it('vetoes Escape and backdrop cancellation only while saving', () => {
    let busy = true;
    const { oncancel } = guardDialog(() => busy, vi.fn());
    const saving = new Event('cancel', { cancelable: true });
    oncancel(saving);
    expect(saving.defaultPrevented).toBe(true);

    busy = false;
    const ready = new Event('cancel', { cancelable: true });
    oncancel(ready);
    expect(ready.defaultPrevented).toBe(false);
  });

  it('ignores Close for the pending dialog but allows another dialog to close', () => {
    let busy = true;
    const change = vi.fn();
    const otherChange = vi.fn();
    const saving = guardDialog(() => busy, change);
    const other = guardDialog(() => false, otherChange);

    saving.setOpen(false);
    other.setOpen(false);
    expect(change).not.toHaveBeenCalled();
    expect(otherChange).toHaveBeenCalledWith(false);

    busy = false;
    saving.setOpen(false);
    expect(change).toHaveBeenCalledWith(false);
  });
});
