<script lang="ts">
  import {
    Accordion,
    Button,
    Dialog,
    Drawer,
    FeedbackCaption,
  } from '@chrisjobando/obando-ui/svelte';
  import { ArrowLeft, ChevronRight, Layers, Save, TriangleAlert, X } from '@lucide/svelte';
  import { tick, untrack } from 'svelte';
  import { fromAction } from 'svelte/attachments';

  import BuilderImportDialog from '@/components/builder/BuilderImportDialog.svelte';
  import BuilderOverlayStyles from '@/components/builder/BuilderOverlayStyles.svelte';
  import CardPool from '@/components/builder/CardPool.svelte';
  import DeckPanel from '@/components/builder/DeckPanel.svelte';
  import DeckTotal from '@/components/builder/DeckTotal.svelte';
  import StrategyEditor from '@/components/builder/StrategyEditor.svelte';
  import Suggestions from '@/components/builder/Suggestions.svelte';
  import { useCardTransfer } from '@/components/builder/useCardTransfer.svelte.ts';
  import { canMoveCopy, getCopyLimit, saveDeck } from '@/components/builder/useDeckBuilder';
  import { useDeckBuilder } from '@/components/builder/useDeckBuilder.svelte.ts';
  import AlterEgoPreload from '@/components/cards/AlterEgoPreload.svelte';
  import HeroHeaderStrip from '@/components/cards/HeroHeaderStrip.svelte';
  import { useCardPickup } from '@/components/cards/useCardPickup.svelte.ts';
  import { useChangedSeat } from '@/components/sessions/useChangedSeat.svelte.ts';
  import { dialogInteractions, drawerInteractions } from '@/components/ui/dialogInteractions';
  import { unpackPool } from '@/lib/builderPool';
  import { countOwned } from '@/lib/cardPool';
  import { ApiError, signInWithReturn } from '@/lib/clientFetch';
  import { createDeckCatalog } from '@/lib/deckInput';
  import { consolidateCards, getMaxAspects, getMaxCopies, validateDeck } from '@/lib/deckRules';
  import { primaryHeroImage } from '@/lib/heroForms';
  import { groupHeroSets } from '@/lib/heroSets';
  import { drawPile, openingHandSize } from '@/lib/openingHand';
  import { planningSeats, teamWarnings } from '@/lib/sessionBuild';
  import { sessionBuildUrl } from '@/lib/sessionConstants';

  import type { ComponentProps } from 'svelte';

  import type { Draft, SaveDeck, Target } from '@/components/builder/useDeckBuilder';
  import type { BuilderCard } from '@/lib/builder-data';
  import type { BuilderPool } from '@/lib/builderPool';
  import type { PickSetup } from '@/lib/changePick';
  import type { HeroCard } from '@/lib/db';
  import type { CollectionSettings } from '@/lib/packs';
  import type { RecommendationData } from '@/lib/recommendationContext';
  import type { TeamCard } from '@/lib/sessionBuild';
  import type { LobbySnapshot } from '@/lib/sessions';
  import type { PlanningSeat } from '@/lib/teamOptimizer';
  type Props = {
    collection: CollectionSettings | null;
    deckId?: string;
    hero: Pick<HeroCard, 'id' | 'name' | 'health' | 'packName' | 'isMultiAspect'> & {
      identities: ComponentProps<typeof HeroHeaderStrip>['identities'];
    };
    importActions?: ComponentProps<typeof BuilderImportDialog>['actions'];
    initial: Draft;
    onSave?: SaveDeck;
    openStrategy?: boolean;
    pool: BuilderPool | BuilderCard[];
    precon?: Pick<Draft, 'aspects' | 'cards'>;
    recommendations?: RecommendationData;
    team?: {
      availability: Map<string, TeamCard>;
      onReserve: (ids: string[], version?: string) => Promise<void>;
      seatId?: string;
      session: LobbySnapshot;
      userId: string;
    };
    version?: string;
    viewerId: string;
  };
  let {
    collection,
    deckId,
    hero: originalHero,
    importActions,
    initial,
    onSave = saveDeck,
    openStrategy,
    pool: inputPool,
    precon: originalPrecon,
    recommendations,
    team,
    version,
    viewerId,
  }: Props = $props();
  let setup = $state<PickSetup | undefined>(undefined);
  function setSetup(value: PickSetup | undefined | ((current: typeof setup) => typeof setup)) {
    setup =
      typeof value === 'function'
        ? (value as (current: typeof setup) => typeof setup)(setup)
        : value;
  }
  let originalPool = $derived.by(() => unpackPool(inputPool));
  let hero = $derived(setup?.hero ?? originalHero);
  let precon = $derived(setup ? setup.precon : originalPrecon);
  let pool = $derived.by(() =>
    setup
      ? [...originalPool.filter((card) => !card.heroId && !card.setType), ...setup.kit]
      : originalPool
  );
  let { cardLookup } = $derived.by(() => createDeckCatalog(pool, [hero]));
  const builder = untrack(() =>
    useDeckBuilder(
      {
        ...initial,
        cards: consolidateCards(initial.cards, cardLookup),
        sideboard: consolidateCards(initial.sideboard, cardLookup),
      },
      () => hero.id,
      deckId,
      (...args) => onSave(...args),
      !!team,
      version
    )
  );
  let { dirty, dispatch, draft, error, id, pending, save, setTarget } = $derived(builder);
  let saving = $derived(builder.saving || (!!team && team.session.status !== 'building'));
  const startTransfer = useCardTransfer(() => draft);
  const poolHost = { current: null as HTMLDivElement | null };
  let sidebar: HTMLElement;
  function sidebarResized(width: number) {
    // A modal inside a hidden sidebar still makes the rest of the page inert.
    if (!width) {
      for (const dialog of sidebar.querySelectorAll<HTMLDialogElement>('dialog[open]'))
        dialog.close();
    }
  }
  let drawerOpen = $state(false);
  let dialog = $state<'import' | 'change' | null>(null);
  function setDialog(
    value: 'import' | 'change' | null | ((current: typeof dialog) => typeof dialog)
  ) {
    dialog =
      typeof value === 'function'
        ? (value as (current: typeof dialog) => typeof dialog)(dialog)
        : value;
  }
  let confirmStarter = $state(false);
  let starterVersion = $state(0);
  function setStarterVersion(
    value: typeof starterVersion | ((current: typeof starterVersion) => typeof starterVersion)
  ) {
    starterVersion =
      typeof value === 'function'
        ? (value as (current: typeof starterVersion) => typeof starterVersion)(starterVersion)
        : value;
  }
  let identityDialogOpen = $state(false);
  let identityDrawerOpen = $state(false);
  let identityTrigger = $state<HTMLButtonElement | null>(null);
  const identityPickup = useCardPickup({
    trigger: () => identityTrigger,
    open: () => identityDialogOpen,
  });
  let ownedPacks = $derived.by(() => new Set(collection?.ownedPacks));
  const tracking = $derived(!!collection?.collectionTracking && ownedPacks.size > 0);
  let ownedOnly = $derived(tracking);
  let image = $derived(primaryHeroImage(hero.identities));
  let sets = $derived.by(() => groupHeroSets(pool, hero.id));
  const soloSession = $derived(team?.session.participants.length === 1);
  let availability = $derived(soloSession ? undefined : team?.availability);
  let personalPacks = $derived(tracking && !availability ? ownedPacks : undefined);
  let deck = $derived.by(() => ({
    hero,
    aspects: draft.aspects,
    deck: draft.cards,
    sideboard: draft.sideboard,
    cardLookup,
    heroCardCount: sets.signature.count,
    ownedPacks: personalPacks,
  }));
  let pile = $derived.by(() => drawPile(draft.cards, cardLookup, sets.signature.cards));
  let validation = $derived.by(() => {
    const result = validateDeck(deck);
    if (availability)
      result.warnings = teamWarnings(
        deck.deck,
        deck.cardLookup,
        availability,
        sets.signature.cards
      );
    return result;
  });
  let canSave = $derived(
    !!draft.name.trim() && validation.canSave && !saving && !pending && !builder.conflict
  );
  let saved = $derived(!dirty && !!id && !pending && !builder.conflict);
  const savePhase = $derived(pending ? 'sending' : error ? 'failed' : saved ? 'sent' : 'idle');
  let switching = $derived(
    team &&
      builder.leaveUrl &&
      new URL(builder.leaveUrl, location.href).searchParams.get('session') ===
        team.session.inviteCode
  );
  const leaveTitle = $derived(switching ? 'Switch decks?' : 'Save changes?');
  const leaveHint = $derived.by(() => {
    if (pending) return 'Waiting for the save to finish before continuing…';
    if (canSave || builder.conflict) return;
    if (saving) return 'Building is closed. Return to the lobby.';
    if (!draft.name.trim()) return 'Enter a deck name before saving.';
    const count = getMaxAspects(hero);
    if (draft.aspects.length !== count)
      return count === 1
        ? 'Choose an aspect before saving.'
        : `Choose ${count} aspects before saving.`;
    return validation.errors.find(
      ({ code }) => code !== 'TOO_FEW_CARDS' && code !== 'TOO_MANY_CARDS'
    )?.message;
  });
  const retryLeave = $derived(!!error && canSave);
  let me = $derived(team?.userId ?? viewerId);
  let session = $derived(team?.session);
  const changed = useChangedSeat(() => session);
  let activeSeat = $derived(session?.participants.find((p) => p.userId === me));
  let seats = $derived.by(() => {
    const current: PlanningSeat = {
      id: me,
      name: activeSeat?.userName || hero.name,
      hero,
      aspects: draft.aspects,
      cards: draft.cards,
      sideboard: draft.sideboard,
      signatures: sets.signature.cards,
      reserved: activeSeat?.reserved ?? [],
    };
    return session
      ? planningSeats(session.participants, session.progress, session.signatures, current)
      : [current];
  });
  let autosave = $derived(
    !!team && dirty && canSave && !dialog && !builder.failedCurrent && !builder.leaveUrl
  );
  const sync = () => {
    if (autosave) void save('auto');
  };
  $effect(() => {
    void [autosave, draft];
    return untrack(() => {
      if (!autosave) return;
      const timer = window.setTimeout(sync, 900);
      return () => window.clearTimeout(timer);
    });
  });
  function copyLimit(card: BuilderCard, target: Target, transfer = false) {
    return getCopyLimit(draft, {
      cardId: card.id,
      max: getMaxCopies(card, hero.id),
      target,
      transfer,
      shared: !!availability,
      available:
        tracking && ownedOnly
          ? availability
            ? (availability.get(card.id)?.remaining ?? 0)
            : countOwned(card, ownedPacks)
          : undefined,
    });
  }
  function canMove(card: BuilderCard, from: Target) {
    return canMoveCopy(
      draft,
      card.id,
      from,
      copyLimit(card, from === 'cards' ? 'sideboard' : 'cards', true)
    );
  }
  const change = (cardId: string, delta: 1 | -1, target: Target) => {
    if (saving) return;
    const card = cardLookup.get(cardId);
    const max = card ? copyLimit(card, target) : 0;
    if (
      delta === 1 &&
      (draft[target].find((entry) => entry.cardId === cardId)?.quantity ?? 0) >= max
    )
      return;
    if (card) startTransfer(card, delta === 1 ? 'pool' : target, delta === 1 ? target : 'pool');
    dispatch({
      type: 'quantity',
      target,
      cardId,
      delta,
      max,
    });
  };
  function applyStarter() {
    if (!precon || draft.cards.length || saving) return;
    dispatch({
      type: 'precon',
      precon: { aspects: precon.aspects, cards: consolidateCards(precon.cards, cardLookup) },
    });
    setTarget('cards');
    setStarterVersion((version) => version + 1);
    confirmStarter = false;
  }
  function move(card: BuilderCard, from: Target) {
    const max = copyLimit(card, from === 'cards' ? 'sideboard' : 'cards', true);
    if (saving || !canMove(card, from)) return;
    startTransfer(card, from, from === 'cards' ? 'sideboard' : 'cards');
    dispatch({ type: 'move', cardId: card.id, from, max });
  }
  function requestStarter() {
    if (draft.aspects.some((aspect) => !precon?.aspects.includes(aspect))) {
      confirmStarter = true;
    } else {
      applyStarter();
    }
  }
  let reviewProps = $derived({
    actions: importActions,
    aspects: draft.aspects,
    currentId: id,
    dirty,
    disabled: saving || !!pending || builder.conflict,
    heroId: hero.id,
    onImported: (nextId: string) =>
      builder.leave(
        team
          ? sessionBuildUrl(team.session.inviteCode, team.seatId)
          : `/build?deck=${encodeURIComponent(nextId)}`
      ),
    ownedPacks,
    team,
    version: builder.version,
  });
</script>

<BuilderOverlayStyles />
{#snippet identity()}<HeroHeaderStrip detailsOnly {hero} identities={hero.identities}
  ></HeroHeaderStrip>{/snippet}
{#snippet identityLabel()}
  {#if image}<img
      alt=""
      class="h-11 w-9 rounded-lg border object-cover object-[center_22%] lg:h-16 lg:w-14"
      src={image}
    />{/if}
  <span class="min-w-0">
    <span
      class="block font-heading text-base leading-tight font-bold tracking-tight [overflow-wrap:anywhere] lg:text-2xl"
    >
      {hero.name}
    </span>
    <span class="flex items-center gap-1 text-sm font-medium text-ring group-hover:underline">
      View identity <ChevronRight class="size-4"></ChevronRight>
    </span>
  </span>
{/snippet}
{#snippet panel()}<DeckPanel
    {canMove}
    {copyLimit}
    {cardLookup}
    {draft}
    {hero}
    onChange={change}
    onMove={move}
    onStarter={precon && !draft.cards.length ? requestStarter : undefined}
    {pile}
    {saving}
    {sets}
    {validation}
  ></DeckPanel>{/snippet}
{#snippet saveButton()}
  <Button busy={!!pending} disabled={!canSave || saved} onclick={() => void save()}>
    {#if savePhase === 'idle'}<Save aria-hidden="true" class="size-4" />{/if}
    <FeedbackCaption
      label={savePhase === 'sending' ? 'Saving…' : savePhase === 'sent' ? 'Saved' : 'Save'}
      phase={savePhase}
    />
  </Button>
{/snippet}
{#snippet viewButton()}{#if saved && id}<a
      class="ob-button grow"
      data-variant="secondary"
      href={`/decks/${encodeURIComponent(id)}`}
    >
      <span>View saved deck</span>
    </a>{:else}<Button
      class="grow"
      variant="secondary"
      disabled={!canSave}
      onclick={() => void save('view')}
    >
      Save & view
    </Button>{/if}{/snippet}
{#snippet saveError()}{#if error}<p class="ob-notice" data-kind="error" role="alert">
      {error.message}&#32;
      {#if error instanceof ApiError && error.status === 401}<a
          class="underline"
          href={signInWithReturn('/build')}
          rel="noopener noreferrer"
          target="_blank"
        >
          Sign in
        </a>{/if}
    </p>{/if}{/snippet}
<div class="space-y-2 pb-24 lg:space-y-5 lg:pb-0">
  <AlterEgoPreload identities={hero.identities}></AlterEgoPreload>
  <header class="space-y-2 lg:space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
      <a
        class="mc-action min-w-0 gap-1 [overflow-wrap:anywhere] sm:max-lg:max-w-1/2"
        href={team ? `/sessions/${team.session.inviteCode}` : '/build'}
      >
        <ArrowLeft aria-hidden="true" class="size-4 shrink-0"></ArrowLeft>
        {#if team && soloSession}
          Review session
        {:else if team}
          <span class="sm:hidden">Lobby</span>
          <span class="max-sm:hidden">{team.session.name}</span>
        {:else}All heroes{/if}
      </a>
      <button
        type="button"
        aria-label={`View ${hero.name} identity`}
        class="group flex min-w-0 flex-1 items-center justify-end gap-2 rounded-lg text-left lg:hidden"
        onclick={() => (identityDrawerOpen = true)}
      >
        {@render identityLabel()}
      </button><Drawer title={hero.name} bind:open={identityDrawerOpen}>
        {#if identityDrawerOpen}
          <div
            aria-describedby={undefined}
            class="mx-auto max-w-xl"
            data-builder-overlay="identity-drawer"
            {@attach drawerInteractions}
          >
            <header>
              <h2>{hero.name}</h2>
              <Button
                aria-label="Close identity"
                class="mc-icon"
                variant="secondary"
                onclick={() => (identityDrawerOpen = false)}
              >
                <X class="size-4"></X>
              </Button>
            </header>
            <div class="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{@render identity()}</div>
          </div>
        {/if}
      </Drawer>
      <div
        aria-label="Deck actions"
        class="ml-auto grid w-full grid-cols-[auto_auto_minmax(0,1fr)] gap-1 sm:flex sm:flex-wrap sm:justify-end sm:gap-2 lg:w-auto max-sm:[&>button]:min-h-11 max-sm:[&>button]:min-w-0 max-sm:[&>button]:px-1.5 max-sm:[&>button]:text-sm max-sm:[&>button]:leading-tight max-sm:[&>button]:whitespace-normal max-sm:[&>button>span>svg]:hidden"
        role="group"
      >
        <BuilderImportDialog
          {...reviewProps}
          onOpenChange={(open) => setDialog(open ? 'import' : null)}
          open={dialog === 'import'}
        ></BuilderImportDialog>
        <StrategyEditor
          deck={{
            ...deck,
            pile,
            handSize: openingHandSize(hero.identities),
          }}
          disabled={saving}
          guide={draft}
          initialOpen={openStrategy}
          onChange={(guide) => dispatch({ type: 'strategy', guide })}
        ></StrategyEditor>
        <Suggestions
          data={recommendations}
          disabled={saving || !!pending}
          {me}
          modules={team?.session.modularSetCodes ?? []}
          onChange={(cards) => dispatch({ type: 'suggestion', cards })}
          onReserve={team && !soloSession
            ? async (ids) => {
                if (!saved) throw new Error('Save your deck before protecting cards.');
                await team.onReserve(ids, builder.version);
              }
            : undefined}
          {pool}
          products={tracking
            ? (team?.session.productCounts ??
              Object.fromEntries([...ownedPacks].map((code) => [code, 1])))
            : null}
          {seats}
          {viewerId}
          villain={team?.session.villainSetCode ?? null}
        ></Suggestions>
      </div>
    </div>
    {#if team && soloSession}
      <p class="text-sm text-muted-foreground [overflow-wrap:anywhere]">
        <strong>{team.session.name}</strong> · Changes autosave. Return to the session to finish and log
        your game.
      </p>
    {:else if team}
      {const teamTitle = $derived(
        team.session.hostId === viewerId && team.session.participants.some((p) => p.managed)
          ? `Switch deck · ${activeSeat?.managed ? activeSeat.userName : 'You'}`
          : 'Team progress'
      )}
      {const legalCount = $derived(
        `${team.session.progress.filter((p) => p.legal).length} / ${seats.length} legal`
      )}
      {#snippet teamSummary()}
        <strong class="min-w-0 [overflow-wrap:anywhere]">{teamTitle}</strong>
        {#if !!validation.warnings.length}<span class="flex items-center gap-1">
            <TriangleAlert aria-hidden="true" class="size-4"></TriangleAlert>
            {validation.warnings.length}
            <span class="sr-only"> shared card warnings</span>
          </span>{/if}
        <span class="ob-caption tabular-nums">{legalCount}</span>
      {/snippet}
      {#snippet teamProgress()}
        <div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          {#each team.session.participants as player (player.id)}
            {const mine = $derived(player.userId === me)}

            {const control = $derived(
              player.userId === viewerId || (player.managed && team.session.hostId === viewerId)
            )}

            {const savedDeck = $derived(
              team.session.progress.find((p) => p.userId === player.userId)
            )}
            <span
              class="min-w-0 tabular-nums [overflow-wrap:anywhere] data-[changed=true]:bg-secondary motion-safe:transition-colors"
              data-changed={changed.id === player.id}
            >
              {#if control && !mine}<a
                  class="mc-action"
                  href={sessionBuildUrl(
                    team.session.inviteCode,
                    player.managed ? player.id : undefined
                  )}
                >
                  Switch to {player.managed ? player.userName : 'my deck'}
                </a>{:else}{player.userId === viewerId
                  ? 'You'
                  : player.userName || 'Teammate'}{/if}&#32; · {player.heroName} ·&#32;
              {mine
                ? `${validation.totalCards} cards`
                : savedDeck
                  ? `${savedDeck.totalCards} cards${savedDeck.legal ? ' · Legal' : ''}`
                  : 'Not saved'}
              {#if player.reserved.length}{` · ${player.reserved.length} protected`}{/if}
            </span>{/each}
          <p class="w-full text-muted-foreground">
            Changes autosave. Only main decks use shared copies. Collection warnings don’t affect
            deck legality or prevent saving.
          </p>
        </div>
      {/snippet}
      <Accordion
        items={[
          {
            id: 'team-progress',
            label: [
              teamTitle,
              validation.warnings.length
                ? `${validation.warnings.length} shared card warnings`
                : '',
              legalCount,
            ]
              .filter(Boolean)
              .join(' '),
            summary: teamSummary,
            content: teamProgress,
          },
        ]}
      />
    {/if}
    <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
      <button
        type="button"
        aria-label={`View ${hero.name} identity`}
        class="group hidden max-w-full items-center gap-3 rounded-lg text-left lg:flex"
        bind:this={identityTrigger}
        onclick={() => (identityDialogOpen = true)}
      >
        {@render identityLabel()}
      </button><Dialog title={hero.name} bind:open={identityDialogOpen}>
        {#if identityDialogOpen}
          <div
            aria-describedby={undefined}
            class="max-w-3xl"
            data-builder-overlay="identity"
            {@attach fromAction(identityPickup.destination)}
          >
            <h2>{hero.name}</h2>
            {@render identity()}
          </div>
        {/if}
      </Dialog>
      <h1 class="sr-only">Build a deck with {hero.name}</h1>
      <div class="ob-field min-w-0 flex-[1_1_18rem] sm:ml-3">
        <div class="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
          <label class="font-semibold" for="deck-name"> Deck name </label>
          <span aria-live="polite" class="text-muted-foreground">
            {pending
              ? 'Saving…'
              : autosave
                ? 'Autosaving soon…'
                : team && dirty && !validation.canSave
                  ? 'Autosave paused · Fix deck errors'
                  : dirty
                    ? 'Unsaved changes'
                    : id
                      ? ''
                      : 'New deck'}
          </span>
        </div>
        <input
          aria-invalid={!draft.name.trim()}
          class="ob-control"
          disabled={saving}
          id="deck-name"
          name="deckName"
          oninput={(e) => dispatch({ type: 'name', name: e.currentTarget.value })}
          placeholder="Deck name"
          required
          value={draft.name}
        />
      </div>
      <div class="hidden gap-2 self-end lg:flex">
        {@render saveButton()}
        {@render viewButton()}
      </div>
    </div>
    {#if !draft.name.trim()}<p class="text-sm text-destructive">Enter a deck name to save.</p>{/if}
    <div class="hidden empty:hidden lg:block">
      {#if !builder.leaveUrl}{@render saveError()}{/if}
    </div>
  </header>
  <div
    class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]"
    {@attach (node) => {
      poolHost.current = node;
      return () => {
        poolHost.current = null;
      };
    }}
  >
    {#key starterVersion}<CardPool
        {canMove}
        {copyLimit}
        builder={saving ? { ...builder, saving } : builder}
        {hero}
        kit={sets.signature.cards}
        onChange={change}
        onMove={move}
        bind:ownedOnly
        onStarter={precon && !draft.cards.length ? requestStarter : undefined}
        {ownedPacks}
        {pool}
        shared={availability}
        {tracking}
      >
        {#snippet changePick()}<BuilderImportDialog
            {...reviewProps}
            change={{
              cardLookup,
              draft,
              heroName: hero.name,
              onSwitch: (pick, next) => {
                if (saving) return;
                if (next) setSetup(next);
                builder.switchPick(pick);
                setStarterVersion((value) => value + 1);
                setDialog(null);
                void tick().then(() =>
                  poolHost.current
                    ?.querySelector<HTMLButtonElement>('button[data-pool-aspects]')
                    ?.focus({ preventScroll: true })
                );
              },
            }}
            onOpenChange={(open) => setDialog(open ? 'change' : null)}
            open={dialog === 'change'}
          ></BuilderImportDialog>{/snippet}
      </CardPool>{/key}
    <aside
      bind:this={sidebar}
      bind:clientWidth={null, sidebarResized}
      class="ob-surface sticky top-20 hidden max-h-[calc(100dvh-6rem)] overflow-y-auto p-5 lg:block"
      data-deck-panel
    >
      {@render panel()}
    </aside>
  </div>
  <div
    class="fixed inset-x-0 bottom-0 z-30 border-t border-input bg-card px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))] lg:hidden"
  >
    {#if !builder.leaveUrl && !drawerOpen}{@render saveError()}{/if}
    <div class="flex items-center justify-between gap-2 font-semibold">
      <button
        type="button"
        class="flex min-h-11 items-center gap-2 text-sm"
        data-deck-toggle
        onclick={() => (drawerOpen = true)}
      >
        {#if availability && validation.warnings.length}<span class="flex items-center gap-1">
            <TriangleAlert aria-hidden="true" class="size-4"></TriangleAlert>
            {validation.warnings.length}
            <span class="sr-only"> collection warnings</span>
          </span>{:else}<Layers class="size-5"></Layers>{/if}
        <DeckTotal {validation}></DeckTotal>
        <span class="text-ring">View deck</span>
      </button>
      {@render saveButton()}
    </div>
  </div>
  <Drawer title={draft.name.trim() || 'Your deck'} bind:open={drawerOpen}>
    {#if drawerOpen}
      <div
        aria-describedby={undefined}
        class="h-dvh max-h-dvh rounded-none"
        data-builder-overlay="deck"
        {@attach drawerInteractions}
      >
        <header>
          <h2 class="min-w-0 truncate">
            {draft.name.trim() || 'Your deck'}
          </h2>
          <Button
            class="shrink-0"
            data-pool-return
            variant="secondary"
            onclick={() => (drawerOpen = false)}
          >
            Back to cards
          </Button>
        </header>
        <div class="overflow-y-auto p-4 pb-12" data-deck-panel>
          {@render panel()}
        </div>
        <div class="mt-auto flex flex-col border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {#if !builder.leaveUrl}{@render saveError()}{/if}
          {@render viewButton()}
        </div>
      </div>
    {/if}
  </Drawer>
  <Dialog title="Switch to the starter deck?" bind:open={confirmStarter}>
    {#if confirmStarter}
      <div data-builder-overlay="starter" {@attach dialogInteractions}>
        <h2>Switch to the starter deck?</h2>
        <p>
          {hero.name}’s starter uses {precon?.aspects.join(' / ')} instead of your current aspect selection.
          Your deck name and sideboard will stay the same.
        </p>
        <div class="ob-cluster justify-end">
          <Button variant="secondary" onclick={() => (confirmStarter = false)}>Cancel</Button>
          <Button disabled={saving} onclick={applyStarter}>Use starter deck</Button>
        </div>
      </div>
    {/if}
  </Dialog>
  <Dialog
    title={leaveTitle}
    oncancel={builder.cancelLeave}
    bind:open={
      () => !!builder.leaveUrl,
      (next: boolean) => {
        if (!next) builder.cancelLeave();
      }
    }
  >
    <div class="text-center" data-builder-overlay="leave" {@attach dialogInteractions}>
      <header class="ob-dialog-heading mb-3 justify-center">
        <h2>{leaveTitle}</h2>
      </header>
      <div class="space-y-3 [overflow-wrap:anywhere]">
        <p class="text-balance">
          Leaving without saving will discard your edits to
          <strong>{draft.name.trim() || 'this deck'}</strong>.
        </p>
        {#if leaveHint}<p class="text-sm font-medium" role="status">{leaveHint}</p>{/if}
        {@render saveError()}
      </div>
      <div class="mt-5 flex flex-col gap-2">
        <Button
          class="order-last text-muted-foreground"
          variant="secondary"
          autofocus
          onclick={builder.cancelLeave}
        >
          Keep editing
        </Button>
        <Button
          busy={!!pending}
          disabled={!canSave}
          onclick={() => void save()}
          {@attach (button) => {
            if (retryLeave && button.closest('dialog[open]')) button.focus();
          }}
        >
          {retryLeave ? 'Try again' : switching ? 'Save & switch' : 'Save and leave'}
        </Button>
        <Button
          class="border-border text-destructive"
          variant="secondary"
          disabled={!!pending}
          onclick={() => void builder.leave()}
        >
          Leave without saving
        </Button>
      </div>
    </div>
  </Dialog>
</div>

<style>
  :global(dialog.ob-dialog:has(> [data-builder-overlay='leave'])) {
    width: 26rem;
  }

  :global(.ob-dialog:has(> [data-builder-overlay='leave']) > .ob-dialog-heading) {
    display: none;
  }
</style>
