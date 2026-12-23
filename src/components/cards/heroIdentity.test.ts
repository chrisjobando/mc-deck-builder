import { describe, expect, it } from 'vitest';

import { isHeroSide, modeLabel, statsFor } from '@/components/cards/heroIdentity';

import type { Identity } from '@/components/cards/heroIdentity';

const identity: Identity = {
  attack: 2,
  defense: 3,
  handSize: 5,
  id: 'hero',
  identityType: 'hero_2',
  imageUrl: null,
  name: 'Hero',
  recover: 4,
  text: null,
  thwart: 1,
  traits: null,
};

describe('shared identity rendering data', () => {
  it('recognizes numbered hero faces without treating alter-egos as heroes', () => {
    expect(isHeroSide('hero_2')).toBe(true);
    expect(isHeroSide('hero')).toBe(true);
    expect(isHeroSide('alter_ego_2')).toBe(false);
  });

  it('preserves size overrides, distinct names and duplicate-name version labels', () => {
    const same = [{ name: 'Ironheart' }, { name: 'Ironheart' }, { name: 'Ironheart' }];
    expect(modeLabel('Ant-Man', 1, [{ name: 'Ant-Man' }, { name: 'Ant-Man' }])).toBe('Giant');
    expect(modeLabel('Angel', 1, [{ name: 'Angel' }, { name: 'Archangel' }])).toBe('Archangel');
    expect(modeLabel('Ironheart', 2, same)).toBe('Version 3');
  });

  it('shows hero combat stats and alter-ego recovery in canonical order', () => {
    expect(statsFor(identity, 10)).toEqual([
      { label: 'Hand', value: 5 },
      { label: 'HP', value: 10 },
      { label: 'THW', value: 1 },
      { label: 'ATK', value: 2 },
      { label: 'DEF', value: 3 },
    ]);
    expect(statsFor({ ...identity, identityType: 'alter_ego' }, 10)).toEqual([
      { label: 'Hand', value: 5 },
      { label: 'HP', value: 10 },
      { label: 'REC', value: 4 },
    ]);
  });

  it('omits unavailable stats without losing printed zeroes', () => {
    expect(statsFor({ ...identity, attack: null, defense: 0, handSize: null }, 0)).toEqual([
      { label: 'HP', value: 0 },
      { label: 'THW', value: 1 },
      { label: 'DEF', value: 0 },
    ]);
  });
});
