import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  cardPreviewPosition,
  createCardPreviewLifecycle,
} from '@/components/cards/cardPreviewLifecycle';

function setup() {
  const state = {
    canHover: true,
    hidden: false,
    open: false,
    previewFocused: false,
    previewHovered: false,
    triggerFocused: false,
    triggerHovered: false,
    visible: false,
  };
  const setVisible = vi.fn((visible: boolean) => {
    state.visible = visible;
  });
  const lifecycle = createCardPreviewLifecycle({
    canShow: () => state.canHover && !state.open && !state.hidden,
    engaged: () =>
      state.triggerHovered || state.previewHovered || state.triggerFocused || state.previewFocused,
    isVisible: () => state.visible,
    setVisible,
  });
  return { lifecycle, setVisible, state };
}

describe('card preview placement', () => {
  const box = { width: 320, height: 158 };
  const phone = { width: 390, height: 844 };
  const trigger = { left: 16, right: 179, top: 568, bottom: 844 };

  it('keeps the trigger clickable when neither side has space', () => {
    expect(cardPreviewPosition(trigger, box, phone, false)).toEqual({ left: 16, top: 398 });
    const atTop = { ...trigger, top: 8, bottom: 284 };
    expect(cardPreviewPosition(atTop, box, phone, true)).toEqual({ left: 16, top: 296 });
    expect(cardPreviewPosition(atTop, box, { ...phone, height: 390 }, false)).toBeNull();
  });

  it('uses the other side instead of clamping a left-hand preview over its trigger', () => {
    const desktop = { width: 1280, height: 900 };
    expect(cardPreviewPosition(trigger, box, desktop, true)).toEqual({ left: 191, top: 568 });
    const row = { ...trigger, left: 850, right: 1140 };
    expect(cardPreviewPosition(row, box, desktop, false)).toEqual({ left: 518, top: 568 });
  });
});

describe('card preview lifecycle', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('opens after a sustained 250ms hover without restarting on focus', () => {
    const { lifecycle, setVisible, state } = setup();
    state.triggerHovered = true;
    lifecycle.show();
    vi.advanceTimersByTime(150);
    state.triggerFocused = true;
    lifecycle.show();
    vi.advanceTimersByTime(99);
    expect(state.visible).toBe(false);
    vi.advanceTimersByTime(1);
    expect(setVisible).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('cancels opening when the trigger is left before the delay', () => {
    const { lifecycle, setVisible, state } = setup();
    state.triggerHovered = true;
    lifecycle.show();
    vi.advanceTimersByTime(249);
    state.triggerHovered = false;
    lifecycle.leave();
    vi.runAllTimers();
    expect(setVisible).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps an open preview through the gap, then dismisses after 180ms', () => {
    const { lifecycle, state } = setup();
    state.visible = true;
    lifecycle.leave();
    vi.advanceTimersByTime(179);
    expect(state.visible).toBe(true);
    vi.advanceTimersByTime(1);
    expect(state.visible).toBe(false);
  });

  it('allows transit into the preview and return to the trigger', () => {
    const { lifecycle, state } = setup();
    state.triggerHovered = true;
    lifecycle.show();
    vi.advanceTimersByTime(250);
    state.triggerHovered = false;
    lifecycle.leave();
    vi.advanceTimersByTime(100);
    state.previewHovered = true;
    lifecycle.cancelClose();
    vi.advanceTimersByTime(500);
    expect(state.visible).toBe(true);
    state.previewHovered = false;
    lifecycle.leave();
    vi.advanceTimersByTime(100);
    state.triggerHovered = true;
    lifecycle.show();
    vi.advanceTimersByTime(500);
    expect(state.visible).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps keyboard focus transfers engaged and dismisses on focus exit', () => {
    const { lifecycle, state } = setup();
    state.triggerFocused = true;
    lifecycle.show();
    vi.advanceTimersByTime(250);
    state.triggerFocused = false;
    state.previewFocused = true;
    lifecycle.cancelClose();
    lifecycle.leave();
    vi.advanceTimersByTime(500);
    expect(state.visible).toBe(true);
    state.previewFocused = false;
    lifecycle.leave();
    vi.advanceTimersByTime(180);
    expect(state.visible).toBe(false);
  });

  it('rechecks engagement at dismissal even if close cancellation was missed', () => {
    const { lifecycle, state } = setup();
    state.visible = true;
    lifecycle.leave();
    state.previewHovered = true;
    vi.advanceTimersByTime(180);
    expect(state.visible).toBe(true);
  });

  it.each(['canHover', 'open', 'hidden'] as const)(
    'rechecks %s before opening a pending preview',
    (condition) => {
      const { lifecycle, state } = setup();
      state.triggerHovered = true;
      lifecycle.show();
      state[condition] = condition !== 'canHover';
      vi.advanceTimersByTime(250);
      expect(state.visible).toBe(false);
    }
  );

  it('does not schedule an opening on coarse/touch-only devices', () => {
    const { lifecycle, state } = setup();
    state.canHover = false;
    state.triggerFocused = true;
    lifecycle.show();
    expect(vi.getTimerCount()).toBe(0);
    expect(state.visible).toBe(false);
  });

  it('immediately hides and cancels pending work for explicit dismissal', () => {
    const { lifecycle, state } = setup();
    state.triggerHovered = true;
    lifecycle.show();
    lifecycle.hide();
    vi.runAllTimers();
    expect(state.visible).toBe(false);
    state.visible = true;
    state.triggerHovered = false;
    lifecycle.leave();
    lifecycle.hide();
    expect(state.visible).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('starts a fresh opening delay after dismissal and re-entry', () => {
    const { lifecycle, state } = setup();
    state.triggerHovered = true;
    lifecycle.show();
    vi.advanceTimersByTime(200);
    lifecycle.hide();
    lifecycle.show();
    vi.advanceTimersByTime(249);
    expect(state.visible).toBe(false);
    vi.advanceTimersByTime(1);
    expect(state.visible).toBe(true);
  });

  it.each([false, true])('cleans pending timers on unmount (visible=%s)', (visible) => {
    const { lifecycle, setVisible, state } = setup();
    state.visible = visible;
    if (visible) {
      lifecycle.leave();
    } else {
      state.triggerHovered = true;
      lifecycle.show();
    }
    lifecycle.destroy();
    vi.runAllTimers();
    lifecycle.show();
    lifecycle.leave();
    lifecycle.hide();
    expect(setVisible).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
