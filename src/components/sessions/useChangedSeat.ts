import { useEffect, useRef, useState } from 'react';

import type { LobbySnapshot } from '@/lib/sessions';

type Lineup = {
  participants: Pick<
    LobbySnapshot['participants'][number],
    | 'aspects'
    | 'deckId'
    | 'deckName'
    | 'heroCardId'
    | 'id'
    | 'isLocked'
    | 'request'
    | 'reserved'
    | 'userId'
    | 'userName'
  >[];
  progress: Pick<LobbySnapshot['progress'][number], 'cards' | 'legal' | 'totalCards' | 'userId'>[];
  status: LobbySnapshot['status'];
};

export function changedSeat(previous: Lineup, current: Lineup) {
  if (previous.status !== current.status) return;
  function summary(room: Lineup, seat: Lineup['participants'][number]) {
    const progress = room.progress.find((p) => p.userId === seat.userId);
    return JSON.stringify([
      seat.userId,
      seat.userName,
      seat.heroCardId,
      seat.aspects,
      seat.isLocked,
      seat.deckId,
      seat.deckName,
      progress?.totalCards,
      progress?.legal,
      progress?.cards.map(({ cardId, quantity }) => [cardId, quantity]).sort(),
      seat.request?.id,
      [...seat.reserved].sort(),
    ]);
  }
  const changed = current.participants.filter((seat) => {
    const old = previous.participants.find((p) => p.id === seat.id);
    return !old || summary(previous, old) !== summary(current, seat);
  });
  return changed.length === 1 ? changed[0].id : undefined;
}

export function useChangedSeat(session?: LobbySnapshot) {
  const previous = useRef(session);
  const [highlight, setHighlight] = useState<{ id: string }>();
  useEffect(() => {
    const id = previous.current && session && changedSeat(previous.current, session);
    previous.current = session;
    if (id) setHighlight({ id });
  }, [session]);
  useEffect(() => {
    if (!highlight) return;
    const timer = window.setTimeout(() => setHighlight(undefined), 1500);
    return () => window.clearTimeout(timer);
  }, [highlight]);
  return highlight?.id;
}
