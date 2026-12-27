<script lang="ts">
  import { Link } from '@chrisjobando/obando-ui/svelte';
  import { untrack } from 'svelte';

  import DeckBuilder from '@/components/builder/DeckBuilder.svelte';
  import LobbyError from '@/components/sessions/LobbyError.svelte';
  import { saveSessionDeck, seatAction } from '@/components/sessions/requests';
  import { useLobby } from '@/components/sessions/useLobby.svelte.ts';
  import { unpackPool } from '@/lib/builderPool';
  import { sameAspects, teamAvailability } from '@/lib/sessionBuild';

  import type { ComponentProps } from 'svelte';

  import type { readLobby } from '@/components/sessions/requests';
  import type { BuilderPool } from '@/lib/builderPool';
  import type { LobbySnapshot } from '@/lib/sessions';

  import { resolve } from '$app/paths';
  let {
    onRead,
    onSave = saveSessionDeck,
    pool: packed,
    room,
    seatId,
    userId,
    ...builder
  }: Props = $props();
  type Props = Omit<
    ComponentProps<typeof DeckBuilder>,
    'collection' | 'team' | 'onSave' | 'pool'
  > & {
    onRead?: typeof readLobby;
    onSave?: typeof saveSessionDeck;
    pool: BuilderPool;
    room: LobbySnapshot;
    seatId?: string;
    userId: string;
  };
  const lobby = untrack(() => useLobby(room, onRead, 'builder'));
  let { session, error, recap, refresh } = $derived(lobby);
  let { initial, precon } = $derived(builder);
  let pool = $derived.by(() => unpackPool(packed));
  let availability = $derived.by(() =>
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
    )
  );
  let closed = $derived(session.status !== 'building');
  let player = $derived(session.participants.find((p) => p.userId === userId));
</script>

{#if !player || !player.isLocked || player.heroCardId !== builder.hero.id || !sameAspects(initial.aspects, player.aspects)}<p
    class="ob-notice"
    role="alert"
  >
    This seat has changed.
    <Link href={resolve('/sessions/[code]', { code: session.inviteCode })}>
      Return to the lobby
    </Link>
  </p>{:else}<div class="space-y-3">
    {#if error}<LobbyError {error} />{/if}
    {#if recap && !closed && !error}<p
        class="text-sm text-muted-foreground [overflow-wrap:anywhere]"
        role="status"
      >
        {recap}
      </p>{/if}
    {#if closed}<p class="ob-notice" role="status">
        Building is closed. New changes can’t be saved until the host reopens it.
        <Link href={resolve('/sessions/[code]', { code: session.inviteCode })}>
          Return to the lobby
        </Link>
      </p>{/if}
    <DeckBuilder
      {...builder}
      collection={{
        collectionTracking: session.soloTracking ?? true,
        ownedPacks: Object.keys(session.productCounts),
      }}
      onSave={(draft, id, version) => onSave(session.inviteCode, draft, id, version, seatId)}
      {pool}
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
  </div>{/if}
