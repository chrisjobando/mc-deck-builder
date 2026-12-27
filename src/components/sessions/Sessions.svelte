<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import {
    Badge,
    Button,
    Dialog,
    Link,
    LinkCard,
    Notice,
    RadioGroup,
    SearchField,
    Select,
    TextField,
  } from '@chrisjobando/obando-ui/svelte';
  import { ChevronDown, ChevronRight, ChevronUp, UsersRound } from '@lucide/svelte';

  import { guardDialog } from '@/components/sessions/dialogGuard';
  import LobbyError from '@/components/sessions/LobbyError.svelte';
  import LobbyForm from '@/components/sessions/LobbyForm.svelte';
  import { joinLobby, seatAction } from '@/components/sessions/requests';
  import { dialogInteractions } from '@/components/ui/dialogInteractions';
  import { ApiError } from '@/lib/clientFetch';
  import { inviteCode, MAX_PLAYERS, STATUS_LABEL } from '@/lib/sessionConstants';

  import type { Snippet } from 'svelte';

  import type { PreparedSeat, saveLobby } from '@/components/sessions/requests';
  import type { GamesHub } from '@/lib/games';

  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';

  type Props = GamesHub & {
    header: Snippet<[openSession: () => void, openJoin: () => void]>;
    onJoin?: typeof joinLobby;
    onSave?: typeof saveLobby;
    userId: string;
  };

  let {
    campaigns: allCampaigns,
    header,
    initialCode,
    newSession,
    onJoin = joinLobby,
    onSave,
    sessions,
    sets,
    userId,
  }: Props = $props();

  let browsing = $state(false);
  let busy = $state(false);
  let launch = $derived(newSession);
  // A direct launch from campaign progress can still target an archived campaign.
  const campaign = $derived(allCampaigns.find((c) => c.id === launch && c.next));
  const campaigns = $derived(allCampaigns.filter((c) => c.next && !c.archived));
  let code = $derived(initialCode?.trim().toUpperCase() ?? '');
  let createdCode = $state('');
  let error = $state<Error | null>(null);
  const id = $props.id();

  async function join(event: SubmitEvent & { currentTarget: EventTarget & HTMLFormElement }) {
    event.preventDefault();
    if (busy) return;
    const normalized = inviteCode(code);
    if (!normalized) {
      error = new Error('Use six characters: 0–9 and A–F.');
      return;
    }
    busy = true;
    error = null;
    const hadPending = !!pending;
    const request = new FormData(event.currentTarget).get('seat');
    try {
      if (typeof request === 'string' && !pending) {
        const chosen = seats.find((s) => s.id === request);
        if (!chosen) throw new Error('Check the invite code and choose a seat again.');
        await seatAction(normalized, { action: 'request', heroId: chosen.heroId, seatId: request });
        seats = seats.map((s) => ({ ...s, pending: s.id === request }));
        busy = false;
        return;
      }
      const joined = await onJoin(normalized);
      if (Array.isArray(joined)) {
        seats = joined;
        if (hadPending && !joined.some((s) => s.pending))
          error = new Error(
            'The host did not approve this request. Choose another seat or contact the host.'
          );
        busy = false;
        return;
      }
      location.assign(`/sessions/${joined}`);
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      busy = false;
      if (!(cause instanceof ApiError && cause.status === 401)) seats = [];
      error = cause;
    }
  }

  const joinDialog = guardDialog(
    () => busy,
    (value) => (joinOpen = value)
  );
  let joinOpen = $derived(initialCode !== null);
  let seats = $state.raw<PreparedSeat[]>([]);
  const pending = $derived(seats.find((s) => s.pending));
  let query = $state('');
  const villains = $derived(new Map(sets.map((s) => [s.setCode, s.setName])));
  const rooms = $derived(
    sessions
      .map((room) => ({ ...room, villain: villainName(room.villainSetCode) }))
      .sort((a, b) => Number(a.status === 'completed') - Number(b.status === 'completed'))
  );
  const search = $derived(query.trim().toLowerCase());
  let setupBusy = $state(false);
  let setupError = $state<Error>();
  const setupDialog = guardDialog(
    () => setupBusy,
    (open) => (launch = open ? '' : null)
  );
  // An unrecognized campaign link must never open a standalone setup.
  const setupOpen = $derived(launch === '' || !!campaign);
  let stage = $state('');
  const stages = [
    { value: '', label: 'All stages' },
    ...Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label })),
  ];

  async function refreshCreatedSession() {
    if (!createdCode || setupBusy) return;
    try {
      // Refresh the room list without reopening an original ?newSession or ?join dialog.
      await goto(resolve('/games'), { refreshAll: true, replace: true });
      createdCode = '';
      setupError = undefined;
    } catch (cause) {
      setupError = new Error('Your session was created, but the list could not refresh.', {
        cause,
      });
    }
  }

  function villainName(code: string | null) {
    return code ? (villains.get(code) ?? code) : 'No villain selected';
  }

  const visibleCampaigns = $derived(browsing ? [] : campaigns);
  const visibleRooms = $derived(
    rooms.filter((room) =>
      browsing
        ? (!stage || room.status === stage) &&
          `${room.name} ${room.inviteCode} ${room.villain}`.toLowerCase().includes(search)
        : room.status !== 'completed'
    )
  );
</script>

{@render header(
  () => setupDialog.setOpen(true),
  () => joinDialog.setOpen(true)
)}
<Dialog
  bind:open={() => setupOpen, setupDialog.setOpen}
  oncancel={setupDialog.oncancel}
  onclose={refreshCreatedSession}
  title="Session setup"
>
  {#if setupOpen}
    <LobbyForm
      bind:busy={setupBusy}
      bind:createdCode
      {campaign}
      {campaigns}
      {onSave}
      {sets}
      {userId}
    />
  {/if}
</Dialog>
{#if setupError && createdCode && !setupOpen}
  <Notice kind="error">
    {setupError.message}
    <Link href={resolve('/sessions/[code]', { code: createdCode })}>
      Continue in session {createdCode}
    </Link>
  </Notice>
{/if}
{#if launch && !campaign}
  <Notice kind="error">
    This campaign is complete or unavailable.
    <Link href={resolve('/games?campaigns')}>View campaigns</Link>
  </Notice>
{/if}

<Dialog
  bind:open={() => joinOpen, joinDialog.setOpen}
  oncancel={joinDialog.oncancel}
  title="Join with code"
>
  <form class="min-w-0 space-y-3" onsubmit={join} {@attach dialogInteractions}>
    <div class="flex flex-wrap items-end gap-2">
      <div class="min-w-0 flex-1 basis-36">
        <TextField
          autocapitalize="characters"
          autocomplete="off"
          class="font-mono uppercase tracking-widest"
          disabled={busy}
          enterkeyhint="go"
          label="Invite code"
          maxlength={6}
          name="code"
          oninput={() => {
            seats = [];
            error = null;
          }}
          required
          spellcheck={false}
          bind:value={code}
        />
      </div>
      {#if !seats.length || pending}
        <Button {busy} disabled={!code.trim()} type="submit">
          {busy ? 'Checking…' : pending ? 'Check approval' : 'Join'}
        </Button>
      {/if}
    </div>
    {#if pending}
      <Notice>
        Waiting for the host to approve {pending.name} · {pending.hero}. Check approval to enter.
      </Notice>
    {:else if seats.length}
      <RadioGroup
        aria-describedby="{id}-seat-hint"
        disabled={busy}
        label="Request a prepared seat"
        name="seat"
        options={seats.map((seat) => ({ label: `${seat.name} · ${seat.hero}`, value: seat.id }))}
        required
      />
      <p class="text-sm text-muted-foreground" id="{id}-seat-hint">
        After host approval, you control a private copy of the main deck.
      </p>
      <Button {busy} type="submit">
        {busy ? 'Requesting…' : 'Request seat'}
      </Button>
    {/if}
    <p class="text-sm text-muted-foreground">
      Enter the host’s six-character code. Players can see your display name, avatar and shared
      products.
    </p>
    {#if error}<LobbyError {error} />{/if}
  </form>
</Dialog>

<section class="space-y-3">
  <div class="flex flex-wrap items-center justify-between gap-x-4">
    <h2 class="text-xl font-semibold">{browsing ? 'My sessions' : 'Continue playing'}</h2>
    <div class="flex flex-wrap items-center gap-x-4">
      {#if visibleRooms.length + visibleCampaigns.length > 4}
        <a class="mc-action" href="#history">Jump to history</a>
      {/if}
      {#if sessions.length}
        <button
          aria-controls="{id}-games"
          aria-expanded={browsing}
          class="mc-action"
          onclick={() => (browsing = !browsing)}
          type="button"
        >
          {#if browsing}
            Back to active <ChevronUp aria-hidden="true" class="size-4" />
          {:else}
            My sessions <ChevronDown aria-hidden="true" class="size-4" />
          {/if}
        </button>
      {/if}
      <a class="mc-action" href={resolve('/games?campaigns')}>
        All campaigns <ChevronRight aria-hidden="true" class="size-4" />
      </a>
    </div>
  </div>
  <div class="space-y-3" id="{id}-games">
    {#if browsing}
      <div class="grid gap-2 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <SearchField
          id="{id}-search"
          label="Search sessions"
          placeholder="Name, code or villain"
          bind:value={query}
        />
        <Select
          {@attach selectionMotion}
          label="Session stage"
          options={stages}
          bind:value={stage}
        />
      </div>
      <div class="flex min-h-11 flex-wrap items-center justify-between gap-x-3 text-sm">
        <span class="text-muted-foreground tabular-nums" role="status">
          {visibleRooms.length} of {sessions.length}
          {sessions.length === 1 ? 'session' : 'sessions'}
        </span>
        {#if query || stage}
          <button
            class="mc-action"
            onclick={() => {
              query = '';
              stage = '';
              document.getElementById(`${id}-search`)?.focus();
            }}
            type="button"
          >
            Reset filters
          </button>
        {/if}
      </div>
    {/if}
    {#if visibleRooms.length || visibleCampaigns.length}
      <ul class="space-y-3">
        {#each visibleRooms as room (room.inviteCode)}
          {const solo = $derived(
            room._count.participants === 1 &&
              (room.status === 'building' || room.status === 'completed')
          )}
          <li>
            <LinkCard href={resolve('/sessions/[code]', { code: room.inviteCode })}>
              <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
                <strong>{room.name}</strong>
                {#if !solo && room.hostId === userId}<Badge label="Host" />{/if}
              </span>
              <span class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span>{STATUS_LABEL[room.status]} · {room.villain}</span>
                <span class="flex items-center gap-1 tabular-nums">
                  {#if solo}
                    Solo
                  {:else}
                    <UsersRound aria-hidden="true" class="size-4" />
                    <span class="sr-only">Players:</span>
                    {room._count.participants}/{MAX_PLAYERS}
                  {/if}
                </span>
              </span>
            </LinkCard>
          </li>
        {/each}
        {#each visibleCampaigns as run (run.id)}
          <li>
            <LinkCard href={resolve(`/games?campaign=${encodeURIComponent(run.id)}`)}>
              <strong>{run.name}</strong>
              <span class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span>Campaign · Next: {villainName(run.next)}</span>
                <span class="tabular-nums">{run.wins}/{run.scenarios.length} won</span>
              </span>
            </LinkCard>
          </li>
        {/each}
      </ul>
    {:else if browsing}
      <p class="text-sm text-muted-foreground">No matching sessions. Try another name or stage.</p>
    {:else}
      <p class="text-sm text-muted-foreground">No sessions or campaigns in progress.</p>
    {/if}
  </div>
</section>
