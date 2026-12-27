<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Accordion, Button, Dialog, Select } from '@chrisjobando/obando-ui/svelte';
  import { Check, ChevronRight, ShieldAlert } from '@lucide/svelte';
  import { onDestroy, tick } from 'svelte';

  import AspectChip from '@/components/cards/AspectChip.svelte';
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

  import { beforeNavigate, goto } from '$app/navigation';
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
  const group = $derived(session.participants.length > 1);
  const hasPicks = $derived(session.participants.some((p) => p.heroCardId));
  let host = $derived(session.hostId === userId);
  let mounted = true;
  let navigation = 0;
  let openingBuilder = $state(false);
  const pickId = $props.id();
  let selected = $derived(userId);
  let seats = $derived(
    session.participants.filter((p) => p.userId === userId || (host && p.managed))
  );
  let playerId = $derived(
    session.status === 'drafting' && seats.some((p) => p.userId === selected) ? selected : userId
  );
  let player = $derived(seats.find((p) => p.userId === playerId));
  let hero = $derived(heroes.find((item) => item.id === player?.heroCardId));
  const heroName = $derived(draftHeroName(heroes, player?.heroCardId ?? null) ?? player?.heroName);
  let products = $derived(new Set(Object.keys(session.productCounts)));
  let aspects = $derived(player?.aspects ?? []);
  let limit = $derived(getMaxAspects(hero ?? null));
  let available = $derived(getAvailableAspects(products));
  let invalidAspect = $derived(aspects.some((aspect) => !available.includes(aspect)));
  let claimed = $derived(hero && claimedBy(session.participants, playerId, hero.id));
  let outside = $derived(hero && !(hero.packCode && products.has(hero.packCode)));
  const canReserve = $derived(!!hero && !claimed && !pickError(hero, aspects, true, products));

  beforeNavigate(() => {
    navigation++;
  });
  onDestroy(() => {
    mounted = false;
  });

  async function change(action: Parameters<typeof draftAction>[1]) {
    if (busy) return;
    const { id, inviteCode } = session;
    const visit = navigation;
    const startSolo =
      'status' in action &&
      action.status === 'building' &&
      session.status === 'drafting' &&
      host &&
      session.participants.length === 1;
    busy = true;
    error = null;
    openingBuilder = startSolo;
    try {
      const destination = await onAction(
        inviteCode,
        action,
        player?.managed && !('status' in action) ? player.id : undefined
      );
      // A realtime status change alone must never send someone into the editor.
      if (
        startSolo &&
        destination === sessionBuildUrl(inviteCode) &&
        mounted &&
        navigation === visit &&
        session.id === id &&
        session.inviteCode === inviteCode &&
        host &&
        session.participants.length === 1 &&
        ['drafting', 'building'].includes(session.status)
      ) {
        await goto(destination);
      }
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      error = cause;
    } finally {
      if (mounted && session.id === id) await refresh();
      openingBuilder = false;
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

{#snippet pickSummary()}
  <div class="flex flex-wrap items-center gap-3">
    {#if hero?.imageUrl}
      <img
        alt=""
        class="h-16 w-12 shrink-0 rounded-md object-cover"
        onerror={(e) => {
          (e.currentTarget as HTMLImageElement).hidden = true;
        }}
        src={hero.imageUrl}
      />
    {/if}
    <div class="min-w-0 flex-1 basis-36 space-y-1 [overflow-wrap:anywhere]">
      <h2 class="text-xl font-semibold" id={pickId} tabindex="-1">
        {heroName ?? (player?.managed ? `Pick for ${player.userName}` : 'Your pick')}
      </h2>
      {#if player?.isLocked || session.status === 'draft'}
        <div class="flex flex-wrap items-center gap-2">
          {#each aspects as aspect (aspect)}
            <AspectChip {aspect} />
          {/each}
          {#if player?.isLocked}
            <span
              class="inline-flex items-center gap-1 text-sm font-semibold text-(--ob-success)"
              role="status"
            >
              <Check aria-hidden="true" class="size-4" /> Ready
            </span>
          {:else}
            <span class="text-sm text-muted-foreground">Tentative</span>
          {/if}
        </div>
      {:else if hero?.packName}
        <p class="text-sm text-muted-foreground">{hero.packName}</p>
      {/if}
      {#if outside && !claimed}
        <p class="flex items-center gap-1 text-sm font-medium">
          <ShieldAlert aria-hidden="true" class="size-4 shrink-0" />
          <span>
            Outside the shared collection. {#if !player?.isLocked}You can still pick this hero.{/if}
          </span>
        </p>
      {/if}
    </div>
    {#if session.status === 'drafting' && player && !player.isLocked}
      {#key playerId}
        <HeroPicker
          disabled={busy}
          {heroes}
          onPick={(id) => void change({ heroCardId: id, aspects: [] })}
          {playerId}
          {session}
        />
      {/key}
    {/if}
  </div>
{/snippet}

{#if openingBuilder && session.status === 'building'}
  <p role="status">Opening deck builder…</p>
{:else if session.status === 'building' || session.status === 'completed'}
  {const complete = $derived(session.status === 'completed')}
  {const solo = $derived(session.participants.length === 1)}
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
        {#if complete}Session complete{:else if solo}{legal
            ? 'Your deck is ready'
            : 'Finish your deck'}{:else}{`${legal} of ${session.participants.length} decks legal`}{/if}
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
        </p>{/if}{:else if solo}
      <p class="text-sm text-muted-foreground">
        {legal
          ? 'Complete the session to log your game.'
          : 'Save a legal deck to complete the session.'}
      </p>
    {:else}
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
    {#if !complete && !!session.conflicts.length}
      {const label = $derived(`Shared card warnings (${session.conflicts.length})`)}
      {#snippet summary()}
        <ShieldAlert aria-hidden="true" class="size-4 shrink-0" />
        {label}
      {/snippet}
      {#snippet warnings()}
        {#if player?.isLocked}<a
            class="mc-action"
            href={resolve(`/build?${buildUrl.split('?')[1]}&teamPlan=1`)}
          >
            Review my team plan
          </a>{/if}
        <ul class="list-disc space-y-1 pl-4 [overflow-wrap:anywhere]">
          {#each session.conflicts as message, i (i)}<li>{message}</li>{/each}
        </ul>
      {/snippet}
      <Accordion items={[{ id: 'warnings', label, summary, content: warnings }]} />
    {/if}
    {#if error}<LobbyError {error} />{/if}
  </section>
{:else if session.status === 'draft'}
  <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4">
    {#if !group && player?.heroCardId}
      {@render pickSummary()}
    {/if}
    {#if host}
      <Button disabled={busy} onclick={() => void change({ status: 'drafting' })}>
        {busy ? 'Starting…' : hasPicks ? 'Resume draft' : 'Start draft'}
        <ChevronRight aria-hidden="true" class="size-4" />
      </Button>
    {:else}
      <p class="text-sm text-muted-foreground" role="status">
        Waiting for the host to {hasPicks ? 'resume' : 'start'} the draft.
      </p>
    {/if}
    {#if error}<LobbyError {error} />{/if}
  </div>
{:else if player}
  <section class="min-w-0 space-y-3 rounded-2xl border bg-card p-4">
    {#if seats.length > 1}
      <Select
        {@attach selectionMotion}
        label="Picking for"
        disabled={busy}
        bind:value={
          () => playerId,
          (value: string) => {
            selected = value;
            error = null;
          }
        }
        options={seats.map((seat) => ({
          value: seat.userId,
          label: `${seat.managed ? seat.userName : 'You'} · ${seat.heroName ?? 'Choose hero'}${seat.isLocked ? ' (ready)' : ''}`,
        }))}
      />
    {/if}
    {@render pickSummary()}
    {#if claimed}
      <p class="ob-notice" data-kind="warning" role="alert">
        {claimed.userName || 'A teammate'} reserved {heroName} first. Choose another hero.
      </p>
    {/if}
    {#if hero && !claimed && !player.isLocked}
      <fieldset class="min-w-0 space-y-2" disabled={busy}>
        <legend class="text-sm font-semibold">
          Choose {limit === 1 ? 'an aspect' : `${limit} aspects`} · Basic included
        </legend>
        <div class="flex flex-wrap gap-2">
          {#each [...new Set([...available, ...aspects])] as aspect (aspect)}
            <Button
              aria-pressed={aspects.includes(aspect)}
              class="gap-2 px-3 text-sm"
              disabled={limit > 1 && !aspects.includes(aspect) && aspects.length >= limit}
              onclick={() => toggle(aspect)}
              variant="secondary"
            >
              <AspectMark {aspect} />
              {aspect}
            </Button>
          {/each}
        </div>
        {#if invalidAspect}
          <p class="text-sm text-destructive" role="alert">
            An aspect is no longer available. Deselect it to continue.
          </p>
        {/if}
      </fieldset>
      {#key `${playerId}:${hero.id}:${aspects.join(',')}`}
        {let confirming = $state(false)}
        <Button
          aria-haspopup="dialog"
          class="max-w-full [overflow-wrap:anywhere]"
          disabled={!canReserve || busy}
          onclick={() => (confirming = true)}
        >
          Reserve {heroName}
        </Button>
        <Dialog bind:open={confirming} title={`Reserve ${heroName}?`}>
          <div class="space-y-3 [overflow-wrap:anywhere]" {@attach dialogInteractions}>
            <div class="flex flex-wrap gap-1">
              {#each aspects as aspect (aspect)}
                <AspectChip {aspect} />
              {/each}
            </div>
            <p>
              {#if player.managed}
                You can switch to an available hero while building {player.userName}’s deck.
                {heroName} stays reserved for {player.userName} until you confirm the switch.
              {:else}
                You can switch to an available hero while building. {heroName} stays yours until you confirm
                the switch.
              {/if}
            </p>
            <div class="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onclick={() => (confirming = false)}>
                Keep choosing
              </Button>
              <Button
                disabled={busy || !canReserve}
                onclick={() => {
                  confirming = false;
                  void change({ heroCardId: hero.id, aspects, isLocked: true });
                }}
              >
                Confirm reservation
              </Button>
            </div>
          </div>
        </Dialog>
      {/key}
    {/if}
    {#if player.isLocked}
      {#if nextPick}
        <button
          class="mc-action [overflow-wrap:anywhere]"
          disabled={busy}
          onclick={() => {
            selected = nextPick.userId;
            error = null;
            void tick().then(() => document.getElementById(pickId)?.focus());
          }}
          type="button"
        >
          {nextPick.managed ? `Pick for ${nextPick.userName}` : 'Make my pick'}
        </button>
      {:else if waiting.length}
        <p class="text-sm text-muted-foreground [overflow-wrap:anywhere]" role="status">
          Waiting for {waiting.map((p) => p.userName || 'a teammate').join(', ')} to reserve a hero.
        </p>
      {:else if !host}
        <p class="text-sm text-muted-foreground" role="status">
          Waiting for the host to start building.
        </p>
      {/if}
    {/if}
    {#if error}<LobbyError {error} />{/if}
    {#if host}
      <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <Button
          disabled={busy || waiting.length > 0}
          onclick={() => void change({ status: 'building' })}
        >
          {openingBuilder ? 'Opening deck builder…' : 'Start building'}
          <ChevronRight aria-hidden="true" class="size-4" />
        </Button>
        <button
          class="mc-action"
          disabled={busy}
          onclick={() => void change({ status: 'draft' })}
          type="button"
        >
          Return to lobby
        </button>
      </div>
    {/if}
  </section>
{/if}
