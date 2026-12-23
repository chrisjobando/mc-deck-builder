import { afterEach, describe, expect, it, vi } from 'vitest';

import { playCardFlight } from '@/components/cards/cardFlight';

afterEach(() => vi.unstubAllGlobals());

function fixture(reduced = false, popover = true) {
  const media = Object.assign(new EventTarget(), { matches: reduced });
  const window = Object.assign(new EventTarget(), { matchMedia: () => media });
  const attributes = new Map<string, string>();
  const animation = Object.assign(new EventTarget(), {
    cancel: vi.fn(),
  });
  const append = vi.fn();
  const card = {
    animate: vi.fn(() => animation),
    classList: { add: vi.fn() },
    hasAttribute: (name: string) => attributes.has(name),
    remove: vi.fn(),
    setAttribute: (name: string, value: string) => attributes.set(name, value),
    showPopover: popover ? vi.fn() : undefined,
    style: {},
  };
  vi.stubGlobal('document', { body: { append } });
  vi.stubGlobal('window', window);
  return { animation, append, card, window };
}

describe('native modal card flights', () => {
  it('promotes the clone above modal dialogs and cleans up once on interaction', () => {
    const { append, card, window } = fixture();
    const cleanup = vi.fn();
    const finish = playCardFlight(card as unknown as HTMLElement, [], 100, cleanup);

    expect(append).toHaveBeenCalledWith(card);
    expect(card.hasAttribute('popover')).toBe(true);
    expect(card.showPopover).toHaveBeenCalledOnce();
    expect(card.showPopover!.mock.invocationCallOrder[0]).toBeLessThan(
      card.animate.mock.invocationCallOrder[0]
    );
    window.dispatchEvent(new Event('keydown'));
    finish?.();
    expect(card.remove).toHaveBeenCalledOnce();
    expect(cleanup).toHaveBeenCalledOnce();
  });

  it('does not create a top-layer clone when reduced motion is enabled', () => {
    const { append, card } = fixture(true);
    expect(playCardFlight(card as unknown as HTMLElement, [], 100)).toBeUndefined();
    expect(append).not.toHaveBeenCalled();
    expect(card.showPopover).not.toHaveBeenCalled();
    expect(card.animate).not.toHaveBeenCalled();
  });

  it('retains the existing flight interface when popovers are unavailable', () => {
    const { animation, card } = fixture(false, false);
    const cleanup = vi.fn();
    const finish = playCardFlight(card as unknown as HTMLElement, [], 100, cleanup);
    expect(finish).toBeTypeOf('function');
    expect(card.hasAttribute('popover')).toBe(false);
    animation.dispatchEvent(new Event('finish'));
    expect(card.remove).toHaveBeenCalledOnce();
    expect(cleanup).toHaveBeenCalledOnce();
  });
});
