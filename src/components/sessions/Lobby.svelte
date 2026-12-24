<script lang="ts">
  import { Button, Dialog, TextField } from '@chrisjobando/obando-ui/svelte';
  import { ArrowLeft, ChevronDown, Crown, Pencil, RefreshCw, UserRoundPlus } from '@lucide/svelte';
  import { onMount, untrack } from 'svelte';

  import {
    getLobbyRegistration,
    hasLobbyRegistration,
  } from '@/components/app/PreviewControls.svelte';
  import AspectChip from '@/components/cards/AspectChip.svelte';
  import { guardDialog } from '@/components/sessions/dialogGuard';
  import HeroDraft from '@/components/sessions/HeroDraft.svelte';
  import Invite from '@/components/sessions/Invite.svelte';
  import LobbyError from '@/components/sessions/LobbyError.svelte';
  import LobbyForm from '@/components/sessions/LobbyForm.svelte';
  import { readLobby, seatAction } from '@/components/sessions/requests';
  import { useChangedSeat } from '@/components/sessions/useChangedSeat.svelte.ts';
  import { useLobby } from '@/components/sessions/useLobby.svelte.ts';
  import { ApiError } from '@/lib/clientFetch';
  import { claimedBy, draftHeroName } from '@/lib/heroDraft';
  import { ALL_PACKS } from '@/lib/packs';
  import { initials } from '@/lib/profile';
  import {
    difficultyOptions,
    encounterSelection,
    EXPERT_SETS,
    STANDARD_SETS,
  } from '@/lib/scenario';
  import {
    COLLECTION_MODES,
    MAX_PLAYERS,
    sessionBuildUrl,
    STATUS_LABEL,
  } from '@/lib/sessionConstants';
  import { cn } from '@/lib/utils';

  import type { draftAction, saveLobby } from '@/components/sessions/requests';
  import type { DraftHero } from '@/lib/heroDraft';
  import type { EncounterSet } from '@/lib/lobby';
  import type { LobbySnapshot } from '@/lib/sessions';

  import { resolve } from '$app/paths';
  let { heroes, initial, onAction, onRead = readLobby, onSave, sets, userId }: Props = $props();
  type Props = {
    heroes: DraftHero[];
    initial: LobbySnapshot;
    onAction?: typeof draftAction;
    onRead?: typeof readLobby;
    onSave?: typeof saveLobby;
    sets: EncounterSet[];
    userId: string;
  };
  const lobby = untrack(() => useLobby(initial, onRead));
  if (import.meta.env.DEV && hasLobbyRegistration()) {
    const register = getLobbyRegistration();
    onMount(() => register(lobby));
  }
  let { error, recap, refresh, refreshing, session } = $derived(lobby);
  const seatChange = useChangedSeat(() => session);
  let changed = $derived(seatChange.id);
  let code = $derived(initial.inviteCode);
  let host = $derived(session.hostId === userId);
  let name = $state('');
  const { oncancel, setOpen } = guardDialog(
    () => setupBusy,
    (value) => (setupOpen = value)
  );
  let setupBusy = $state(false);
  let setupMounted = $state(false);
  let setupOpen = $state(false);
  let busy = $state(false);
  let seatError: Error | null = $state(null);
  let handoff = $state('');
  async function manage(action: Parameters<typeof seatAction>[1]) {
    if (busy) return;
    busy = true;
    seatError = null;
    handoff = '';
    try {
      await seatAction(code, action);
      if (action.action === 'add') name = '';
      if (action.action === 'approve' || action.action === 'decline') {
        const player = session.participants.find((p) => p.id === action.seatId);
        handoff = `${player?.request?.name ?? 'Player'}’s request ${action.action === 'approve' ? 'approved' : 'declined'}.`;
      }
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      seatError = cause;
    } finally {
      await refresh();
      busy = false;
    }
  }
  let owner = $derived(session.participants.find((p) => p.userId === session.collectionOwnerId));
  let count = $derived(session.participants.length);
  let full = $derived(count >= MAX_PLAYERS);
  let accepting = $derived(session.status === 'draft' || session.status === 'drafting');
  function setTitle(value: string) {
    return sets.find((s) => s.setCode === value)?.setName ?? value;
  }
  let difficulty = $derived(difficultyOptions(sets, session.villainSetCode));
  let { standard, expert, modules } = $derived(encounterSelection(session.modularSetCodes));
  let encounterSets = $derived(
    [
      difficulty.standard && STANDARD_SETS.get(standard),
      difficulty.expert && EXPERT_SETS.get(expert),
    ].filter(Boolean)
  );
  let products = $derived(ALL_PACKS.filter((pack) => session.productCounts[pack.code]));
  let mode = $derived(COLLECTION_MODES[session.collectionMode]);
  let unavailable = $derived(error instanceof ApiError && [401, 403, 404].includes(error.status));
</script>

<div class="mx-auto max-w-4xl space-y-5">
  <div class="flex items-center justify-between gap-2">
    <a class="mc-action" href={resolve('/sessions')}>
      <ArrowLeft aria-hidden="true" class="size-4" />
      Multiplayer
    </a>
    <button
      class="mc-action"
      disabled={refreshing}
      onclick={() => void refresh(true)}
      type="button"
    >
      <RefreshCw aria-hidden="true" class="size-4" />
      {#if refreshing}Refreshing…{:else}Refresh{/if}
    </button>
  </div>
  {#if error}<LobbyError {error} />{/if}
  {#if error && !unavailable}<p class="text-sm text-muted-foreground" role="status">
      Reconnecting. Showing the last confirmed lineup.
    </p>{/if}
  {#if !error && recap}<p
      class="text-sm text-muted-foreground [overflow-wrap:anywhere]"
      role="status"
    >
      Last update: {recap}
    </p>{/if}
  {#if !unavailable}<header class="ob-surface mc-panel p-4 sm:p-6">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="mc-badge">{STATUS_LABEL[session.status]}</span>
        {#if host && session.status === 'draft'}<button
            class="mc-action"
            onclick={() => {
              setupMounted = true;
              setupOpen = true;
            }}
            type="button"
          >
            <Pencil aria-hidden="true" class="size-4" />
            Edit setup
          </button>{/if}
      </div>
      <h1 class="mt-2 text-3xl font-bold tracking-tight [overflow-wrap:anywhere] sm:text-4xl">
        {session.name}
      </h1>
      {#if (accepting && !full) || (session.status === 'building' && session.participants.some((p) => p.managed && p.deckId))}<Invite
          {code}
        />{:else}<p class="mt-3 text-muted-foreground">
          {#if full}All four seats are taken.{:else}This session is closed to new players.{/if}
        </p>{/if}
    </header>{/if}
  <Dialog bind:open={() => setupOpen, setOpen} {oncancel} title="Session setup">
    {#if setupMounted && host && session.status === 'draft' && (!unavailable || (error instanceof ApiError && error.status === 401))}<LobbyForm
        bind:busy={setupBusy}
        initial={session}
        {onSave}
        {sets}
        {userId}
      />{/if}
  </Dialog>
  {#if !unavailable}
    <div class="grid items-start gap-5 md:grid-cols-2">
      <div class={session.status === 'drafting' ? 'min-w-0' : 'md:col-span-2'}>
        <HeroDraft {heroes} {onAction} {refresh} {session} {userId} />
      </div>
      <section aria-live="polite" class="min-w-0 divide-y rounded-2xl border bg-card px-5">
        <h2 class="flex justify-between py-4 text-xl font-semibold">
          {#if session.status === 'draft'}Players{:else}Team lineup{/if}
          <span class="tabular-nums text-muted-foreground">
            {count} / {MAX_PLAYERS}
          </span>
        </h2>
        {#each session.participants as player (player.id)}
          {const progress = $derived(session.progress.find((p) => p.userId === player.userId))}
          {const request = $derived(player.request)}
          <div
            class="flex min-h-16 flex-wrap items-center gap-3 py-2 data-[changed=true]:bg-secondary motion-safe:transition-colors"
            data-changed={changed === player.id}
          >
            <span
              class="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted"
            >
              <span>{initials(player.userName)}</span>
              {#if player.heroImageUrl || player.userImage}<img
                  alt=""
                  class="absolute inset-0 size-full object-cover"
                  src={player.heroImageUrl ?? player.userImage ?? undefined}
                  onerror={(event) => {
                    (event.currentTarget as HTMLImageElement).hidden = true;
                  }}
                />{/if}
            </span>
            <span class="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">
              {player.userName || 'Player'}
              {#if player.managed}<span class="font-normal text-muted-foreground">
                  · Host managed
                </span>{/if}
              {#if player.userId === userId}<span class="font-normal text-muted-foreground">
                  (you)
                </span>{/if}
              {#if session.status !== 'draft'}<span class="mt-1 block space-y-1">
                  <span class="block text-sm font-medium">
                    {draftHeroName(heroes, player.heroCardId) ??
                      player.heroName ??
                      'Choosing a hero'}
                    {#if player.heroCardId}{#if player.isLocked}
                        · Locked in{:else}{#if claimedBy(session.participants, player.userId, player.heroCardId)}
                          · Pick taken{:else}
                          · Tentative{/if}{/if}{/if}
                  </span>
                  <span class="flex flex-wrap gap-1">
                    {#each player.aspects as aspect (aspect)}<AspectChip
                        {aspect}
                        size="xs"
                      />{/each}
                  </span>
                  {#if !accepting}<span class="block text-sm font-normal text-muted-foreground">
                      {#if progress}{`${player.deckName} · ${progress.totalCards} cards · ${progress.legal ? 'Legal' : 'Needs edits'}`}{:else}No
                        saved deck{/if}
                      {#if !!player.reserved.length}{` · ${player.reserved.length} protected`}{/if}
                    </span>{/if}
                </span>{/if}
            </span>
            {#if player.userId === session.hostId}<span
                class="flex items-center gap-1 text-sm font-semibold text-ring"
              >
                <Crown aria-hidden="true" class="size-4" />
                Host
              </span>{/if}
            {#if host && player.managed}
              {#if accepting}<button
                  class="mc-action"
                  disabled={busy}
                  onclick={() => void manage({ action: 'remove', seatId: player.id })}
                  type="button"
                >
                  Remove seat
                </button>{:else}{#if session.status === 'building'}<a
                    class="mc-action"
                    href={resolve(`/build?${sessionBuildUrl(code, player.id).split('?')[1]}`)}
                  >
                    {#if player.deckId}Edit deck{:else}Build deck{/if}
                  </a>{:else}{#if player.deckId}<a
                      class="mc-action"
                      href={resolve('/decks/[id]', { id: player.deckId })}
                    >
                      View deck
                    </a>{/if}{/if}{/if}
              {#if request && session.status === 'building'}<div
                  class="w-full space-y-2 border-l-2 border-ring pl-3 text-sm"
                >
                  <p class="[overflow-wrap:anywhere]">
                    <strong>{request.name}</strong> requested this seat. Approving gives them control
                    of a private copy of the main deck. Your original, sideboard and notes stay with you.
                  </p>
                  <div class="flex flex-wrap gap-2">
                    {#each ['approve', 'decline'] as const as action (action)}<Button
                        disabled={busy}
                        onclick={() =>
                          void manage({
                            action,
                            seatId: player.id,
                            requester: request.id,
                            deckId: player.deckId,
                            version: request.version,
                          })}
                        variant={action === 'approve' ? 'primary' : 'secondary'}
                      >
                        {#if action === 'approve'}Approve handoff{:else}Decline{/if}
                      </Button>{/each}
                  </div>
                </div>{/if}
            {/if}
          </div>{/each}
        {#if handoff}<p class="py-3 text-sm [overflow-wrap:anywhere]" role="status">
            {handoff}
          </p>{/if}
        {#if seatError}<LobbyError error={seatError} />{/if}
        {#if host && accepting && !full}<form
            class="space-y-2 py-4"
            onsubmit={(e) => {
              e.preventDefault();
              void manage({ action: 'add', name });
            }}
          >
            <TextField
              disabled={busy}
              hint="You pick and build for this seat. It adds no extra cards to your collection."
              label="Prepare a deck for someone else"
              maxlength={40}
              placeholder="Seat name, e.g. Sam"
              required
              bind:value={name}
            />
            <Button disabled={busy || !name.trim()} type="submit" variant="secondary">
              <UserRoundPlus aria-hidden="true" class="size-4" />
              Add seat
            </Button>
          </form>{:else}{#if accepting && !full}<p
              class="flex items-center gap-3 py-4 text-sm text-muted-foreground"
            >
              <UserRoundPlus aria-hidden="true" class="size-5" />
              {MAX_PLAYERS - count}
              {#if MAX_PLAYERS - count === 1}seat{:else}seats{/if} available
            </p>{/if}{/if}
        {#if host && session.status === 'building' && session.participants.some((p) => p.managed)}<p
            class="py-3 text-sm text-muted-foreground"
          >
            Save a prepared deck, then share the invite code. A friend can request the seat here,
            even at a full table.
          </p>{/if}
      </section>
      <div
        class={cn(
          'min-w-0 divide-y rounded-2xl border bg-card px-5',
          session.status === 'drafting' &&
            'md:col-span-2 md:grid md:grid-cols-2 md:divide-x md:divide-y-0 md:[&>section:first-child]:pr-5 md:[&>section:last-child]:pl-5'
        )}
      >
        <section class="space-y-2 py-4">
          <h2 class="text-xl font-semibold">Scenario</h2>
          <p class="font-medium">
            {#if session.villainSetCode}{setTitle(session.villainSetCode)}{:else}No villain selected{/if}
          </p>
          {#if encounterSets.length > 0}<p class="text-sm">
              Encounter sets: {encounterSets.join(' + ')}
            </p>{/if}
          <p class="text-sm text-muted-foreground">
            {#if modules.length}{`Modular sets: ${modules.map(setTitle).join(', ')}`}{:else}No
              modular sets selected{/if}
          </p>
        </section>
        <section class="space-y-2 py-4">
          <h2 class="text-xl font-semibold">Shared collection</h2>
          <p class="font-medium">
            {mode.label}
            {#if owner}{` · ${owner.userName || 'Player'}`}{/if}
          </p>
          <p class="text-sm text-muted-foreground">
            {mode.detail} Players without tracking contribute only the Core Set.
          </p>
          <details class="mc-disclosure">
            <summary>
              <span class="flex-1">
                {products.length} distinct {#if products.length === 1}product{:else}products{/if}
              </span>
              <ChevronDown aria-hidden="true" class="size-4" />
            </summary>
            <ul class="max-h-64 divide-y overflow-y-auto text-sm">
              {#each products as pack (pack.code)}<li class="flex justify-between gap-2 py-2">
                  <span>{pack.name}</span>
                  <strong>×{session.productCounts[pack.code]}</strong>
                </li>{/each}
            </ul>
          </details>
          <a class="mc-action" href={resolve('/collection')}> My collection </a>
        </section>
      </div>
    </div>
  {/if}
</div>
