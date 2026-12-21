import { ArrowLeftRight, ChevronDown, Pencil } from 'lucide-react';
import { Tabs } from 'radix-ui';

import ErrorAlert from '@/components/app/ErrorAlert';
import { DeckStatistics, getDeckStats } from '@/components/builder/DeckBreakdown';
import AspectChip from '@/components/cards/AspectChip';
import CardRowName from '@/components/cards/CardRowName';
import CardTile from '@/components/cards/CardTile';
import HeroHeaderStrip, { AlterEgoPreload } from '@/components/cards/HeroHeaderStrip';
import ResourcePips from '@/components/cards/ResourcePips';
import DeckCollection from '@/components/decks/DeckCollection';
import DeckToolbar from '@/components/decks/DeckToolbar';
import StrategyGuide from '@/components/decks/StrategyGuide';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { formatCost } from '@/lib/cardFormatting';
import { createDeckCatalog } from '@/lib/deckInput';
import { deckOwnership } from '@/lib/deckLibrary';
import { consolidateCards, validateDeck } from '@/lib/deckRules';
import { deckHighlights, groupDeckEntries, typeHeading } from '@/lib/deckStats';
import { hasStrategy } from '@/lib/deckStrategy';
import { primaryHeroImage } from '@/lib/heroForms';
import { groupHeroCopies, groupHeroSets } from '@/lib/heroSets';
import { openingHandSize } from '@/lib/openingHand';

import type { ComponentProps, ReactNode } from 'react';

import type { BuilderCard, loadDeckView } from '@/lib/builder-data';
import type { GuideDeck } from '@/lib/deckStrategy';
import type { DeckJson } from '@/lib/types';

function CardArtRow({
  card,
  copies,
  count,
  countLabel,
}: {
  card: BuilderCard;
  copies?: BuilderCard[];
  count: number;
  countLabel?: ComponentProps<typeof CardTile>['countLabel'];
}) {
  return (
    <CardTile
      card={card}
      className="flex min-h-12 items-center gap-3 rounded-none px-2 text-sm hover:bg-muted focus-visible:-outline-offset-2 sm:px-3 sm:text-base"
      copies={copies}
      count={count}
      countLabel={countLabel}
    >
      <span className="grid size-6 shrink-0 place-items-center rounded-full border bg-card text-xs font-bold tabular-nums empty:invisible">
        {card.cost !== null && (
          <>
            <span className="sr-only">Cost </span>
            {formatCost(card.cost)}
          </>
        )}
      </span>
      <span
        className="mc-pool-name relative isolate flex min-w-0 flex-1 items-center self-stretch py-2 font-semibold group-hover:text-ring"
        data-deck-card={card.id}
      >
        <CardRowName card={card} />
      </span>
      <span className="flex shrink-0 items-center gap-0.5 text-sm">
        <ResourcePips card={card} />
      </span>
      <span className="min-w-6 text-right font-semibold tabular-nums">×{count}</span>
    </CardTile>
  );
}

type Deck = NonNullable<Awaited<ReturnType<typeof loadDeckView>>>;

function DeckContents({
  collection,
  contents,
  deck,
}: {
  collection: string[];
  contents: NonNullable<Deck['contents']>;
  deck: Deck;
}) {
  const { hero, pool } = contents;
  const { cardLookup } = createDeckCatalog(pool, [hero]);
  const cards = consolidateCards(contents.cards, cardLookup);
  const sideboard = consolidateCards(contents.sideboard, cardLookup);
  const ownedPacks = new Set(collection);
  const ownership = deckOwnership(hero, [...cards, ...sideboard], cardLookup, ownedPacks);
  const { signature, extras } = groupHeroSets(pool, hero.id);
  const stats = getDeckStats(cards, cardLookup, signature.cards);
  const guideDeck: GuideDeck = {
    aspects: deck.aspects,
    cardLookup,
    deck: cards,
    hero,
    heroCardCount: signature.count,
    sideboard,
    handSize: openingHandSize(hero.identities),
    ownedPacks: ownedPacks.size ? ownedPacks : undefined,
    pile: stats?.pile ?? null,
  };
  const validation = validateDeck(guideDeck);
  const highlights = deckHighlights(cards, cardLookup);
  const image = primaryHeroImage(hero.identities);

  function rows(entries: DeckJson, countLabel: 'deck' | 'sideboard' = 'deck') {
    return entries.map(({ cardId, quantity }) => {
      const card = cardLookup.get(cardId);
      return card ? (
        <CardArtRow card={card} count={quantity} countLabel={countLabel} key={cardId} />
      ) : (
        <p className="break-all p-3 text-destructive" key={cardId}>
          Unknown card {cardId} ×{quantity}
        </p>
      );
    });
  }

  return (
    <>
      <AlterEgoPreload identities={hero.identities} />
      <header className="ob-surface mc-panel grid items-center gap-5 p-5 sm:p-8 md:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-ring">{hero.name}</span>
            {deck.aspects.map((aspect) => (
              <AspectChip aspect={aspect} key={aspect} />
            ))}
            {deck.strategy.archetypes.map((tag) => (
              <span className="mc-badge" key={tag}>
                {tag}
              </span>
            ))}
          </div>
          <h1 className="text-3xl font-bold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-4xl lg:text-5xl">
            {deck.name}
          </h1>
          <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
            By {deck.author} · Updated {deck.updated}
          </p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold tabular-nums">
            <span>{validation.totalCards} cards</span>
            {stats && stats.averageCost !== null && (
              <span>Avg. cost {stats.averageCost.toFixed(1)}</span>
            )}
            <span className={validation.valid ? 'text-(--ob-success)' : 'text-muted-foreground'}>
              {validation.valid ? 'Legal deck' : validation.canSave ? 'Draft' : 'Needs edits'}
            </span>
          </p>
          <DeckCollection name={deck.name} ownership={ownership} />
        </div>
        <Dialog>
          <DialogTrigger
            aria-label={`View ${hero.name} identity`}
            className="group mx-auto w-full max-w-lg rounded-lg"
            disabled={!hero.identities.length}
          >
            <span aria-hidden className="relative block aspect-[2/1]">
              {highlights.map((card, index) => {
                const offset = (index % 2 ? 1 : -1) * (Math.floor(index / 2) + 1);
                return (
                  <img
                    alt=""
                    className="absolute top-1/2 w-[25%] -translate-x-1/2 -translate-y-1/2 rounded-[6%] bg-muted shadow-lg ring-1 ring-input"
                    height={7}
                    key={card.id}
                    onError={(event) => {
                      event.currentTarget.hidden = true;
                    }}
                    src={card.imageUrl ?? undefined}
                    style={{
                      left: `${50 + offset * 11}%`,
                      rotate: `${offset * 7}deg`,
                      zIndex: 4 - Math.abs(offset),
                    }}
                    width={5}
                  />
                );
              })}
              {image && (
                <img
                  alt=""
                  className="absolute top-1/2 left-1/2 z-10 w-[32%] -translate-x-1/2 -translate-y-1/2 rounded-[6%] bg-muted shadow-xl ring-1 ring-input"
                  height={7}
                  onError={(event) => {
                    event.currentTarget.hidden = true;
                  }}
                  src={image}
                  width={5}
                />
              )}
            </span>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ring group-hover:underline">
              <ArrowLeftRight aria-hidden className="size-4" /> View identity
            </span>
          </DialogTrigger>
          <DialogContent aria-describedby={undefined} className="max-w-3xl">
            <DialogTitle>{hero.name} identity</DialogTitle>
            <HeroHeaderStrip detailsOnly hero={hero} identities={hero.identities} />
          </DialogContent>
        </Dialog>
      </header>
      {!!validation.errors.length && (
        <ul className="ob-notice bg-card text-sm" data-kind={validation.canSave ? 'info' : 'error'}>
          {validation.errors.map(({ message }, i) => (
            <li key={i}>{message}</li>
          ))}
        </ul>
      )}
      <DeckTabs deck={deck} guideDeck={guideDeck}>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <aside className="ob-surface min-w-0 px-4 py-2 lg:sticky lg:top-20 lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
            <DeckStatistics expandOnDesktop handSize={guideDeck.handSize} stats={stats} />
          </aside>
          <div className="@container min-w-0 space-y-5 lg:col-start-1 lg:row-start-1">
            <section className="ob-surface overflow-clip p-0">
              <details className="mc-disclosure">
                <summary className="px-4">
                  <span className="flex-1">{hero.name} signature cards</span>
                  <span className="mc-count">{signature.count}</span>
                  <ChevronDown aria-hidden className="size-4" />
                </summary>
                <div className="divide-y border-t">
                  {groupHeroCopies(signature.cards).map((copies) => (
                    <CardArtRow
                      card={copies[0]}
                      copies={copies}
                      count={copies.length}
                      key={copies[0].id}
                    />
                  ))}
                </div>
              </details>
            </section>
            {groupDeckEntries(cards, cardLookup).map(({ type, count, entries }) => (
              <section className="space-y-2" key={type}>
                <h2 className="flex items-center justify-between text-xl font-semibold tracking-tight">
                  {typeHeading(type, count)}{' '}
                  <span className="text-base text-muted-foreground tabular-nums">{count}</span>
                </h2>
                <div className="ob-surface divide-y overflow-clip p-0">{rows(entries)}</div>
              </section>
            ))}
            <section className="space-y-2">
              <h2 className="flex items-center justify-between text-xl font-semibold tracking-tight">
                Sideboard{' '}
                <span className="text-base text-muted-foreground tabular-nums">
                  {sideboard.reduce((n, c) => n + c.quantity, 0)}
                </span>
              </h2>
              <p className="text-sm text-muted-foreground">
                Not counted toward deck size or statistics.
              </p>
              {sideboard.length > 0 && (
                <div className="ob-surface divide-y overflow-clip p-0">
                  {rows(sideboard, 'sideboard')}
                </div>
              )}
            </section>
            {extras.map((set) => (
              <section className="space-y-2" key={set.name}>
                <h2 className="text-xl font-semibold">{set.name}</h2>
                <p className="text-sm text-muted-foreground">Separate from the main deck.</p>
                <div className="ob-surface divide-y overflow-clip p-0">
                  {set.cards.map((card) => (
                    <CardArtRow
                      card={card}
                      count={card.quantity}
                      countLabel="extra set"
                      key={card.id}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      </DeckTabs>
    </>
  );
}

function DeckTabs({
  children,
  deck,
  guideDeck,
}: {
  children: ReactNode;
  deck: Deck;
  guideDeck: GuideDeck;
}) {
  if (!hasStrategy(deck)) return children;
  return (
    <Tabs.Root className="space-y-4" defaultValue="list">
      <Tabs.List aria-label="Deck view" className="flex gap-5 border-b">
        {['Deck list', 'Strategy'].map((label, i) => (
          <Tabs.Trigger
            className="min-h-11 border-b-2 border-transparent px-2 font-semibold text-muted-foreground hover:text-ring data-[state=active]:border-ring data-[state=active]:text-ring"
            key={label}
            value={i ? 'guide' : 'list'}
          >
            {label}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      <Tabs.Content className="data-[state=inactive]:hidden" forceMount value="list">
        {children}
      </Tabs.Content>
      <Tabs.Content
        className="mx-auto max-w-3xl rounded-2xl border bg-card p-4 sm:p-7"
        value="guide"
      >
        {deck.owner && (
          <a
            className="mc-action mb-3"
            href={`/build?deck=${encodeURIComponent(deck.id)}&strategy=1`}
          >
            <Pencil aria-hidden className="size-4" /> Edit strategy
          </a>
        )}
        <StrategyGuide deck={guideDeck} guide={deck} />
      </Tabs.Content>
    </Tabs.Root>
  );
}

export default function DeckView({
  collection,
  deck,
  onVisibility,
}: {
  collection: string[];
  deck: Deck;
  onVisibility?: ComponentProps<typeof DeckToolbar>['onVisibility'];
}) {
  return (
    <div className="space-y-5">
      <DeckToolbar
        editable={!!deck.contents}
        id={deck.id}
        isPublic={deck.isPublic}
        lists={
          deck.contents
            ? {
                aspects: deck.aspects,
                cards: deck.contents.cards,
                hero: deck.contents.hero.name,
                sideboard: deck.contents.sideboard,
              }
            : undefined
        }
        onVisibility={onVisibility}
        owner={deck.owner}
      />
      {deck.contents ? (
        <DeckContents collection={collection} contents={deck.contents} deck={deck} />
      ) : (
        <ErrorAlert title="This deck’s identity or card list is unavailable." />
      )}
    </div>
  );
}
