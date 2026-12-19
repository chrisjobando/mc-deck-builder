import { expect, it } from 'vitest';

import { displayHeroName, heroForms, primaryHeroImage } from '@/lib/heroForms';

it('shortens only the SP//dr hero name, not the suit support or pilot', () => {
  expect(displayHeroName({ id: '31001a', name: 'SP//dr Suit' })).toBe('SP//dr');
  expect(displayHeroName({ id: '31001b', name: 'SP//dr Suit' })).toBe('SP//dr Suit');
  expect(displayHeroName({ id: '31002a', name: 'Peni Parker' })).toBe('Peni Parker');
});

it.each([
  ['Angel', '42001a', '42001c'],
  ['Ant-Man (Tiny)', '12001a', '12001c'],
  ['Ironheart (Version 1)', '29001a', '29002a'],
  ['Wasp (Tiny)', '13001a', '13001c'],
])('shows %s first even when the database returns later faces first', (_, first, second) => {
  const forms = [
    { id: second, identityType: 'hero_2' },
    { id: 'alter', identityType: 'alter_ego' },
    { id: first, identityType: 'hero_1' },
  ];
  if (first === '29001a') forms.unshift({ id: '29003a', identityType: 'hero_3' });
  expect(heroForms(forms).map((form) => form.id)).toEqual(
    first === '29001a' ? [first, second, '29003a'] : [first, second]
  );
});

it('keeps the unnumbered hero face ahead of its alter-ego', () => {
  const hero = { id: '01001a', identityType: 'hero' };
  expect(heroForms([{ id: '01001b', identityType: 'alter_ego' }, hero])).toEqual([hero]);
});

it('prefers hero artwork, falls back to hero_1 and never picks a later face', () => {
  const later = { identityType: 'hero_2', imageUrl: 'giant' };
  const first = { identityType: 'hero_1', imageUrl: 'tiny' };
  const single = { identityType: 'hero', imageUrl: 'hero' };
  expect(primaryHeroImage([later, first, single])).toBe('hero');
  expect(primaryHeroImage([later, first])).toBe('tiny');
  expect(primaryHeroImage([{ ...single, imageUrl: null }, later, first])).toBe('tiny');
  expect(primaryHeroImage([later])).toBeNull();
});
