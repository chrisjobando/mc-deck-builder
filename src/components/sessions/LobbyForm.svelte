<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Button, Checkbox, RadioGroup, Select, TextField } from '@chrisjobando/obando-ui/svelte';
  import { ArrowLeft, ArrowRight, Plus, UserRoundPlus, X } from '@lucide/svelte';
  import { onMount, tick, untrack } from 'svelte';
  import { SvelteMap } from 'svelte/reactivity';

  import { EMPTY_CAMPAIGN } from '@/components/games/campaignDefaults';
  import CampaignFields from '@/components/games/CampaignFields.svelte';
  import CampaignSelect from '@/components/games/CampaignSelect.svelte';
  import { createScenario } from '@/components/sessions/createScenario.svelte.ts';
  import HostPick from '@/components/sessions/HostPick.svelte';
  import LobbyError from '@/components/sessions/LobbyError.svelte';
  import { loadSessionOptions, prepareSession, saveLobby } from '@/components/sessions/requests';
  import ScenarioFields from '@/components/sessions/ScenarioFields.svelte';
  import { dialogInteractions, focusStep } from '@/components/ui/dialogInteractions';
  import { campaignPlan, campaignSessionName } from '@/lib/campaigns';
  import { pickError } from '@/lib/heroDraft';
  import { isMode } from '@/lib/lobby';
  import { recommendedModules } from '@/lib/scenario';
  import { sameAspects } from '@/lib/sessionBuild';
  import { COLLECTION_MODES, MAX_PLAYERS } from '@/lib/sessionConstants';

  import type { Campaign } from '@/lib/campaigns';
  import type { CollectionMode } from '@/lib/db';
  import type { GamePick } from '@/lib/games';
  import type { EncounterSet, SessionOptions } from '@/lib/lobby';
  import type { LobbySnapshot } from '@/lib/sessions';

  import { resolve } from '$app/paths';

  type Attempt = {
    chooseInLobby?: boolean;
    pick?: GamePick & { deckId?: string };
  };

  let {
    busy = $bindable(false),
    campaign,
    campaigns = [],
    createdCode = $bindable(''),
    initial,
    onSave = saveLobby,
    sets,
    userId,
  }: {
    busy?: boolean;
    campaign?: Campaign;
    campaigns?: Campaign[];
    createdCode?: string;
    initial?: LobbySnapshot;
    onSave?: typeof saveLobby;
    sets: EncounterSet[];
    userId: string;
  } = $props();
  const id = $props.id();
  const collectionLabels = { combined, duplicates, single };
  const collectionOptions = Object.keys(COLLECTION_MODES)
    .filter(isMode)
    .map((value) => {
      const { detail, label } = COLLECTION_MODES[value];
      return { content: collectionLabels[value], label: `${label} ${detail}`, value };
    });
  const attempts = new SvelteMap<string, Attempt>();
  let campaignId = $state(untrack(() => campaign?.id ?? ''));
  let controller: AbortController | undefined;
  let draft = $state(EMPTY_CAMPAIGN);
  let error = $state<Error | null>(null);
  let invite = $state(false);
  let mode: CollectionMode = $state(untrack(() => initial?.collectionMode ?? 'combined'));
  let name = $state(untrack(() => initial?.name ?? ''));
  let nextSeatId = 0;
  let options = $state.raw<SessionOptions>();
  let optionsError = $state<Error>();
  let owner = $state(untrack(() => initial?.collectionOwnerId ?? userId));
  let playersOpen = $state(false);
  let scenario = $state(false);
  const seats = $state<{ id: number; name: string }[]>([]);

  const availableCampaigns = $derived(
    campaign && !campaigns.some((item) => item.id === campaign.id)
      ? [campaign, ...campaigns]
      : campaigns
  );
  const creating = $derived(campaignId === 'new');
  const existingId = $derived(!creating && campaignId ? campaignId : undefined);
  const current = $derived(availableCampaigns.find((item) => item.id === existingId));
  const plan = $derived.by(() => {
    if (!creating) return;
    const result = campaignPlan(draft, sets);
    if (typeof result !== 'string') return result;
  });
  const nextVillain = $derived(creating ? plan?.scenarios[0] : current?.next);
  const setup = untrack(() =>
    createScenario(
      sets,
      initial ??
        (campaign?.next
          ? {
              villainSetCode: campaign.next,
              modularSetCodes: recommendedModules(sets, campaign.next),
            }
          : undefined),
      () => !!campaignId || initial?.scenarioLocked
    )
  );
  const group = $derived(invite || seats.length > 0);
  const spaces = $derived(MAX_PLAYERS - 1 - seats.length);
  const canAddSeat = $derived(spaces > (invite ? 1 : 0));
  const seatNames = $derived(seats.map((seat) => seat.name.trim()));
  const validSeats = $derived(seatNames.every((value, i) => value && !seatError(i)));

  // A campaign's last game is a suggestion, never a write over the host's staged pick.
  const attemptKey = $derived(existingId ?? '');
  const attempt = $derived(attempts.get(attemptKey));
  const choice = $derived(attempt?.pick ?? options?.previous);
  const chooseInLobby = $derived(group && (attempt?.chooseInLobby ?? !choice));
  const hero = $derived(options?.heroes.find((item) => item.id === choice?.heroCardId));
  const products = $derived(new Set(options?.ownedPacks));
  const issue = $derived(pickError(hero ?? null, choice?.aspects ?? [], true, products));
  const deck = $derived(
    choice?.deckId && !issue
      ? options?.decks.find(
          (item) =>
            item.id === choice.deckId &&
            item.version &&
            item.heroCardId === choice.heroCardId &&
            sameAspects(choice.aspects, item.aspects)
        )
      : undefined
  );
  const pick = $derived(
    choice && !chooseInLobby && !issue
      ? {
          heroCardId: choice.heroCardId,
          aspects: choice.aspects,
          ...(deck ? { deckId: deck.id, deckVersion: deck.version } : {}),
        }
      : undefined
  );
  const suggestion = $derived(
    nextVillain
      ? campaignSessionName(nextVillain, sets)
      : !chooseInLobby && hero
        ? `${hero.name} session`.slice(0, 80)
        : 'Game night'
  );
  const sessionName = $derived(name.trim() || (initial ? '' : suggestion));
  const ready = $derived(
    initial
      ? !!sessionName
      : !!options &&
          (chooseInLobby || !!pick) &&
          validSeats &&
          (!campaignId || (!!nextVillain && setup.villain === nextVillain))
  );

  onMount(() => {
    void focusStep(`${id}-title`);
    if (initial) return;
    void loadOptions();
    return () => controller?.abort();
  });

  function addSeat() {
    if (!canAddSeat) return;
    const seat = { id: ++nextSeatId, name: '' };
    seats.push(seat);
    void focusSeat(seat.id);
  }

  function changeCampaign(value: string) {
    const previousId = existingId;
    campaignId = value;
    setup.choose(nextVillain ?? '');
    if (previousId !== existingId) void loadOptions();
  }

  function focusPick() {
    requestAnimationFrame(() => {
      const title = document.getElementById(`${id}-you`);
      title?.focus({ preventScroll: true });
      title?.scrollIntoView({ block: 'nearest' });
    });
  }

  async function focusSeat(seatId?: number) {
    await tick();
    document.getElementById(`${id}-seat-${seatId ?? 'add'}`)?.focus();
  }

  async function loadOptions() {
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    options = undefined;
    optionsError = undefined;
    try {
      const result = await loadSessionOptions(existingId, signal);
      if (signal.aborted) return;
      if (!result.heroes.length) throw new Error('No heroes are available. Try again.');
      options = result;
    } catch (cause) {
      if (signal.aborted) return;
      optionsError = requestError(cause, 'Could not load your heroes and decks.');
    } finally {
      if (!signal.aborted) controller = undefined;
    }
  }

  function removeSeat(index: number) {
    seats.splice(index, 1);
    void focusSeat((seats[index] ?? seats.at(-1))?.id);
  }

  function requestError(cause: unknown, fallback: string) {
    if (cause instanceof Error) return cause;
    return new Error(typeof cause === 'string' && cause ? cause : fallback);
  }

  function seatError(index: number) {
    const value = seatNames[index].toLowerCase();
    if (!value && seats[index].name) return 'Enter a seat name.';
    if (value && seatNames.slice(0, index).some((other) => other.toLowerCase() === value))
      return 'Use a different name for each seat.';
  }

  function showScenario(next: boolean) {
    error = null;
    scenario = next;
    void focusStep(`${id}-title`, true);
  }

  async function submit(event: SubmitEvent & { currentTarget: EventTarget & HTMLFormElement }) {
    event.preventDefault();
    if (busy || createdCode || !ready) return;
    if (!scenario) {
      showScenario(true);
      return;
    }
    error = null;
    busy = true;
    const collectionMode = initial || group ? mode : 'single';
    const start = { invite, pick, seats: seatNames };
    try {
      const code = await onSave(
        {
          name: sessionName,
          collectionMode,
          collectionOwnerId: collectionMode === 'single' ? owner : null,
          ...setup.value,
          campaignId: existingId,
          newCampaign: creating ? draft : undefined,
        },
        initial?.inviteCode
      );
      if (initial) {
        location.assign(`/sessions/${code}`);
        return;
      }
      createdCode = code;
      location.assign(await prepareSession(code, start));
    } catch (cause) {
      error = requestError(
        cause,
        createdCode ? 'Could not finish session setup.' : 'Save not confirmed. Check My sessions.'
      );
      busy = false;
      if (createdCode) void focusStep(`${id}-title`);
    }
  }

  async function togglePlayers() {
    playersOpen = !playersOpen;
    if (!playersOpen) return;
    await tick();
    document.getElementById(`${id}-players`)?.scrollIntoView({ block: 'nearest' });
  }
</script>

{#snippet collectionChoice(key: CollectionMode)}
  <strong class="block">{COLLECTION_MODES[key].label}</strong>
  <span class="block text-sm font-normal text-muted-foreground">
    {COLLECTION_MODES[key].detail}
  </span>
{/snippet}

{#snippet combined()}{@render collectionChoice('combined')}{/snippet}
{#snippet duplicates()}{@render collectionChoice('duplicates')}{/snippet}
{#snippet single()}{@render collectionChoice('single')}{/snippet}

{#snippet players()}
  <div class="space-y-2" id={`${id}-players`}>
    <div class="flex flex-wrap items-center justify-between gap-x-3">
      {#if playersOpen}<h3 class="text-lg font-semibold">Other players</h3>{/if}
      {#if !group}
        <button aria-expanded={playersOpen} class="mc-action" onclick={togglePlayers} type="button">
          {#if playersOpen}
            Cancel
          {:else}
            <UserRoundPlus aria-hidden="true" class="size-4" /> Add player
          {/if}
        </button>
      {:else if spaces}
        <span class="text-sm text-muted-foreground" role="status">
          {spaces}
          {spaces === 1 ? 'seat' : 'seats'} open
        </span>
      {:else}
        <span class="text-sm text-muted-foreground" role="status">All seats taken</span>
      {/if}
    </div>
    {#if playersOpen}
      {#if spaces}
        <Checkbox label="Invite by code or link" bind:checked={invite}>
          {#snippet content()}
            Invite by code or link
            <span class="block font-normal text-muted-foreground">
              Share it after you create the session.
            </span>
          {/snippet}
        </Checkbox>
      {/if}
      {#each seats as seat, i (seat.id)}
        <div class="flex items-start gap-2">
          <div class="min-w-0 flex-1">
            <TextField
              error={seatError(i)}
              id={`${id}-seat-${seat.id}`}
              label={`Seat ${i + 2} name`}
              maxlength={40}
              placeholder="e.g. Sam"
              required
              bind:value={seat.name}
            />
          </div>
          <Button
            aria-label={`Remove seat ${i + 2}`}
            class="mc-icon mt-7"
            onclick={() => removeSeat(i)}
            variant="secondary"
          >
            <X aria-hidden="true" class="size-4" />
          </Button>
        </div>
      {/each}
      {#if canAddSeat}
        <div>
          <button class="mc-action" id={`${id}-seat-add`} onclick={addSeat} type="button">
            <Plus aria-hidden="true" class="size-4" /> Add a managed seat
          </button>
          <p class="text-sm text-muted-foreground">
            You choose the hero and build the deck for each seat. This works for two-handed solo,
            too.
          </p>
        </div>
      {:else if invite}
        <p class="text-sm text-muted-foreground">
          Turn off invites to manage the last seat yourself.
        </p>
      {/if}
    {/if}
  </div>
{/snippet}

{#snippet newSession()}
  <CampaignSelect
    allowNew
    campaigns={availableCampaigns}
    onChange={changeCampaign}
    {sets}
    value={campaignId}
  />
  {#if creating}
    <CampaignFields
      {draft}
      onChange={(value) => {
        draft = value;
        setup.choose(nextVillain ?? '');
      }}
      {sets}
    />
  {/if}
  <fieldset class="min-w-0 space-y-3">
    <legend class="mb-2 text-lg font-semibold" id={`${id}-you`} tabindex="-1">You</legend>
    {#if optionsError}
      <LobbyError error={optionsError} />
      <Button
        onclick={() => {
          focusPick();
          void loadOptions();
        }}
        variant="secondary"
      >
        Try again
      </Button>
    {:else if options}
      {#if group}
        <Checkbox
          label="Choose my hero in the lobby"
          bind:checked={
            () => chooseInLobby,
            (later: boolean) => attempts.set(attemptKey, { ...attempt, chooseInLobby: later })
          }
        />
      {/if}
      {#if !chooseInLobby}
        <HostPick
          {deck}
          {issue}
          onChange={(pick) => attempts.set(attemptKey, { pick })}
          {options}
          value={choice}
        />
      {/if}
    {:else}
      <p class="text-sm text-muted-foreground" role="status">Loading your heroes and decks…</p>
    {/if}
  </fieldset>
  {@render players()}
  <TextField
    label="Session name (optional)"
    maxlength={80}
    name="name"
    placeholder={suggestion}
    bind:value={name}
  />
{/snippet}

<form
  class="mc-step-dialog min-w-0 [overflow-wrap:anywhere]"
  onsubmit={submit}
  {@attach dialogInteractions}
>
  <div class="space-y-1">
    <h2
      class={['outline-none', !initial && 'text-2xl font-semibold']}
      id={`${id}-title`}
      tabindex="-1"
    >
      {createdCode
        ? 'Session created'
        : scenario
          ? 'Scenario'
          : initial
            ? 'Edit setup'
            : 'New session'}
    </h2>
    {#if !createdCode}
      <p>
        {#if scenario}
          {#if campaignId || initial?.scenarioLocked}
            Step 2 of 2 · Confirm the campaign setup.
          {:else if initial}
            Step 2 of 2 · Choose a villain now or decide in the lobby.
          {:else}
            Step 2 of 2 · Choose a villain now or when you log the game.
          {/if}
        {:else if initial}
          Step 1 of 2 · Changes apply to everyone in the lobby.
        {:else}
          Step 1 of 2 · Start solo or add players.
        {/if}
      </p>
    {/if}
  </div>
  {#if createdCode}
    {#if !busy}
      {#if error}<LobbyError {error} />{/if}
      <p>Finish setup in your existing session.</p>
      <a class="ob-button" href={resolve('/sessions/[code]', { code: createdCode })}>
        Continue in session {createdCode}
      </a>
    {:else}
      <p role="status">{group ? 'Preparing the lobby…' : 'Opening the deck editor…'}</p>
    {/if}
  {:else}
    <div class="mc-step-body">
      <fieldset
        class="min-w-0 space-y-4"
        disabled={scenario || busy}
        hidden={scenario}
        inert={scenario}
      >
        <legend class="sr-only">Session settings</legend>
        {#if initial}
          <TextField
            label="Session name"
            maxlength={80}
            name="name"
            placeholder="Friday game night"
            required
            bind:value={name}
          />
        {:else}
          {@render newSession()}
        {/if}
        {#if initial || group}
          <RadioGroup
            class="space-y-1 [&_label]:min-h-12 [&_label]:w-full [&_label]:gap-3"
            label="Shared collection"
            name="collectionMode"
            options={collectionOptions}
            bind:value={mode}
          />
          {#if mode === 'single'}
            {#if initial}
              <Select
                {@attach selectionMotion}
                label="Collection owner"
                options={initial.participants
                  .filter((p) => !p.managed)
                  .map((p) => ({
                    label: `${p.userName || 'Player'}${p.userId === userId ? ' (you)' : ''}`,
                    value: p.userId,
                  }))}
                bind:value={owner}
              />
            {:else}
              <p class="text-sm text-muted-foreground">Everyone starts with your collection.</p>
            {/if}
          {/if}
        {/if}
      </fieldset>
      <fieldset
        class="min-w-0 space-y-4"
        disabled={!scenario || busy}
        hidden={!scenario}
        inert={!scenario}
      >
        <legend class="sr-only">Scenario settings</legend>
        <ScenarioFields {setup} />
        {#if !initial}
          <div class="space-y-1 text-sm">
            <strong>{sessionName}</strong>
            <p>
              {#if pick}
                {hero?.name} · {pick.aspects.join(' / ')} · {deck?.name ?? 'New deck'}
              {:else}
                Choose your hero in the lobby.
              {/if}
            </p>
            {#if seatNames.length}<p>You manage: {seatNames.join(', ')}</p>{/if}
            <p class="text-muted-foreground">
              {#if group}
                {#if pick}Your hero is reserved when the lobby opens.{/if}
                {#if invite}Share the invite code or link in the lobby.{/if}
              {:else}
                Opens the deck editor.
              {/if}
              {#if pick && deck}Changes autosave to your saved deck.{/if}
            </p>
          </div>
        {/if}
      </fieldset>
    </div>
    {#if error}<LobbyError {error} />{/if}
    <div class="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t pt-4">
      {#if scenario}
        <Button
          class="mr-auto"
          disabled={busy}
          onclick={() => showScenario(false)}
          variant="secondary"
        >
          <ArrowLeft aria-hidden="true" class="size-4" /> Back
        </Button>
      {/if}
      <Button {busy} disabled={!ready} type="submit">
        {#if !scenario}
          Next: Scenario <ArrowRight aria-hidden="true" class="size-4" />
        {:else}
          {busy ? 'Saving…' : initial ? 'Save settings' : group ? 'Create session' : 'Start solo'}
        {/if}
      </Button>
    </div>
  {/if}
</form>
