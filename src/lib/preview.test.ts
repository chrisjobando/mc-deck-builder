import { previewViewport } from '@chrisjobando/obando-ui/preview';
import { describe, expect, it } from 'vitest';

import { isLocalRequest } from '@/lib/preview';

describe('local preview', () => {
  it('keeps the full responsive viewport while fitting smaller panes without cropping', () => {
    expect(previewViewport('desktop', 640, 480)).toEqual({ height: 960, scale: 0.5, width: 1280 });
    const tablet = previewViewport('tablet', 550, 540);
    expect(tablet.width).toBe(768);
    expect(tablet.width * tablet.scale).toBeCloseTo(550);
    expect(tablet.height * tablet.scale).toBeLessThanOrEqual(540);
    expect((tablet.height + 1) * tablet.scale).toBeGreaterThan(540);
  });

  it('caps a phone at device size but lets a wide desktop use the full space', () => {
    expect(previewViewport('mobile', 1600, 1000)).toEqual({ height: 844, scale: 1, width: 390 });
    expect(previewViewport('desktop', 1600, 1000)).toEqual({ height: 1000, scale: 1, width: 1600 });
  });

  it.each([
    ['http://localhost:4321', '::1', true],
    ['http://127.0.0.1:4397', '::ffff:127.0.0.1', true],
    ['https://example.test', '127.0.0.1', false],
    ['http://localhost:4321', '192.0.2.10', false],
  ] as const)('checks both host %s and connection %s', (origin, address, local) => {
    expect(isLocalRequest({ url: new URL(origin), getClientAddress: () => address })).toBe(local);
  });
});
