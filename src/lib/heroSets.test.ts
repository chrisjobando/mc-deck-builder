import { expect, it } from 'vitest';

import { groupHeroSets } from '@/lib/heroSets';

const card = {
  heroId: '59001a',
  id: '59008',
  isPermanent: false,
  quantity: 2,
  setPosition: 1,
  setType: 'hero',
};

it('keeps both Hercules decks separate from signature cards and orders each set by position', () => {
  const { signature, extras } = groupHeroSets(
    [
      card,
      { ...card, id: '59003', quantity: 1, setPosition: 2, setType: 'Labor Deck' },
      { ...card, id: '59005', quantity: 1, isPermanent: true, setType: 'Gift Deck' },
      { ...card, id: '59002', quantity: 1, setType: 'Labor Deck' },
      { ...card, heroId: null, id: '01088' },
      { ...card, heroId: '36001a', setType: 'Weather Deck' },
    ],
    card.heroId
  );
  expect(signature.cards).toEqual([card]);
  expect(
    extras.map((group) => [group.name, group.count, group.cards.map((item) => item.id)])
  ).toEqual([
    ['Gift Deck', 1, ['59005']],
    ['Labor Deck', 2, ['59002', '59003']],
  ]);
});

it('counts copies for repeated extras without treating set-aside upgrades as deck cards', () => {
  const { signature, extras } = groupHeroSets(
    [
      {
        ...card,
        id: '46002',
        heroId: '46001a',
        setType: 'Frostbite',
        isPermanent: true,
        quantity: 6,
      },
    ],
    '46001a'
  );
  expect(signature.count).toBe(0);
  expect(extras[0].count).toBe(6);
  const rogue = groupHeroSets([{ ...card, id: '38002', heroId: '38001a', quantity: 1 }], '38001a');
  expect(rogue.signature.cards).toEqual([]);
  expect(rogue.extras[0].count).toBe(1);
});
