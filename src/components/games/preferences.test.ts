import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { consumeResult, rememberResult } from '@/components/games/preferences';

const values = new Map<string, string>();
const storage = {
  getItem: vi.fn((key: string) => values.get(key) ?? null),
  removeItem: vi.fn((key: string) => values.delete(key)),
  setItem: vi.fn((key: string, value: string) => values.set(key, value)),
};

beforeEach(() => {
  values.clear();
  vi.clearAllMocks();
  vi.stubGlobal('sessionStorage', storage);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each([undefined, 'campaign-1'])(
  'consumes a removal exactly once for campaign %s',
  (campaignId) => {
    rememberResult('viewer', { campaignId, kind: 'removed' });
    expect(consumeResult('viewer')).toEqual({ campaignId, kind: 'removed' });
    expect(consumeResult('viewer')).toBeUndefined();
  }
);

it('isolates results by viewer without consuming another viewer’s result', () => {
  rememberResult('first', { campaignId: 'campaign-1', kind: 'removed' });
  rememberResult('second', { villainSetCode: 'rhino', won: true });
  expect(consumeResult('unknown')).toBeUndefined();
  expect(consumeResult('second')).toEqual({ villainSetCode: 'rhino', won: true });
  expect(consumeResult('first')).toEqual({ campaignId: 'campaign-1', kind: 'removed' });
  expect(consumeResult('first')).toBeUndefined();
  expect(consumeResult('second')).toBeUndefined();
});

it.each([true, false])('retains saved win/loss semantics (%s) distinctly from removal', (won) => {
  const saved = { campaignId: 'campaign-1', villainSetCode: 'rhino', won };
  rememberResult('viewer', saved);
  expect(consumeResult('viewer')).toEqual(saved);
  rememberResult('viewer', { kind: 'removed' });
  expect(consumeResult('viewer')).toEqual({ kind: 'removed' });
});

it('uses the latest confirmed result rather than replaying an earlier save', () => {
  rememberResult('viewer', { villainSetCode: 'rhino', won: false });
  rememberResult('viewer', { campaignId: 'campaign-1', kind: 'removed' });
  expect(consumeResult('viewer')).toEqual({ campaignId: 'campaign-1', kind: 'removed' });
  expect(consumeResult('viewer')).toBeUndefined();
});

it.each([
  '{',
  'null',
  '[]',
  '{}',
  '{"kind":"removed","campaignId":42}',
  '{"kind":"removed","won":true}',
  '{"kind":"removed","villainSetCode":"rhino"}',
  '{"kind":"saved","won":true,"villainSetCode":"rhino"}',
  '{"kind":"unknown"}',
  '{"won":"true","villainSetCode":"rhino"}',
  '{"won":false,"villainSetCode":42}',
  '{"won":true,"villainSetCode":"rhino","campaignId":null}',
])('discards malformed or ambiguous stored results without replay (%s)', (value) => {
  values.set('mc:game-saved:viewer', value);
  expect(consumeResult('viewer')).toBeUndefined();
  expect(values.has('mc:game-saved:viewer')).toBe(false);
  expect(consumeResult('viewer')).toBeUndefined();
});

it('accepts existing untagged saved results', () => {
  values.set('mc:game-saved:viewer', '{"won":false,"villainSetCode":"rhino"}');
  expect(consumeResult('viewer')).toEqual({ villainSetCode: 'rhino', won: false });
  expect(consumeResult('viewer')).toBeUndefined();
});

it('keeps optional blocked storage from throwing after a confirmed mutation', () => {
  vi.stubGlobal('sessionStorage', {
    getItem: () => {
      throw new Error('Blocked storage');
    },
    setItem: () => {
      throw new Error('Blocked storage');
    },
  });
  expect(() => rememberResult('viewer', { kind: 'removed' })).not.toThrow();
  expect(() => rememberResult('viewer', { villainSetCode: 'rhino', won: true })).not.toThrow();
  expect(consumeResult('viewer')).toBeUndefined();
});

it('does not report a result when consuming storage cannot remove it', () => {
  values.set('mc:game-saved:viewer', '{"kind":"removed"}');
  vi.stubGlobal('sessionStorage', {
    ...storage,
    removeItem: () => {
      throw new Error('Blocked removal');
    },
  });
  expect(consumeResult('viewer')).toBeUndefined();
  expect(consumeResult('viewer')).toBeUndefined();
});
