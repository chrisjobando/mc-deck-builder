import { expect, it } from 'vitest';

import { strategyParts } from '@/components/decks/strategyText';

it('preserves card references inside plain, strong and emphasized strategy text', () => {
  expect(strategyParts('Open @[Energy](01088). **Keep @[Genius](01089)** and *draw*.')).toEqual([
    { emphasis: null, mentions: ['Open ', { id: '01088', label: 'Energy' }, '. '] },
    { emphasis: 'strong', mentions: ['Keep ', { id: '01089', label: 'Genius' }, ''] },
    { emphasis: null, mentions: [' and '] },
    { emphasis: 'em', mentions: ['draw'] },
    { emphasis: null, mentions: ['.'] },
  ]);
});

it('leaves markup and unsupported links as literal text rather than HTML', () => {
  const text = '<script>alert(1)</script> [outside](https://example.com) **unclosed';
  expect(strategyParts(text)).toEqual([{ emphasis: null, mentions: [text] }]);
});
