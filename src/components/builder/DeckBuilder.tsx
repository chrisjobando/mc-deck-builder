import { ArrowLeft, ChevronRight, Layers, Save, TriangleAlert, X } from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react';

import CardPool from '@/components/builder/CardPool';
import DeckPanel, { DeckTotal } from '@/components/builder/DeckPanel';
import StrategyEditor from '@/components/builder/StrategyEditor';
import { useCardTransfer } from '@/components/builder/useCardTransfer';
import { canMoveCopy, saveDeck, useDeckBuilder } from '@/components/builder/useDeckBuilder';
import HeroHeaderStrip from '@/components/cards/HeroHeaderStrip';
import { useCardPickup } from '@/components/cards/useCardPickup';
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
import { ApiError, signInWithReturn } from '@/lib/clientFetch';
import { createDeckCatalog } from '@/lib/deckInput';
import { consolidateCards, getMaxCopies, validateDeck } from '@/lib/deckRules';
import { primaryHeroImage } from '@/lib/heroForms';
import { groupHeroSets } from '@/lib/heroSets';
import { drawPile, openingHandSize } from '@/lib/openingHand';
import { teamWarnings } from '@/lib/sessionBuild';

import type { ComponentProps } from 'react';

import type { Draft, SaveDeck, Target } from '@/components/builder/useDeckBuilder';
import type { BuilderCard } from '@/lib/builder-data';
import type { HeroCard } from '@/lib/db';
import type { CollectionSettings } from '@/lib/packs';
import type { TeamCard } from '@/lib/sessionBuild';
import type { LobbySnapshot } from '@/lib/sessions';

export default function DeckBuilder({
  collection,
  deckId,
  hero,
  initial,
  onSave = saveDeck,
  openStrategy,
  pool,
  precon,
  team,
}: Props) {
  const { cardLookup } = useMemo(() => createDeckCatalog(pool, [hero]), [pool, hero]);
  const normalized = useMemo(
    () => ({
      ...initial,
      cards: consolidateCards(initial.cards, cardLookup),
      sideboard: consolidateCards(initial.sideboard, cardLookup),
    }),
    [initial, cardLookup]
  );
  const builder = useDeckBuilder(normalized, hero.id, deckId, onSave, !!team);
  const { dirty, dispatch, draft, error, id, pending, save, setTarget } = builder;
  const saving = builder.saving || (!!team && team.session.status !== 'building');
  const startTransfer = useCardTransfer(draft);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmStarter, setConfirmStarter] = useState(false);
  const [starterVersion, setStarterVersion] = useState(0);
  const identityPickup = useCardPickup();
  const ownedPacks = useMemo(() => new Set(collection?.ownedPacks), [collection]);
  const tracking = !!collection?.collectionTracking && ownedPacks.size > 0;
  const image = primaryHeroImage(hero.identities);
  const sets = useMemo(() => groupHeroSets(pool, hero.id), [hero.id, pool]);
  const deck = {
    hero,
    aspects: draft.aspects,
    deck: draft.cards,
    sideboard: draft.sideboard,
    cardLookup,
    heroCardCount: sets.signature.count,
    ownedPacks: tracking && !team ? ownedPacks : undefined,
  };
  const validation = validateDeck(deck);
  if (team)
    validation.warnings = teamWarnings(
      draft.cards,
      cardLookup,
      team.availability,
      sets.signature.cards
    );
  const canSave = !!draft.name.trim() && validation.canSave && !saving && !pending;
  const saved = !dirty && !!id && !pending;
  const autosave = !!team && dirty && canSave && !builder.failedCurrent && !builder.leaveUrl;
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

  const identity = <HeroHeaderStrip detailsOnly hero={hero} identities={hero.identities} />;
  const identityLabel = (
    <>
      {image && (
        <img
          alt=""
          className="h-16 w-14 rounded-lg border object-cover object-[center_22%]"
          src={image}
        />
      )}
      <span className="min-w-0">
        <span className="block font-heading text-2xl font-bold tracking-tight">{hero.name}</span>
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
    <div className="space-y-4 pb-24 lg:space-y-6 lg:pb-0">
      <header className="space-y-3 lg:space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <a
            className="mc-action min-w-0 [overflow-wrap:anywhere]"
            href={team ? `/sessions/${team.session.inviteCode}` : '/build'}
          >
            <ArrowLeft className="size-4" />
            {team ? team.session.name : 'Change hero'}
          </a>
          <StrategyEditor
            deck={{
              ...deck,
              pile: drawPile(draft.cards, cardLookup, sets.signature.cards),
              handSize: openingHandSize(hero.identities),
            }}
            disabled={saving}
            guide={draft}
            initialOpen={openStrategy}
            onChange={(guide) => dispatch({ type: 'strategy', guide })}
          />
          <span aria-live="polite" className="text-sm text-muted-foreground">
            {pending
              ? 'Saving…'
              : autosave
                ? 'Autosaving soon…'
                : team && dirty && !validation.canSave
                  ? 'Autosave paused · Fix deck errors'
                  : dirty
                    ? 'Unsaved changes'
                    : id
                      ? 'Saved'
                      : 'New deck'}
          </span>
        </div>
        {team && (
          <section
            aria-label="Team progress"
            className="flex flex-wrap items-center gap-x-5 gap-y-2 border-y py-3 text-sm"
          >
            <strong>Team progress</strong>
            {team.session.participants.map((player) => {
              const mine = player.userId === team.userId;
              const savedDeck = team.session.progress.find((p) => p.userId === player.userId);
              return (
                <span className="min-w-0 tabular-nums [overflow-wrap:anywhere]" key={player.id}>
                  {mine ? 'You' : player.userName || 'Teammate'} · {player.heroName} ·{' '}
                  {mine
                    ? `${validation.totalCards} cards`
                    : savedDeck
                      ? `${savedDeck.totalCards} cards${savedDeck.legal ? ' · Legal' : ''}`
                      : 'Not saved'}
                </span>
              );
            })}
            <p className="w-full text-muted-foreground">
              Changes autosave. Only main deck cards use shared copies. Warnings don’t block saving.
            </p>
          </section>
        )}
        <div className="flex flex-wrap items-center gap-3">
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
          <Drawer>
            <DrawerTrigger
              aria-label={`View ${hero.name} identity`}
              className="group flex max-w-full items-center gap-3 rounded-lg text-left lg:hidden"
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
          <h1 className="sr-only">Build a deck with {hero.name}</h1>
          <label className="ob-field min-w-0 flex-[1_1_18rem] sm:ml-3">
            <span className="text-sm font-semibold max-sm:sr-only">Deck name</span>
            <input
              aria-invalid={!draft.name.trim()}
              className="ob-control"
              disabled={saving}
              onChange={(e) => dispatch({ type: 'name', name: e.target.value })}
              placeholder="Deck name"
              required
              value={draft.name}
            />
          </label>
          <div className="hidden gap-2 self-end lg:flex">
            {saveButton}
            {viewButton}
          </div>
        </div>
        {!draft.name.trim() && (
          <p className="text-sm text-destructive">Enter a deck name to save.</p>
        )}
        <div className="hidden empty:hidden lg:block">{saveError}</div>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <CardPool
          builder={saving ? { ...builder, saving } : builder}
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
          {saveError}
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
            {saveError}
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
          if (!open) builder.setLeaveUrl(null);
        }}
        open={!!builder.leaveUrl}
      >
        <DialogContent>
          <DialogTitle>Leave this deck?</DialogTitle>
          <DialogDescription>
            {pending
              ? 'Waiting for the save to finish…'
              : dirty
                ? 'Your unsaved changes will be lost.'
                : 'Your changes have been saved.'}
          </DialogDescription>
          <div className="flex flex-wrap gap-2">
            <button className="ob-button" onClick={() => builder.setLeaveUrl(null)} type="button">
              Keep editing
            </button>
            <button
              className="ob-button"
              data-variant="secondary"
              disabled={!!pending}
              onClick={builder.leave}
              type="button"
            >
              {dirty ? 'Discard changes' : 'Leave deck'}
            </button>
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
  initial: Draft;
  onSave?: SaveDeck;
  openStrategy?: boolean;
  pool: BuilderCard[];
  precon?: Pick<Draft, 'aspects' | 'cards'>;
  team?: { availability: Map<string, TeamCard>; session: LobbySnapshot; userId: string };
};
