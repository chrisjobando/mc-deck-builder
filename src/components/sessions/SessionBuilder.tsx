import { useMemo, useRef } from 'react';

import DeckBuilder from '@/components/builder/DeckBuilder';
import { LobbyError } from '@/components/sessions/LobbyForm';
import { saveSessionDeck } from '@/components/sessions/requests';
import { useLobby } from '@/components/sessions/useLobby';
import { sameAspects, teamAvailability } from '@/lib/sessionBuild';

import type { ComponentProps } from 'react';

import type { readLobby } from '@/components/sessions/requests';
import type { LobbySnapshot } from '@/lib/sessions';

type Props = Omit<ComponentProps<typeof DeckBuilder>, 'collection' | 'team' | 'onSave'> & {
  onRead?: typeof readLobby;
  onSave?: typeof saveSessionDeck;
  room: LobbySnapshot;
  userId: string;
  version?: string;
};

export default function SessionBuilder({
  onRead,
  onSave = saveSessionDeck,
  room,
  userId,
  version,
  ...builder
}: Props) {
  const { session, error } = useLobby(room, onRead);
  const revision = useRef(version);
  const { initial, pool, precon } = builder;
  const availability = useMemo(
    () =>
      teamAvailability(
        pool,
        session.productCounts,
        session.progress
          .filter((p) => p.userId !== userId)
          .map((p) => ({
            cards: p.cards,
            uniqueNames: p.uniqueNames,
            name:
              session.participants.find((player) => player.userId === p.userId)?.userName ||
              'Teammate',
          }))
      ),
    [pool, session, userId]
  );
  const closed = session.status !== 'building';

  return (
    <div className="space-y-3">
      {error && <LobbyError error={error} />}
      {closed && (
        <p className="ob-notice" role="status">
          Building is closed. New changes can’t be saved until the host reopens it.{' '}
          <a className="underline" href={`/sessions/${session.inviteCode}`}>
            Return to the lobby
          </a>
        </p>
      )}
      <DeckBuilder
        {...builder}
        collection={{ collectionTracking: true, ownedPacks: Object.keys(session.productCounts) }}
        onSave={async (draft, id) => {
          const saved = await onSave(session.inviteCode, draft, id, revision.current);
          revision.current = saved.version;
          return saved.deckId;
        }}
        precon={precon && sameAspects(initial.aspects, precon.aspects) ? precon : undefined}
        team={{ availability, session, userId }}
      />
    </div>
  );
}
