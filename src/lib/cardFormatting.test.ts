import { expect, it } from 'vitest';

import { compareCardNames, printedResources, printedStats } from '@/lib/cardFormatting';

it('sorts by the first significant word without dropping parts of names or a second article', () => {
  const names = [
    'The Bifrost',
    '“An Exit”',
    'A Good Workout',
    'A-Force',
    '"Go for Champions!"',
    'Alpha',
    'The A Team',
    'Thor',
  ];
  expect(names.sort(compareCardNames)).toEqual([
    'A-Force',
    'Alpha',
    'The A Team',
    'The Bifrost',
    '“An Exit”',
    '"Go for Champions!"',
    'A Good Workout',
    'Thor',
  ]);
});

it('keeps printed glyphs and spoken copy labels in sync for mixed and repeated resources', () => {
  const copy = { resourceEnergy: 2, resourceMental: null, resourcePhysical: 0, resourceWild: 1 };
  expect(printedResources(copy)).toEqual([
    { glyphs: 'ee', label: 'Energy', text: '2 Energy' },
    { glyphs: 'w', label: 'Wild', text: 'Wild' },
  ]);
  expect(printedResources({ ...copy, resourceEnergy: 0, resourceWild: null })).toEqual([]);
});

it('associates consequential damage with the correct ally action, including zero and variable stats', () => {
  const ally = {
    type: 'ally',
    health: 3,
    thwart: 0,
    attack: -1,
    thwartConsequential: 1,
    attackConsequential: 2,
  };
  expect(printedStats(ally)).toEqual([
    { label: 'HP', value: 3 },
    { label: 'THW', value: 0, damage: 1 },
    { label: 'ATK', value: 'X', damage: 2 },
  ]);
  expect(printedStats({ ...ally, thwartConsequential: null, attackConsequential: 0 })).toEqual([
    { label: 'HP', value: 3 },
    { label: 'THW', value: 0 },
    { label: 'ATK', value: 'X' },
  ]);
});

it('distinguishes zero, variable and unavailable ally stats', () => {
  expect(printedStats({ type: 'ally', health: 0, thwart: null, attack: -1 })).toEqual([
    { label: 'HP', value: 0 },
    { label: 'THW', value: '—' },
    { label: 'ATK', value: 'X' },
  ]);
  expect(printedStats({ type: 'support', health: 2 })).toEqual([]);
});

it('shows only known scheme threat, with scaling and the printed star', () => {
  const scheme = { type: 'player_side_scheme', baseThreat: 2, baseThreatFixed: true };
  expect(printedStats(scheme)).toEqual([{ label: 'Threat', value: '2' }]);
  expect(
    printedStats({ ...scheme, baseThreat: 3, baseThreatFixed: false, baseThreatStar: true })
  ).toEqual([{ label: 'Threat', value: '3* per player' }]);
  expect(printedStats({ ...scheme, baseThreat: null })).toEqual([]);
});
