<script lang="ts">
  import { Button, Dialog } from '@chrisjobando/obando-ui/svelte';
  import { ChevronRight, Lock, ShieldAlert } from '@lucide/svelte';

  import AspectMark from '@/components/cards/AspectMark.svelte';
  import HeroPicker from '@/components/sessions/HeroPicker.svelte';
  import LobbyError from '@/components/sessions/LobbyError.svelte';
  import { draftAction } from '@/components/sessions/requests';
  import { dialogInteractions } from '@/components/ui/dialogInteractions';
  import { getAvailableAspects, getMaxAspects } from '@/lib/deckRules';
  import { claimedBy, draftHeroName, pickError } from '@/lib/heroDraft';
  import { sessionBuildUrl } from '@/lib/sessionConstants';

  import type { Aspect } from '@/lib/db';
  import type { DraftHero } from '@/lib/heroDraft';
  import type { LobbySnapshot } from '@/lib/sessions';

  import { resolve } from '$app/paths';
  let { heroes, onAction = draftAction, refresh, session, userId }: Props = $props();
  type Props = {
    heroes: DraftHero[];
    onAction?: typeof draftAction;
    refresh: () => Promise<void>;
    session: LobbySnapshot;
    userId: string;
  };
  let busy = $state(false);
  let error: Error | null = $state(null);
  let host = $derived(session.hostId === userId);
  let selected = $derived(userId);
  let seats = $derived(
    session.participants.filter((p) => p.userId === userId || (host && p.managed))
  );
  let playerId = $derived(
    session.status === 'drafting' && seats.some((p) => p.userId === selected) ? selected : userId
  );
  let player = $derived(seats.find((p) => p.userId === playerId));
  let hero = $derived(heroes.find((item) => item.id === player?.heroCardId));
  let products = $derived(new Set(Object.keys(session.productCounts)));
  let aspects = $derived(player?.aspects ?? []);
  let limit = $derived(getMaxAspects(hero ?? null));
  let available = $derived(getAvailableAspects(products));
  let invalidAspect = $derived(aspects.some((aspect) => !available.includes(aspect)));
  let claimed = $derived(hero && claimedBy(session.participants, playerId, hero.id));
  let outside = $derived(hero && !(hero.packCode && products.has(hero.packCode)));
  let ready = $derived(!!hero && !claimed && !pickError(hero, aspects, true, products));
  let locked = $derived(session.participants.filter((p) => p.isLocked).length);
  async function change(action: Parameters<typeof draftAction>[1]) {
    if (busy) return;
    busy = true;
    error = null;
    try {
      await onAction(
        session.inviteCode,
        action,
        player?.managed && !('status' in action) ? player.id : undefined
      );
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      error = cause;
    } finally {
      await refresh();
      busy = false;
    }
  }
  function toggle(aspect: Aspect) {
    if (!hero) return;
    const next = aspects.includes(aspect)
      ? aspects.filter((a) => a !== aspect)
      : limit === 1
        ? [aspect]
        : [...aspects, aspect];
    void change({ heroCardId: hero.id, aspects: next });
  }
  let nextPick = $derived(seats.find((seat) => !seat.isLocked));
  let waiting = $derived(session.participants.filter((p) => !p.isLocked));
</script>

{#if session.status === 'building' || session.status === 'completed'}
  {const complete = $derived(session.status === 'completed')}
  {const legal = $derived(session.progress.filter((p) => p.legal).length)}
  {const unfinished = $derived(
    session.participants.filter(
      (p) => !session.progress.some((entry) => entry.userId === p.userId && entry.legal)
    )
  )}
  {const next = $derived(seats.find((p) => p.isLocked && unfinished.includes(p)))}
  {const request = $derived(host && seats.find((p) => p.managed && p.request))}
  {const buildUrl = $derived(sessionBuildUrl(session.inviteCode))}
  <section class="space-y-3 rounded-2xl border bg-card p-4 sm:p-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-xl font-semibold" role="status">
        {#if complete}Session complete{:else}{`${legal} of ${session.participants.length} decks legal`}{/if}
      </h2>
      <div class="flex flex-wrap items-center gap-3">
        {#if host}<Button
            disabled={busy || (!complete && legal !== session.participants.length)}
            onclick={() => void change({ status: complete ? 'building' : 'completed' })}
            variant="secondary"
          >
            {#if complete}Reopen building{:else}Complete session{/if}
          </Button>{/if}
        {#if !complete && player?.isLocked}<a
            class="ob-button"
            href={resolve(`/build?${buildUrl.split('?')[1]}`)}
          >
            {#if player.deckId}Continue building{:else}Build my deck{/if}
          </a>{/if}
        {#if complete && (host || session.hasResult)}<a
            class="ob-button"
            href={resolve(`/games?session=${session.inviteCode}`)}
          >
            {#if session.hasResult}View game result{:else}Log game{/if}
          </a>{/if}
        {#if complete && player?.deckId}<a
            class="ob-button"
            data-variant="secondary"
            href={resolve('/decks/[id]', { id: player.deckId })}
          >
            View my deck
          </a>{/if}
      </div>
    </div>
    {#if complete}{#if !host && !session.hasResult}<p class="text-sm text-muted-foreground">
          The host can log the game result.
        </p>{/if}{:else}
      <p class="text-sm font-medium [overflow-wrap:anywhere]" role="status">
        {#if request}Review the handoff request for {request.userName} in the team lineup.{:else}{#if next?.managed}<a
              class="mc-action"
              href={resolve(`/build?${sessionBuildUrl(session.inviteCode, next.id).split('?')[1]}`)}
            >
              Finish {next.userName}’s deck
            </a>{:else}{#if next}Finish your deck and save it to the team.{:else}{#if unfinished.length}{`Waiting for legal decks from ${unfinished.map((p) => p.userName || 'a teammate').join(', ')}.`}{:else}{#if host}All
                  decks are legal. You can complete the session.{:else}All decks are legal. The host
                  can complete the session.{/if}{/if}{/if}{/if}{/if}
      </p>
      <p class="text-sm text-muted-foreground">
        Decks autosave. Sideboards and notes stay private.
        {#if session.conflicts.length}Even legal decks can need the same physical copy. Shared card
          warnings don’t block completion.{:else}No shared-copy or unique-card warnings for the
          current lineup.{/if}
      </p>
    {/if}
    {#if !complete && !!session.conflicts.length}<details class="mc-disclosure border-t text-sm">
        <summary>
          <ShieldAlert aria-hidden="true" class="size-4 shrink-0" />
          <span class="flex-1">Shared card warnings ({session.conflicts.length})</span>
          <ChevronRight aria-hidden="true" class="size-4" />
        </summary>
        {#if player?.isLocked}<a
            class="mc-action"
            href={resolve(`/build?${buildUrl.split('?')[1]}&teamPlan=1`)}
          >
            Review my team plan
          </a>{/if}
        <ul class="list-disc space-y-1 pl-4 [overflow-wrap:anywhere]">
          {#each session.conflicts as message, i (i)}<li>{message}</li>{/each}
        </ul>
      </details>{/if}
    {#if error}<LobbyError {error} />{/if}
  </section>{:else}{#if session.status === 'draft'}<div class="space-y-3">
      {#if error}<LobbyError {error} />{/if}
      {#if host}<div class="flex flex-wrap items-center gap-3">
          <Button disabled={busy} onclick={() => void change({ status: 'drafting' })}>
            {#if busy}Starting…{:else}Start draft{/if}
            <ChevronRight aria-hidden="true" class="size-4" />
          </Button>
          <p class="text-sm text-muted-foreground">
            Start the draft when you’re ready to choose heroes.
          </p>
        </div>{:else}<p class="text-sm text-muted-foreground" role="status">
          Waiting for the host to start the draft.
        </p>{/if}
    </div>{:else}{#if !player}{:else}<section
        class="space-y-4 rounded-2xl border bg-card p-4 sm:p-5"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-xl font-semibold">
            {#if seats.length > 1}Choose a lineup{:else}Your pick{/if}
          </h2>
          <span class="text-sm font-medium text-muted-foreground tabular-nums" role="status">
            {locked} of {session.participants.length} locked in
          </span>
        </div>
        {#if seats.length > 1}<label class="ob-field">
            <span>Picking for</span>
            <select
              class="ob-control"
              disabled={busy}
              onchange={(e) => {
                selected = e.currentTarget.value;
                error = null;
              }}
              value={playerId}
            >
              {#each seats as seat (seat.id)}<option value={seat.userId}>
                  {#if seat.managed}{seat.userName}{:else}You{/if} · {seat.heroName ??
                    'Choose hero'}
                  {#if seat.isLocked}
                    (locked){:else}{/if}
                </option>{/each}
            </select>
          </label>{/if}
        <div class="flex flex-wrap items-center gap-4">
          {#if hero?.imageUrl}<img
              alt=""
              class="h-24 w-[4.3rem] rounded-lg object-cover"
              onerror={(e) => {
                (e.currentTarget as HTMLImageElement).hidden = true;
              }}
              src={hero.imageUrl}
            />{/if}
          <div class="min-w-0 flex-1 basis-36 [overflow-wrap:anywhere]">
            <h3 class="text-lg font-semibold">
              {draftHeroName(heroes, player.heroCardId) ?? 'Choose a hero to get started'}
            </h3>
            <p class="text-sm text-muted-foreground">
              {#if hero}{hero.packName}{:else}Pick at the same time as your teammates. The first
                player to lock in claims the hero.{/if}
            </p>
            {#if outside && !claimed}<p class="mt-1 flex items-center gap-1 text-sm font-medium">
                <ShieldAlert aria-hidden="true" class="size-4 shrink-0" />
                <span>
                  Outside the shared collection. {#if !player.isLocked}You can still pick this hero.{/if}
                </span>
              </p>{/if}
          </div>
          {#if !player.isLocked}<HeroPicker
              disabled={busy}
              {heroes}
              onPick={(id) => void change({ heroCardId: id, aspects: [] })}
              {playerId}
              {session}
            />{/if}
        </div>
        {#if claimed}<p class="ob-notice" data-kind="warning" role="alert">
            {claimed.userName || 'A teammate'} locked in {hero?.name} first. Choose another hero.
          </p>{/if}
        {#if hero && !claimed && !player.isLocked}
          <fieldset class="space-y-2" disabled={busy}>
            <legend class="text-sm font-semibold">
              Choose {#if limit === 1}an aspect{:else}{`${limit} aspects`}{/if} · Basic included
            </legend>
            <div class="flex flex-wrap gap-2">
              {#each [...new Set([...available, ...aspects])] as aspect (aspect)}<Button
                  aria-pressed={aspects.includes(aspect)}
                  class="gap-2 px-3 text-sm"
                  disabled={limit > 1 && !aspects.includes(aspect) && aspects.length >= limit}
                  onclick={() => toggle(aspect)}
                  variant="secondary"
                >
                  <AspectMark {aspect} />
                  {aspect}
                </Button>{/each}
            </div>
            {#if invalidAspect}<p class="text-sm text-destructive" role="alert">
                An aspect is no longer available. Deselect it to continue.
              </p>{/if}
          </fieldset>
          {#key `${playerId}:${hero.id}:${aspects.join(',')}`}
            {let confirming = $state(false)}
            <Button disabled={!ready || busy} onclick={() => (confirming = true)}>
              <Lock aria-hidden="true" class="size-4" />
              {#if busy}Updating…{:else}Lock in{/if}
            </Button><Dialog
              bind:open={confirming}
              title={`Lock in ${draftHeroName(heroes, hero.id)}?`}
            >
              <p {@attach dialogInteractions}>
                {aspects.join(' / ')} · Your pick stays reserved until you confirm a change while building.
              </p>
              <div class="flex justify-end gap-3">
                <Button variant="secondary" onclick={() => (confirming = false)}>
                  Keep choosing
                </Button>
                <Button
                  disabled={busy || !ready}
                  onclick={() => {
                    confirming = false;
                    void change({ heroCardId: hero.id, aspects, isLocked: true });
                  }}
                >
                  Confirm lock
                </Button>
              </div>
            </Dialog>
          {/key}
        {/if}
        {#if player.isLocked}
          <p class="flex items-center gap-2 font-semibold text-(--ob-success)">
            <Lock aria-hidden="true" class="size-4" />
            Locked in · {aspects.join(' / ')}
          </p>
          {#if nextPick}<button
              class="mc-action [overflow-wrap:anywhere]"
              disabled={busy}
              onclick={() => {
                selected = nextPick.userId;
                error = null;
              }}
              type="button"
            >
              {#if nextPick.managed}{`Pick for ${nextPick.userName}`}{:else}Make my pick{/if}
            </button>{:else}<p
              class="text-sm text-muted-foreground [overflow-wrap:anywhere]"
              role="status"
            >
              {#if waiting.length}{`Waiting for ${waiting.map((p) => p.userName || 'a teammate').join(', ')} to lock in.`}{:else}{#if host}All
                  picks are locked. You can start building.{:else}Waiting for the host to start
                  building.{/if}{/if}
            </p>{/if}
        {/if}
        {#if error}<LobbyError {error} />{/if}
        {#if host}<div class="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <button
              class="mc-action"
              disabled={busy}
              onclick={() => void change({ status: 'draft' })}
              type="button"
            >
              Return to lobby
            </button>
            <Button
              disabled={busy || locked !== session.participants.length}
              onclick={() => void change({ status: 'building' })}
            >
              Start building
              <ChevronRight aria-hidden="true" class="size-4" />
            </Button>
          </div>{/if}
      </section>{/if}{/if}{/if}
