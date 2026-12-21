import { ArrowLeft, ChevronDown, ChevronRight, Layers, Save, TriangleAlert, X } from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react';

import BuilderImportDialog from '@/components/builder/BuilderImportDialog';
import CardPool from '@/components/builder/CardPool';
import DeckPanel, { DeckTotal } from '@/components/builder/DeckPanel';
import StrategyEditor from '@/components/builder/StrategyEditor';
import Suggestions from '@/components/builder/Suggestions';
import { useCardTransfer } from '@/components/builder/useCardTransfer';
import { canMoveCopy, saveDeck, useDeckBuilder } from '@/components/builder/useDeckBuilder';
import HeroHeaderStrip, { AlterEgoPreload } from '@/components/cards/HeroHeaderStrip';
import { useCardPickup } from '@/components/cards/useCardPickup';
import { useChangedSeat } from '@/components/sessions/useChangedSeat';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer';
import { unpackPool } from '@/lib/builderPool';
import { ApiError, signInWithReturn } from '@/lib/clientFetch';
import { createDeckCatalog } from '@/lib/deckInput';
import { consolidateCards, getMaxCopies, validateDeck } from '@/lib/deckRules';
import { primaryHeroImage } from '@/lib/heroForms';
import { groupHeroSets } from '@/lib/heroSets';
import { drawPile, openingHandSize } from '@/lib/openingHand';
import { planningSeats, teamWarnings } from '@/lib/sessionBuild';
import { sessionBuildUrl } from '@/lib/sessionConstants';

import type { ComponentProps } from 'react';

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

export default function DeckBuilder({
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
}: Props) {
  const [setup, setSetup] = useState<PickSetup>();
  const originalPool = useMemo(() => unpackPool(inputPool), [inputPool]);
  const hero = setup?.hero ?? originalHero;
  const precon = setup ? setup.precon : originalPrecon;
  const pool = useMemo(
    () =>
      setup
        ? [...originalPool.filter((card) => !card.heroId && !card.setType), ...setup.kit]
        : originalPool,
    [originalPool, setup]
  );
  const { cardLookup } = useMemo(() => createDeckCatalog(pool, [hero]), [pool, hero]);
  const normalized = useMemo(
    () => ({
      ...initial,
      cards: consolidateCards(initial.cards, cardLookup),
      sideboard: consolidateCards(initial.sideboard, cardLookup),
    }),
    [initial, cardLookup]
  );
  const builder = useDeckBuilder(normalized, hero.id, deckId, onSave, !!team, version);
  const { dirty, dispatch, draft, error, id, pending, save, setTarget } = builder;
  const saving = builder.saving || (!!team && team.session.status !== 'building');
  const startTransfer = useCardTransfer(draft);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dialog, setDialog] = useState<'import' | 'change' | null>(null);
  const [confirmStarter, setConfirmStarter] = useState(false);
  const [starterVersion, setStarterVersion] = useState(0);
  const identityPickup = useCardPickup();
  const ownedPacks = useMemo(() => new Set(collection?.ownedPacks), [collection]);
  const tracking = !!collection?.collectionTracking && ownedPacks.size > 0;
  const image = primaryHeroImage(hero.identities);
  const sets = useMemo(() => groupHeroSets(pool, hero.id), [hero.id, pool]);
  const personalPacks = tracking && !team ? ownedPacks : undefined;
  const availability = team?.availability;
  const deck = useMemo(
    () => ({
      hero,
      aspects: draft.aspects,
      deck: draft.cards,
      sideboard: draft.sideboard,
      cardLookup,
      heroCardCount: sets.signature.count,
      ownedPacks: personalPacks,
    }),
    [
      hero,
      draft.aspects,
      draft.cards,
      draft.sideboard,
      cardLookup,
      sets.signature.count,
      personalPacks,
    ]
  );
  const pile = useMemo(
    () => drawPile(draft.cards, cardLookup, sets.signature.cards),
    [draft.cards, cardLookup, sets.signature.cards]
  );
  const validation = useMemo(() => {
    const result = validateDeck(deck);
    if (availability)
      result.warnings = teamWarnings(
        deck.deck,
        deck.cardLookup,
        availability,
        sets.signature.cards
      );
    return result;
  }, [deck, availability, sets.signature.cards]);
  const canSave =
    !!draft.name.trim() && validation.canSave && !saving && !pending && !builder.conflict;
  const saved = !dirty && !!id && !pending && !builder.conflict;
  const switching =
    team &&
    builder.leaveUrl &&
    new URL(builder.leaveUrl, location.href).searchParams.get('session') ===
      team.session.inviteCode;
  const me = team?.userId ?? viewerId;
  const session = team?.session;
  const changed = useChangedSeat(session);
  const activeSeat = session?.participants.find((p) => p.userId === me);
  const seats = useMemo(() => {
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
  }, [
    activeSeat,
    draft.aspects,
    draft.cards,
    draft.sideboard,
    hero,
    me,
    session,
    sets.signature.cards,
  ]);
  const autosave =
    !!team && dirty && canSave && !dialog && !builder.failedCurrent && !builder.leaveUrl;
  const sync = useEffectEvent(() => {
    if (autosave) void save('auto');
  });
  useEffect(() => {
    if (!autosave) return;
    const timer = window.setTimeout(sync, 900);
    return () => window.clearTimeout(timer);
  }, [autosave, draft]);

  const change = useCallback(
    (cardId: string, delta: 1 | -1, target: Target) => {
      if (saving) return;
      const card = cardLookup.get(cardId);
      if (card) startTransfer(card, delta === 1 ? 'pool' : target, delta === 1 ? target : 'pool');
      dispatch({
        type: 'quantity',
        target,
        cardId,
        delta,
        max: card ? getMaxCopies(card, hero.id) : 0,
      });
    },
    [cardLookup, dispatch, hero.id, saving, startTransfer]
  );

  function applyStarter() {
    if (!precon || draft.cards.length || saving) return;
    dispatch({
      type: 'precon',
      precon: { aspects: precon.aspects, cards: consolidateCards(precon.cards, cardLookup) },
    });
    setTarget('cards');
    setStarterVersion((version) => version + 1);
    setConfirmStarter(false);
  }

  function move(card: BuilderCard, from: Target) {
    const max = getMaxCopies(card, hero.id);
    if (saving || !canMoveCopy(draft, card.id, from, max)) return;
    startTransfer(card, from, from === 'cards' ? 'sideboard' : 'cards');
    dispatch({ type: 'move', cardId: card.id, from, max });
  }

  function requestStarter() {
    if (draft.aspects.some((aspect) => !precon?.aspects.includes(aspect))) {
      setConfirmStarter(true);
    } else {
      applyStarter();
    }
  }

  const reviewProps = {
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
  };
  const identity = <HeroHeaderStrip detailsOnly hero={hero} identities={hero.identities} />;
  const identityLabel = (
    <>
      {image && (
        <img
          alt=""
          className="h-11 w-9 rounded-lg border object-cover object-[center_22%] lg:h-16 lg:w-14"
          src={image}
        />
      )}
      <span className="min-w-0">
        <span className="block font-heading text-base leading-tight font-bold tracking-tight [overflow-wrap:anywhere] lg:text-2xl">
          {hero.name}
        </span>
        <span className="flex items-center gap-1 text-sm font-medium text-ring group-hover:underline">
          View identity <ChevronRight className="size-4" />
        </span>
      </span>
    </>
  );
  const panel = (
    <DeckPanel
      cardLookup={cardLookup}
      draft={draft}
      hero={hero}
      onChange={change}
      onMove={move}
      onStarter={precon && !draft.cards.length ? requestStarter : undefined}
      pile={pile}
      saving={saving}
      sets={sets}
      validation={validation}
    />
  );
  const saveButton = (
    <button
      className="ob-button"
      disabled={!canSave || saved}
      onClick={() => void save()}
      type="button"
    >
      <Save className="size-4" />
      <span>{pending ? 'Saving…' : saved ? 'Saved' : 'Save'}</span>
    </button>
  );
  const viewButton = saved ? (
    <a
      className="ob-button grow"
      data-variant="secondary"
      href={`/decks/${encodeURIComponent(id)}`}
    >
      <span>View saved deck</span>
    </a>
  ) : (
    <button
      className="ob-button grow"
      data-variant="secondary"
      disabled={!canSave}
      onClick={() => void save('view')}
      type="button"
    >
      <span>Save & view</span>
    </button>
  );
  const saveError = error && (
    <p className="ob-notice" data-kind="error" role="alert">
      {error.message}{' '}
      {error instanceof ApiError && error.status === 401 && (
        <a
          className="underline"
          href={signInWithReturn('/build')}
          rel="noopener noreferrer"
          target="_blank"
        >
          Sign in
        </a>
      )}
    </p>
  );

  return (
    <div className="space-y-2 pb-24 lg:space-y-5 lg:pb-0">
      <AlterEgoPreload identities={hero.identities} />
      <header className="space-y-2 lg:space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <a
            className="mc-action min-w-0 gap-1 [overflow-wrap:anywhere] sm:max-lg:max-w-1/2"
            href={team ? `/sessions/${team.session.inviteCode}` : '/build'}
          >
            <ArrowLeft aria-hidden className="size-4 shrink-0" />
            {team ? (
              <>
                <span className="sm:hidden">Lobby</span>
                <span className="max-sm:hidden">{team.session.name}</span>
              </>
            ) : (
              'All heroes'
            )}
          </a>
          <Drawer>
            <DrawerTrigger
              aria-label={`View ${hero.name} identity`}
              className="group flex min-w-0 flex-1 items-center justify-end gap-2 rounded-lg text-left lg:hidden"
            >
              {identityLabel}
            </DrawerTrigger>
            <DrawerContent aria-describedby={undefined} className="mx-auto max-w-xl">
              <DrawerHeader>
                <DrawerTitle>{hero.name}</DrawerTitle>
                <DrawerClose
                  aria-label="Close identity"
                  className="ob-button mc-icon"
                  data-variant="secondary"
                >
                  <X className="size-4" />
                </DrawerClose>
              </DrawerHeader>
              <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{identity}</div>
            </DrawerContent>
          </Drawer>
          <div
            aria-label="Deck actions"
            className="ml-auto grid w-full grid-cols-[auto_auto_minmax(0,1fr)] gap-1 sm:flex sm:flex-wrap sm:justify-end sm:gap-2 lg:w-auto max-sm:[&>button]:min-h-11 max-sm:[&>button]:min-w-0 max-sm:[&>button]:px-1.5 max-sm:[&>button]:text-sm max-sm:[&>button]:leading-tight max-sm:[&>button]:whitespace-normal max-sm:[&>button>svg]:hidden"
            role="group"
          >
            <BuilderImportDialog
              {...reviewProps}
              onOpenChange={(open) => setDialog(open ? 'import' : null)}
              open={dialog === 'import'}
            />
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
            />
            <Suggestions
              data={recommendations}
              disabled={saving || !!pending}
              me={me}
              modules={team?.session.modularSetCodes ?? []}
              onChange={(cards) => dispatch({ type: 'suggestion', cards })}
              onReserve={
                team
                  ? async (ids) => {
                      if (!saved) throw new Error('Save your deck before protecting cards.');
                      await team.onReserve(ids, builder.version);
                    }
                  : undefined
              }
              pool={pool}
              products={
                team?.session.productCounts ??
                (tracking ? Object.fromEntries([...ownedPacks].map((code) => [code, 1])) : null)
              }
              seats={seats}
              viewerId={viewerId}
              villain={team?.session.villainSetCode ?? null}
            />
          </div>
        </div>
        {team && (
          <details className="mc-disclosure border-y text-sm">
            <summary className="gap-2">
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                {team.session.hostId === viewerId &&
                team.session.participants.some((p) => p.managed)
                  ? `Switch deck · ${activeSeat?.managed ? activeSeat.userName : 'You'}`
                  : 'Team progress'}
              </span>
              {!!validation.warnings.length && (
                <span className="flex items-center gap-1">
                  <TriangleAlert aria-hidden className="size-4" />
                  {validation.warnings.length}
                  <span className="sr-only"> shared card warnings</span>
                </span>
              )}
              <span className="font-normal tabular-nums">
                {team.session.progress.filter((p) => p.legal).length} / {seats.length} legal
              </span>
              <ChevronDown aria-hidden className="size-4" />
            </summary>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pb-3">
              {team.session.participants.map((player) => {
                const mine = player.userId === me;
                const control =
                  player.userId === viewerId ||
                  (player.managed && team.session.hostId === viewerId);
                const savedDeck = team.session.progress.find((p) => p.userId === player.userId);
                return (
                  <span
                    className="min-w-0 tabular-nums [overflow-wrap:anywhere] data-[changed=true]:bg-secondary motion-safe:transition-colors"
                    data-changed={changed === player.id}
                    key={player.id}
                  >
                    {control && !mine ? (
                      <a
                        className="mc-action"
                        href={sessionBuildUrl(
                          team.session.inviteCode,
                          player.managed ? player.id : undefined
                        )}
                      >
                        Switch to {player.managed ? player.userName : 'my deck'}
                      </a>
                    ) : player.userId === viewerId ? (
                      'You'
                    ) : (
                      player.userName || 'Teammate'
                    )}{' '}
                    · {player.heroName} ·{' '}
                    {mine
                      ? `${validation.totalCards} cards`
                      : savedDeck
                        ? `${savedDeck.totalCards} cards${savedDeck.legal ? ' · Legal' : ''}`
                        : 'Not saved'}
                    {!!player.reserved.length && ` · ${player.reserved.length} protected`}
                  </span>
                );
              })}
              <p className="w-full text-muted-foreground">
                Changes autosave. Only main decks use shared copies. Collection warnings don’t
                affect deck legality or prevent saving.
              </p>
            </div>
          </details>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Dialog>
            <DialogTrigger
              aria-label={`View ${hero.name} identity`}
              className="group hidden max-w-full items-center gap-3 rounded-lg text-left lg:flex"
              ref={identityPickup.trigger}
            >
              {identityLabel}
            </DialogTrigger>
            <DialogContent
              aria-describedby={undefined}
              className="max-w-3xl"
              ref={identityPickup.destination}
            >
              <DialogTitle>{hero.name}</DialogTitle>
              {identity}
            </DialogContent>
          </Dialog>
          <h1 className="sr-only">Build a deck with {hero.name}</h1>
          <div className="ob-field min-w-0 flex-[1_1_18rem] sm:ml-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
              <label className="font-semibold" htmlFor="deck-name">
                Deck name
              </label>
              <span aria-live="polite" className="text-muted-foreground">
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
              className="ob-control"
              disabled={saving}
              id="deck-name"
              name="deckName"
              onChange={(e) => dispatch({ type: 'name', name: e.target.value })}
              placeholder="Deck name"
              required
              value={draft.name}
            />
          </div>
          <div className="hidden gap-2 self-end lg:flex">
            {saveButton}
            {viewButton}
          </div>
        </div>
        {!draft.name.trim() && (
          <p className="text-sm text-destructive">Enter a deck name to save.</p>
        )}
        <div className="hidden empty:hidden lg:block">{!builder.leaveUrl && saveError}</div>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <CardPool
          builder={saving ? { ...builder, saving } : builder}
          changePick={
            <BuilderImportDialog
              {...reviewProps}
              change={{
                cardLookup,
                draft,
                heroName: hero.name,
                onSwitch: (pick, next) => {
                  if (next) setSetup(next);
                  builder.switchPick(pick);
                  setStarterVersion((value) => value + 1);
                  setDialog(null);
                },
              }}
              onOpenChange={(open) => setDialog(open ? 'change' : null)}
              open={dialog === 'change'}
            />
          }
          hero={hero}
          key={starterVersion}
          kit={sets.signature.cards}
          onChange={change}
          onStarter={precon && !draft.cards.length ? requestStarter : undefined}
          ownedPacks={ownedPacks}
          pool={pool}
          shared={team?.availability}
          tracking={tracking}
        />
        <aside
          className="ob-surface sticky top-20 hidden max-h-[calc(100dvh-6rem)] overflow-y-auto p-5 lg:block"
          data-deck-panel
        >
          {panel}
        </aside>
      </div>
      <Drawer onOpenChange={setDrawerOpen} open={drawerOpen}>
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-input bg-card px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))] lg:hidden">
          {!builder.leaveUrl && !drawerOpen && saveError}
          <div className="flex items-center justify-between gap-2 font-semibold">
            <DrawerTrigger className="flex min-h-11 items-center gap-2 text-sm" data-deck-toggle>
              {team && validation.warnings.length ? (
                <span className="flex items-center gap-1">
                  <TriangleAlert aria-hidden className="size-4" />
                  {validation.warnings.length}
                  <span className="sr-only"> collection warnings</span>
                </span>
              ) : (
                <Layers className="size-5" />
              )}
              <DeckTotal validation={validation} />
              <span className="text-ring">View deck</span>
            </DrawerTrigger>
            {saveButton}
          </div>
        </div>
        <DrawerContent aria-describedby={undefined} className="h-dvh max-h-dvh rounded-none">
          <DrawerHeader>
            <DrawerTitle className="min-w-0 truncate">
              {draft.name.trim() || 'Your deck'}
            </DrawerTitle>
            <DrawerClose className="ob-button shrink-0" data-pool-return data-variant="secondary">
              Back to cards
            </DrawerClose>
          </DrawerHeader>
          <div className="overflow-y-auto p-4 pb-12" data-deck-panel>
            {panel}
          </div>
          <div className="mt-auto flex flex-col border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {!builder.leaveUrl && saveError}
            {viewButton}
          </div>
        </DrawerContent>
      </Drawer>
      <Dialog onOpenChange={setConfirmStarter} open={confirmStarter}>
        <DialogContent>
          <DialogTitle>Switch to the starter deck?</DialogTitle>
          <DialogDescription>
            {hero.name}’s starter uses {precon?.aspects.join(' / ')} instead of your current aspect
            selection. Your deck name and sideboard will stay the same.
          </DialogDescription>
          <div className="ob-cluster justify-end">
            <button
              className="ob-button"
              data-variant="secondary"
              onClick={() => setConfirmStarter(false)}
              type="button"
            >
              Cancel
            </button>
            <button className="ob-button" disabled={saving} onClick={applyStarter} type="button">
              Use starter deck
            </button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog
        onOpenChange={(open) => {
          if (!open) builder.cancelLeave();
        }}
        open={!!builder.leaveUrl}
      >
        <DialogContent>
          <DialogTitle>{switching ? 'Switch decks?' : 'Leave this deck?'}</DialogTitle>
          <DialogDescription>
            {pending
              ? 'Waiting for the save to finish before continuing…'
              : canSave
                ? 'Save your changes before continuing, or discard them.'
                : 'Your changes haven’t been saved. Keep editing to resolve the issue or discard your changes.'}
          </DialogDescription>
          {saveError}
          <div className="flex flex-wrap gap-2">
            <button
              className="ob-button"
              data-variant="secondary"
              onClick={builder.cancelLeave}
              type="button"
            >
              Keep editing
            </button>
            <button
              className="ob-button"
              data-variant="secondary"
              disabled={!!pending}
              onClick={() => builder.leave()}
              type="button"
            >
              Discard changes
            </button>
            {canSave && (
              <button className="ob-button" onClick={() => void save()} type="button">
                {switching ? 'Save & switch' : 'Save & continue'}
              </button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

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
