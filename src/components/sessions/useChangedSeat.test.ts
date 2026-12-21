import { expect, it } from 'vitest';

import { changedSeat } from '@/components/sessions/useChangedSeat';

const seat = {
  id: '1',
  userId: 'host',
  userName: 'A',
  heroCardId: 'hero',
  aspects: [],
  isLocked: true,
  deckId: 'deck',
  deckName: 'Deck',
  request: null,
  reserved: ['x', 'y'],
};
const room = {
  status: 'building' as const,
  participants: [seat, { ...seat, id: '2', userId: 'seat:2', userName: 'B' }],
  progress: [
    { userId: 'seat:2', totalCards: 40, legal: true, cards: [{ cardId: 'x', quantity: 1 }] },
  ],
};

it('highlights one changed seat, including a reservation change or a handoff', () => {
  const managed = room.participants[1];
  for (const update of [
    { reserved: ['y', 'z'] },
    { userId: 'new-player' },
    { request: { id: 'player', name: 'C', version: 'old' } },
  ]) {
    expect(changedSeat(room, { ...room, participants: [seat, { ...managed, ...update }] })).toBe(
      '2'
    );
  }
  expect(changedSeat(room, { ...room, progress: [] })).toBe('2');
  const swapped = structuredClone(room);
  swapped.progress[0].cards[0].cardId = 'y';
  expect(changedSeat(room, swapped)).toBe('2');
});

it('does not replay a highlight for equivalent snapshots or attribute a phase change to a player', () => {
  const next = structuredClone(room);
  next.participants.reverse();
  next.participants[0].reserved.reverse();
  expect(changedSeat(room, next)).toBeUndefined();
  expect(changedSeat(room, { ...room, status: 'completed', progress: [] })).toBeUndefined();
  expect(
    changedSeat(room, {
      ...room,
      participants: room.participants.map((p) => ({ ...p, reserved: [] })),
    })
  ).toBeUndefined();
});
