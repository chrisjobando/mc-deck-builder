import { useMemo } from 'react';

import DeckBuilder from '@/components/builder/DeckBuilder';
import { LobbyError } from '@/components/sessions/LobbyForm';
import { saveSessionDeck, seatAction } from '@/components/sessions/requests';
import { useLobby } from '@/components/sessions/useLobby';
import { unpackPool } from '@/lib/builderPool';
import { sameAspects, teamAvailability } from '@/lib/sessionBuild';

import type { ComponentProps } from 'react';

import type { readLobby } from '@/components/sessions/requests';
import type { BuilderPool } from '@/lib/builderPool';
import type { LobbySnapshot } from '@/lib/sessions';

type Props = Omit<ComponentProps<typeof DeckBuilder>, 'collection' | 'team' | 'onSave' | 'pool'> & {
  onRead?: typeof readLobby;
  onSave?: typeof saveSessionDeck;
  pool: BuilderPool;
  room: LobbySnapshot;
  seatId?: string;
  userId: string;
};

export default function SessionBuilder({
  onRead,
  onSave = saveSessionDeck,
  pool: packed,
  room,
  seatId,
  userId,
  ...builder
}: Props) {
  const { session, error, recap, refresh } = useLobby(room, onRead, 'builder');
  const { initial, precon } = builder;
  const pool = useMemo(() => unpackPool(packed), [packed]);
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
      {recap && !closed && !error && (
        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]" role="status">
          {recap}
        </p>
      )}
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
        pool={pool}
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
