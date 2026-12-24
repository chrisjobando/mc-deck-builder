<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Button, Dialog, RadioGroup } from '@chrisjobando/obando-ui/svelte';
  import { ChevronRight, Plus, UsersRound } from '@lucide/svelte';
  import { untrack } from 'svelte';

  import EmptyState from '@/components/app/EmptyState.svelte';
  import { guardDialog } from '@/components/sessions/dialogGuard';
  import LobbyError from '@/components/sessions/LobbyError.svelte';
  import LobbyForm from '@/components/sessions/LobbyForm.svelte';
  import { joinLobby, seatAction } from '@/components/sessions/requests';
  import { ApiError } from '@/lib/clientFetch';
  import { inviteCode, MAX_PLAYERS, STATUS_LABEL } from '@/lib/sessionConstants';

  import type { PreparedSeat, saveLobby } from '@/components/sessions/requests';
  import type { Campaign } from '@/lib/campaigns';
  import type { EncounterSet, SessionSummary } from '@/lib/lobby';

  import { resolve } from '$app/paths';

  let {
    campaignId,
    campaigns,
    initialCode,
    onJoin = joinLobby,
    onSave,
    sessions,
    sets,
    userId,
  }: Props = $props();
  type Props = {
    campaignId?: string | null;
    campaigns: Campaign[];
    initialCode: string;
    onJoin?: typeof joinLobby;
    onSave?: typeof saveLobby;
    sessions: SessionSummary[];
    sets: EncounterSet[];
    userId: string;
  };
  let campaign = $derived(campaigns.find((c) => c.id === campaignId));
  const startSetup = untrack(() => !!campaign);
  const { oncancel, setOpen } = guardDialog(
    () => setupBusy,
    (value) => (setupOpen = value)
  );
  let setupBusy = $state(false);
  let setupMounted = $state(startSetup);
  let setupOpen = $state(startSetup);
  let code = $state(untrack(() => initialCode));
  const seatHintId = $props.id();
  let seats: PreparedSeat[] = $state([]);
  let pending = $derived(seats.find((s) => s.pending));
  let busy = $state(false);
  let error: Error | null = $state(null);
  let query = $state('');
  let searchField = $state<{ current: HTMLInputElement | null }>({ current: null });
  let stage = $state('');
  let rooms = $derived.by(() => {
    const villains = new Map(sets.map((s) => [s.setCode, s.setName]));
    return sessions
      .map((room) => ({
        ...room,
        villain: room.villainSetCode
          ? (villains.get(room.villainSetCode) ?? room.villainSetCode)
          : 'No villain selected',
      }))
      .sort((a, b) => Number(a.status === 'completed') - Number(b.status === 'completed'));
  });
  let search = $derived(query.trim().toLowerCase());
  let matches = $derived(
    rooms.filter(
      (room) =>
        (!stage || room.status === stage) &&
        `${room.name} ${room.inviteCode} ${room.villain}`.toLowerCase().includes(search)
    )
  );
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
</script>

<div class="mx-auto max-w-3xl space-y-6">
  <header class="flex flex-wrap items-center justify-between gap-3">
    <h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Multiplayer</h1>
    <Button
      onclick={() => {
        setupMounted = true;
        setupOpen = true;
      }}
    >
      <Plus aria-hidden="true" class="size-4" /> New session
    </Button>
    <Dialog bind:open={() => setupOpen, setOpen} {oncancel} title="Session setup">
      {#if setupMounted}
        <LobbyForm bind:busy={setupBusy} {campaign} {campaigns} {onSave} {sets} {userId} />
      {/if}
    </Dialog>
  </header>
  {#if campaignId && !campaign}<p class="ob-notice" role="alert">
      This campaign is complete or unavailable.
    </p>{/if}
  <form class="ob-surface space-y-3 p-4 sm:p-5" onsubmit={join}>
    <h2 class="text-xl font-semibold">Join a session</h2>
    <div class="flex flex-wrap gap-3">
      <input
        aria-label="Invite code"
        autocapitalize="characters"
        autocomplete="off"
        class="ob-control min-w-0 flex-1 basis-36 font-mono uppercase tracking-widest placeholder:font-sans placeholder:normal-case placeholder:tracking-normal"
        disabled={busy}
        name="code"
        oninput={(e) => {
          code = e.currentTarget.value;
          seats = [];
          error = null;
        }}
        placeholder="Invite code"
        required
        spellcheck={false}
        value={code}
      />
      {#if !seats.length || pending}<Button
          disabled={busy || !code.trim()}
          type="submit"
          variant="secondary"
        >
          {#if busy}Checking…{:else}{#if pending}Check approval{:else}Join{/if}{/if}
        </Button>{/if}
    </div>
    {#if pending}
      <p class="ob-notice" role="status">
        Waiting for the host to approve {pending.name} · {pending.hero}. Check approval to enter.
      </p>
    {:else if seats.length}
      <RadioGroup
        aria-describedby={seatHintId}
        disabled={busy}
        label="Request a prepared seat"
        name="seat"
        options={seats.map((seat) => ({ label: `${seat.name} · ${seat.hero}`, value: seat.id }))}
        required
      />
      <p class="text-sm text-muted-foreground" id={seatHintId}>
        After host approval, you control a private copy of the main deck.
      </p>
      <Button disabled={busy} type="submit">
        {#if busy}Requesting…{:else}Request seat{/if}
      </Button>
    {/if}
    <p class="text-sm text-muted-foreground">
      Enter the host’s six-character code. Players can see your display name, avatar and shared
      products.
    </p>
    {#if error}<LobbyError {error} />{/if}
  </form>
  <section class="space-y-3">
    <div class="flex flex-wrap items-center gap-x-3">
      <h2 class="text-xl font-semibold">My sessions</h2>
      {#if !!sessions.length}<span class="text-sm text-muted-foreground tabular-nums" role="status">
          {matches.length} of {sessions.length}
        </span>{/if}
      {#if query || stage}<button
          class="mc-action ml-auto"
          onclick={() => {
            query = '';
            stage = '';
            searchField.current?.focus();
          }}
          type="button"
        >
          Reset filters
        </button>{/if}
    </div>
    {#if !!sessions.length}<div class="flex flex-wrap gap-2">
        <input
          aria-label="Search sessions by name, code or villain"
          class="ob-control min-w-0 flex-1 basis-52"
          oninput={(event) => (query = event.currentTarget.value)}
          placeholder="Name, code or villain"
          bind:this={searchField.current}
          type="search"
          value={query}
        />
        <select
          {@attach selectionMotion}
          aria-label="Session stage"
          class="ob-control w-auto grow sm:grow-0"
          bind:value={stage}
        >
          <option value="">All stages</option>
          {#each Object.entries(STATUS_LABEL) as [value, label] (value)}<option {value}>
              {label}
            </option>{/each}
        </select>
      </div>{/if}
    {#if !sessions.length}<EmptyState
        body="Start a game night or join one with an invite code. Your sessions will appear here."
        icon={UsersRound}
        title="No sessions yet"
      />{:else}{#if !matches.length}<p class="text-sm text-muted-foreground">
          No matching sessions. Try another name or stage.
        </p>{:else}<ul class="divide-y rounded-2xl border bg-card">
          {#each matches as room (room.inviteCode)}<li>
              <a
                class="group flex items-center gap-3 rounded-lg p-4 hover:bg-muted sm:p-5"
                href={resolve('/sessions/[code]', { code: room.inviteCode })}
              >
                <div class="min-w-0 flex-1 space-y-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <strong class="text-lg group-hover:text-ring [overflow-wrap:anywhere]">
                      {room.name}
                    </strong>
                    {#if room.hostId === userId}<span class="mc-badge">Host</span>{/if}
                  </div>
                  <p class="text-sm text-muted-foreground">
                    {STATUS_LABEL[room.status]} · {room.villain}
                  </p>
                </div>
                <span class="flex items-center gap-1 text-sm font-semibold tabular-nums">
                  <UsersRound aria-hidden="true" class="size-4" />
                  {room._count.participants}/{MAX_PLAYERS}
                </span>
                <ChevronRight aria-hidden="true" class="size-5 text-ring" />
              </a>
            </li>{/each}
        </ul>{/if}{/if}
  </section>
</div>
