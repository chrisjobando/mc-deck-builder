import { expect, it } from 'vitest';

import { groupHeroCopies, groupHeroSets } from '@/lib/heroSets';

const card = {
  heroId: '59001a',
  id: '59008',
  isPermanent: false,
  quantity: 2,
  setPosition: 1,
  setType: 'hero',
};

it('stacks actual printings in set order without changing signature quantities or resources', () => {
  const first = {
    ...card,
    id: '01043a',
    name: 'Wakanda Forever!',
    type: 'event',
    text: 'Resolve abilities.',
    quantity: 1,
    imageUrl: 'first.png',
    resourceEnergy: 1,
    resourceWild: 0,
  };
  const last = {
    ...first,
    id: '01043d',
    setPosition: 6,
    quantity: 2,
    imageUrl: 'last.png',
    resourceEnergy: 0,
    resourceWild: 1,
  };
  const { signature } = groupHeroSets([last, first], card.heroId);
  const stacks = groupHeroCopies(signature.cards);
  expect(stacks).toEqual([[first, last, last]]);
  expect(signature).toMatchObject({ count: 3, cards: [first, last] });
});

it('uses each player printing’s quantity without merging same-title variants in Browse', () => {
  const first = { ...card, heroId: null, setType: null, name: 'Event', type: 'event', text: null };
  const other = { ...first, id: 'second', quantity: 1 };
  expect(groupHeroCopies([first, other])).toEqual([[first, first], [other]]);
});

it('keeps different hero sets, titles, types and rules apart even when art is missing', () => {
  const face = {
    ...card,
    quantity: 1,
    name: 'Phoenix Force',
    type: 'upgrade',
    text: 'A',
    imageUrl: null,
  };
  const separate = [
    face,
    { ...face, text: 'B' },
    { ...face, type: 'event' },
    { ...face, setType: 'Gift Deck' },
    { ...face, heroId: 'another' },
    { ...face, name: 'Other' },
  ];
  expect(groupHeroCopies(separate)).toEqual(separate.map((item) => [item]));
});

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
