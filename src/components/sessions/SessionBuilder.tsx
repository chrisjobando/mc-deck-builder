import { useMemo } from 'react';

import DeckBuilder from '@/components/builder/DeckBuilder';
import { LobbyError } from '@/components/sessions/LobbyForm';
import { saveSessionDeck, seatAction } from '@/components/sessions/requests';
import { useLobby } from '@/components/sessions/useLobby';
import { sameAspects, teamAvailability } from '@/lib/sessionBuild';

import type { ComponentProps } from 'react';

import type { readLobby } from '@/components/sessions/requests';
import type { LobbySnapshot } from '@/lib/sessions';

type Props = Omit<ComponentProps<typeof DeckBuilder>, 'collection' | 'team' | 'onSave'> & {
  onRead?: typeof readLobby;
  onSave?: typeof saveSessionDeck;
  room: LobbySnapshot;
  seatId?: string;
  userId: string;
};

export default function SessionBuilder({
  onRead,
  onSave = saveSessionDeck,
  room,
  seatId,
  userId,
  ...builder
}: Props) {
  const { session, error, refresh } = useLobby(room, onRead);
  const { initial, pool, precon } = builder;
  const availability = useMemo(
    () =>
      teamAvailability(
        pool,
        session.productCounts,
        session.participants
          .filter((p) => p.userId !== userId)
          .map((p) => {
            const progress = session.progress.find((entry) => entry.userId === p.userId);
            return {
              cards: progress?.cards ?? [],
              uniqueNames:
                progress?.uniqueNames ??
                session.signatures
                  .filter((c) => c.heroId === p.heroCardId && c.isUnique)
                  .map((c) => c.name),
              name: p.userName || 'Teammate',
            };
          })
      ),
    [pool, session, userId]
  );
  const closed = session.status !== 'building';
  const player = session.participants.find((p) => p.userId === userId);
  if (
    !player ||
    !player.isLocked ||
    player.heroCardId !== builder.hero.id ||
    !sameAspects(initial.aspects, player.aspects)
  )
    return (
      <p className="ob-notice" role="alert">
        This seat has changed.{' '}
        <a className="underline" href={`/sessions/${session.inviteCode}`}>
          Return to the lobby
        </a>
      </p>
    );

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
        onSave={(draft, id, version) => onSave(session.inviteCode, draft, id, version, seatId)}
        precon={precon && sameAspects(initial.aspects, precon.aspects) ? precon : undefined}
        team={{
          availability,
          session,
          userId,
          seatId,
          onReserve: async (reserved, version) => {
            await seatAction(session.inviteCode, { action: 'reserve', seatId, reserved, version });
            await refresh();
          },
        }}
      />
    </div>
  );
}
