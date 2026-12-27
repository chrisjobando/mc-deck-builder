<script lang="ts">
  import { Badge, Button, Dialog, List, TextField } from '@chrisjobando/obando-ui/svelte';
  import {
    ArrowLeft,
    Check,
    ChevronDown,
    Crown,
    Pencil,
    RefreshCw,
    UserRoundPlus,
  } from '@lucide/svelte';
  import { onMount, tick, untrack } from 'svelte';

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
  import { dialogInteractions } from '@/components/ui/dialogInteractions';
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

  import type { draftAction, saveLobby } from '@/components/sessions/requests';
  import type { DraftHero } from '@/lib/heroDraft';
  import type { EncounterSet } from '@/lib/lobby';
  import type { LobbySnapshot } from '@/lib/sessions';

  import { resolve } from '$app/paths';
  let {
    campaignId,
    heroes,
    initial,
    onAction,
    onRead = readLobby,
    onSave,
    sets,
    userId,
  }: Props = $props();
  type Props = {
    campaignId: string | null;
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
  const unavailable = $derived(error instanceof ApiError && [401, 403, 404].includes(error.status));
  const editable = $derived(
    host &&
      session.status === 'draft' &&
      (!unavailable || (error instanceof ApiError && error.status === 401))
  );
  const { oncancel, setOpen } = guardDialog(
    () => setupBusy && editable,
    (value) => (setupOpen = value)
  );
  let setupBusy = $state(false);
  let setupMounted = $state(false);
  let setupOpen = $state(false);
  let busy = $state(false);
  let seatError: Error | null = $state(null);
  let handoff = $state('');
  const count = $derived(session.participants.length);
  const full = $derived(count >= MAX_PLAYERS);
  const accepting = $derived(session.status === 'draft' || session.status === 'drafting');
  const canAdd = $derived(accepting && !full && !unavailable);
  let adding = $state(false);
  const addOpen = $derived(adding && canAdd);
  const addDialog = guardDialog(
    () => busy && canAdd,
    (value) => (adding = value)
  );
  const group = $derived(count > 1);
  const readyCount = $derived(session.participants.filter((p) => p.isLocked).length);
  const solo = $derived(!accepting && count === 1);
  const titleId = $props.id();
  let focused: Element | null = null;

  // Recover only if a live update removed the focused control.
  const layout = $derived(
    JSON.stringify([
      session.status,
      session.scenarioLocked,
      session.participants.map((p) => [p.id, p.userId, p.isLocked, p.request?.id]),
    ])
  );
  function restoreFocus() {
    layout;
    const previous = focused;
    if (!previous) return;
    void tick().then(() => {
      if (previous !== focused || document.activeElement !== document.body) return;
      if (!previous.isConnected || previous.closest('dialog:not([open])')) {
        document.getElementById(titleId)?.focus();
      }
    });
  }
  $effect(restoreFocus);

  async function manage(action: Parameters<typeof seatAction>[1]) {
    if (busy || !host || unavailable || (action.action === 'add' && !canAdd)) return;
    busy = true;
    seatError = null;
    handoff = '';
    try {
      await seatAction(code, action);
      if (action.action === 'add') {
        name = '';
        adding = false;
      }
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
  const scenario = $derived(
    [
      session.villainSetCode ? setTitle(session.villainSetCode) : 'No villain selected',
      encounterSets.join(' + '),
    ]
      .filter(Boolean)
      .join(' · ')
  );
</script>

<div
  class="mx-auto max-w-4xl space-y-3"
  onfocusin={(event) => {
    focused = event.target as Element;
  }}
>
  <div class="flex flex-wrap items-center gap-x-2 sm:gap-x-4">
    <a class="mc-action" href={resolve('/games')}>
      <ArrowLeft aria-hidden="true" class="size-4" />
      Games
    </a>
    {#if host && campaignId && session.scenarioLocked}
      <a class="mc-action" href={resolve(`/games?campaign=${encodeURIComponent(campaignId)}`)}>
        Campaign progress
      </a>
    {/if}
    <button
      class="mc-action ml-auto"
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
  {#if !unavailable}
    <header class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div class="min-w-0 space-y-1 [overflow-wrap:anywhere]">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 class="text-3xl font-bold tracking-tight sm:text-4xl" id={titleId} tabindex="-1">
            {session.name}
          </h1>
          <Badge label={STATUS_LABEL[session.status]} />
        </div>
        <p class="font-medium text-muted-foreground">{scenario}</p>
      </div>
      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 empty:hidden">
        {#if editable}
          <button
            aria-haspopup="dialog"
            class="mc-action"
            onclick={() => {
              setupMounted = true;
              setupOpen = true;
            }}
            type="button"
          >
            <Pencil aria-hidden="true" class="size-4" />
            Edit setup
          </button>
        {/if}
        {#if canAdd}
          <Button
            aria-haspopup="dialog"
            disabled={busy}
            onclick={() => {
              seatError = null;
              adding = true;
            }}
            variant="secondary"
          >
            <UserRoundPlus aria-hidden="true" class="size-4" />
            Add player
          </Button>
        {:else if accepting && full}
          <span class="text-sm text-muted-foreground">All four seats are taken.</span>
        {/if}
      </div>
    </header>
    {#if session.status === 'building' && session.participants.some((p) => p.managed && p.deckId)}
      <Invite {code} />
    {/if}
  {/if}
  <Dialog bind:open={() => setupOpen && editable, setOpen} {oncancel} title="Session setup">
    {#if setupMounted && editable}<LobbyForm
        bind:busy={setupBusy}
        initial={session}
        {onSave}
        {sets}
        {userId}
      />{/if}
  </Dialog>
  <Dialog
    bind:open={() => addOpen, addDialog.setOpen}
    oncancel={addDialog.oncancel}
    title="Add player"
  >
    {#if addOpen}
      <div class="space-y-4" {@attach dialogInteractions}>
        <Invite {code} />
        {#if host}
          <form
            class="space-y-3 border-t pt-4"
            onsubmit={(event) => {
              event.preventDefault();
              if (name.trim()) void manage({ action: 'add', name });
            }}
          >
            <TextField
              disabled={busy}
              hint="You choose the hero and build the deck. This seat adds no extra cards."
              label="Prepare a deck for someone else"
              maxlength={40}
              placeholder="Seat name, e.g. Sam"
              required
              bind:value={name}
            />
            <Button {busy} disabled={!name.trim()} type="submit">
              {busy ? 'Adding…' : 'Add seat'}
            </Button>
          </form>
        {/if}
        {#if seatError}<LobbyError error={seatError} />{/if}
      </div>
    {/if}
  </Dialog>
  {#if seatError && !addOpen}<LobbyError error={seatError} />{/if}
  {#if handoff}<p class="text-sm [overflow-wrap:anywhere]" role="status">{handoff}</p>{/if}
  {#if !unavailable}
    <div class="grid items-start gap-4 md:grid-cols-2">
      <div class={['min-w-0', (!group || session.status !== 'drafting') && 'md:col-span-2']}>
        <HeroDraft {heroes} {onAction} {refresh} {session} {userId} />
      </div>
      {#if group || !accepting}
        <section aria-live="polite" class="min-w-0 divide-y rounded-2xl border bg-card px-5">
          <h2
            class="flex flex-wrap items-center justify-between gap-x-3 py-3 text-xl font-semibold"
          >
            {#if solo}
              Your hero and deck
            {:else}
              {session.status === 'draft' ? 'Players' : 'Team lineup'}
              {#if accepting}
                <span class="text-sm font-medium text-muted-foreground tabular-nums">
                  {readyCount} of {count} ready
                </span>
              {/if}
            {/if}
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
                {#if !solo}
                  {player.userName || 'Player'}
                  {#if player.managed}<span class="font-normal text-muted-foreground">
                      · Host managed
                    </span>{/if}
                  {#if player.userId === userId}<span class="font-normal text-muted-foreground">
                      (you)
                    </span>{/if}
                {/if}
                {#if session.status !== 'draft' || player.heroCardId}<span
                    class="mt-1 block space-y-1"
                  >
                    <span class={['block', !solo && 'text-sm font-medium']}>
                      {draftHeroName(heroes, player.heroCardId) ??
                        player.heroName ??
                        'Choosing a hero'}
                      {#if accepting && player.heroCardId && !player.isLocked}
                        · {claimedBy(session.participants, player.userId, player.heroCardId)
                          ? 'Pick taken'
                          : 'Tentative'}
                      {/if}
                    </span>
                    <span class="flex flex-wrap gap-1">
                      {#each player.aspects as aspect (aspect)}<AspectChip
                          {aspect}
                          size="xs"
                        />{/each}
                      {#if accepting && player.isLocked}
                        <span class="inline-flex items-center gap-1 text-sm text-(--ob-success)">
                          <Check aria-hidden="true" class="size-4" /> Ready
                        </span>
                      {/if}
                    </span>
                    {#if !accepting}<span class="block text-sm font-normal text-muted-foreground">
                        {#if progress}{`${player.deckName} · ${progress.totalCards} cards · ${progress.legal ? 'Legal' : 'Needs edits'}`}{:else}No
                          saved deck{/if}
                        {#if !!player.reserved.length}{` · ${player.reserved.length} protected`}{/if}
                      </span>{/if}
                  </span>{/if}
              </span>
              {#if !solo && player.userId === session.hostId}<span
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
                      of a private copy of the main deck. Your original, sideboard and notes stay with
                      you.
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
          {#if host && session.status === 'building' && session.participants.some((p) => p.managed)}<p
              class="py-3 text-sm text-muted-foreground"
            >
              Save a prepared deck, then share the invite code. A friend can request the seat here,
              even at a full table.
            </p>{/if}
        </section>
      {/if}
      <div
        class={[
          'min-w-0 divide-y rounded-2xl border bg-card px-4 [overflow-wrap:anywhere]',
          (session.status === 'drafting' || (accepting && !group)) && 'md:col-span-2',
        ]}
      >
        <p class="py-3 text-sm">
          <strong>Modular sets:</strong>
          {modules.length ? modules.map(setTitle).join(', ') : 'None'}
        </p>
        {#if solo && session.soloTracking === false}
          <div class="flex flex-wrap items-center justify-between gap-x-3 text-sm">
            No collection tracked.
            <a class="mc-action" href={resolve('/collection')}>My collection</a>
          </div>
        {:else}
          <details class="mc-disclosure">
            <summary>
              <span class="min-w-0 flex-1">
                {solo ? 'Collection' : `Shared collection · ${mode.label}`}
                {#if !solo && owner}{` · ${owner.userName || 'Player'}`}{/if}
              </span>
              <ChevronDown aria-hidden="true" class="size-4" />
            </summary>
            <div class="space-y-2 text-sm">
              {#if !solo}
                <p class="text-muted-foreground">
                  {mode.detail} Players without tracking contribute only the Core Set.
                </p>
              {/if}
              <p>{products.length} distinct {products.length === 1 ? 'product' : 'products'}</p>
              <div class="max-h-64 overflow-y-auto">
                <List
                  embedded
                  items={products.map((pack) => ({
                    id: pack.code,
                    label: pack.name,
                    meta: `×${session.productCounts[pack.code]}`,
                  }))}
                  label={solo ? 'Collection products' : 'Shared collection products'}
                />
              </div>
              <a class="mc-action" href={resolve('/collection')}>My collection</a>
            </div>
          </details>
        {/if}
      </div>
    </div>
    {#if !error && recap && (group || !accepting)}
      <p class="text-sm text-muted-foreground [overflow-wrap:anywhere]" role="status">
        Last update: {recap}
      </p>
    {/if}
  {/if}
</div>
