<script lang="ts">
  import { Accordion, Dialog } from '@chrisjobando/obando-ui/svelte';
  import { ArrowLeftRight } from '@lucide/svelte';

  import { getDeckStats } from '@/components/builder/deckAnalysis';
  import DeckStatistics from '@/components/builder/DeckStatistics.svelte';
  import AlterEgoPreload from '@/components/cards/AlterEgoPreload.svelte';
  import AspectChip from '@/components/cards/AspectChip.svelte';
  import HeroHeaderStrip from '@/components/cards/HeroHeaderStrip.svelte';
  import CardArtRow from '@/components/decks/CardArtRow.svelte';
  import DeckCollection from '@/components/decks/DeckCollection.svelte';
  import DeckTabs from '@/components/decks/DeckTabs.svelte';
  import { dialogInteractions } from '@/components/ui/dialogInteractions';
  import { createDeckCatalog } from '@/lib/deckInput';
  import { deckOwnership } from '@/lib/deckLibrary';
  import { consolidateCards, validateDeck } from '@/lib/deckRules';
  import { deckHighlights, groupDeckEntries, typeHeading } from '@/lib/deckStats';
  import { primaryHeroImage } from '@/lib/heroForms';
  import { groupHeroCopies, groupHeroSets } from '@/lib/heroSets';
  import { openingHandSize } from '@/lib/openingHand';

  import type { loadDeckView } from '@/lib/builder-data';
  import type { GuideDeck } from '@/lib/deckStrategy';
  import type { DeckJson } from '@/lib/types';
  type Deck = NonNullable<Awaited<ReturnType<typeof loadDeckView>>>;
  let {
    collection,
    contents,
    deck,
  }: { collection: string[]; contents: NonNullable<Deck['contents']>; deck: Deck } = $props();
  let identity = $state(false);
  const hero = $derived(contents.hero);
  const pool = $derived(contents.pool);
  const catalog = $derived(createDeckCatalog(pool, [hero]));
  const cardLookup = $derived(catalog.cardLookup);
  const cards = $derived(consolidateCards(contents.cards, cardLookup));
  const sideboard = $derived(consolidateCards(contents.sideboard, cardLookup));
  const ownedPacks = $derived(new Set(collection));
  const ownership = $derived(deckOwnership(hero, [...cards, ...sideboard], cardLookup, ownedPacks));
  const sets = $derived(groupHeroSets(pool, hero.id));
  const signature = $derived(sets.signature);
  const stats = $derived(getDeckStats(cards, cardLookup, signature.cards));
  const guideDeck: GuideDeck = $derived({
    aspects: deck.aspects,
    cardLookup,
    deck: cards,
    hero,
    heroCardCount: signature.count,
    sideboard,
    handSize: openingHandSize(hero.identities),
    ownedPacks: ownedPacks.size ? ownedPacks : undefined,
    pile: stats?.pile ?? null,
  });
  const validation = $derived(validateDeck(guideDeck));
  const highlights = $derived(deckHighlights(cards, cardLookup));
  const image = $derived(primaryHeroImage(hero.identities));
</script>

{#snippet rows(entries: DeckJson, countLabel: 'deck' | 'sideboard' = 'deck')}
  {#each entries as { cardId, quantity } (cardId)}
    {const card = $derived(cardLookup.get(cardId))}
    {#if card}<CardArtRow {card} count={quantity} {countLabel} />{:else}<p
        class="break-all p-3 text-destructive"
      >
        Unknown card {cardId} ×{quantity}
      </p>{/if}
  {/each}
{/snippet}
<AlterEgoPreload identities={hero.identities} />
<header class="ob-surface mc-panel grid items-center gap-5 p-5 sm:p-8 md:grid-cols-2">
  <div class="min-w-0 space-y-3">
    <div class="flex flex-wrap items-center gap-2">
      <span class="font-semibold text-ring">
        {hero.name}
      </span>{#each deck.aspects as aspect (aspect)}<AspectChip
          {aspect}
        />{/each}{#each deck.strategy.archetypes as tag (tag)}<span class="mc-badge">
          {tag}
        </span>{/each}
    </div>
    <h1
      class="text-3xl font-bold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-4xl lg:text-5xl"
    >
      {deck.name}
    </h1>
    <p class="text-sm text-muted-foreground [overflow-wrap:anywhere]">
      By {deck.author} · Updated {deck.updated}
    </p>
    <p class="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold tabular-nums">
      <span>{validation.totalCards} cards</span>{#if stats && stats.averageCost !== null}<span>
          Avg. cost {stats.averageCost.toFixed(1)}
        </span>{/if}<span
        class={validation.valid ? 'text-(--ob-success)' : 'text-muted-foreground'}
      >
        {validation.valid ? 'Legal deck' : validation.canSave ? 'Draft' : 'Needs edits'}
      </span>
    </p>
    <DeckCollection name={deck.name} {ownership} />
  </div>
  <button
    aria-label={`View ${hero.name} identity`}
    aria-haspopup="dialog"
    class="group mx-auto w-full max-w-lg rounded-lg"
    disabled={!hero.identities.length}
    onclick={() => (identity = true)}
    type="button"
  >
    <span aria-hidden="true" class="relative block aspect-[2/1]">
      {#each highlights as card, index (card.id)}
        {const offset = $derived((index % 2 ? 1 : -1) * (Math.floor(index / 2) + 1))}
        {#if card.imageUrl}<img
            alt=""
            class="absolute top-1/2 w-[25%] -translate-x-1/2 -translate-y-1/2 rounded-[6%] bg-muted shadow-lg ring-1 ring-input"
            height="7"
            onerror={(event) => ((event.currentTarget as HTMLImageElement).hidden = true)}
            src={card.imageUrl}
            style:left={`${50 + offset * 11}%`}
            style:rotate={`${offset * 7}deg`}
            style:z-index={4 - Math.abs(offset)}
            width="5"
          />{/if}
      {/each}
      {#if image}<img
          alt=""
          class="absolute top-1/2 left-1/2 z-10 w-[32%] -translate-x-1/2 -translate-y-1/2 rounded-[6%] bg-muted shadow-xl ring-1 ring-input"
          height="7"
          onerror={(event) => ((event.currentTarget as HTMLImageElement).hidden = true)}
          src={image}
          width="5"
        />{/if}
    </span>
    <span
      class="inline-flex items-center gap-1.5 text-sm font-semibold text-ring group-hover:underline"
    >
      <ArrowLeftRight aria-hidden="true" class="size-4" /> View identity
    </span>
  </button>
</header>
<Dialog bind:open={identity} title={`${hero.name} identity`}>
  <div class="mc-wide-dialog" {@attach dialogInteractions}>
    <HeroHeaderStrip detailsOnly {hero} identities={hero.identities} />
  </div>
</Dialog>
{#if validation.errors.length}<ul
    class="ob-notice bg-card text-sm"
    data-kind={validation.canSave ? 'info' : 'error'}
  >
    {#each validation.errors as { message }, index (index)}<li>{message}</li>{/each}
  </ul>{/if}
<DeckTabs {deck} {guideDeck}>
  <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
    <aside
      class="ob-surface min-w-0 px-4 py-2 lg:sticky lg:top-20 lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto"
    >
      <DeckStatistics expandOnDesktop handSize={guideDeck.handSize} {stats} />
    </aside>
    <div class="@container min-w-0 space-y-5 lg:col-start-1 lg:row-start-1">
      <section class="ob-surface p-0">
        {#snippet summary()}
          {hero.name} signature cards <span class="mc-count">{signature.count}</span>
        {/snippet}
        {#snippet kit()}
          <div class="divide-y border-t">
            {#each groupHeroCopies(signature.cards) as copies (copies[0].id)}<CardArtRow
                card={copies[0]}
                {copies}
                count={copies.length}
              />{/each}
          </div>
        {/snippet}
        <Accordion
          items={[
            {
              id: 'signature',
              label: `${hero.name} signature cards ${signature.count}`,
              summary,
              content: kit,
            },
          ]}
        />
      </section>
      {#each groupDeckEntries(cards, cardLookup) as { type, count, entries } (type)}<section
          class="space-y-2"
        >
          <h2 class="flex items-center justify-between text-xl font-semibold tracking-tight">
            {typeHeading(type, count)}
            <span class="text-base text-muted-foreground tabular-nums">{count}</span>
          </h2>
          <div class="ob-surface divide-y overflow-clip p-0">{@render rows(entries)}</div>
        </section>{/each}
      <section class="space-y-2">
        <h2 class="flex items-center justify-between text-xl font-semibold tracking-tight">
          Sideboard <span class="text-base text-muted-foreground tabular-nums">
            {sideboard.reduce((n, c) => n + c.quantity, 0)}
          </span>
        </h2>
        <p class="text-sm text-muted-foreground">Not counted toward deck size or statistics.</p>
        {#if sideboard.length > 0}<div class="ob-surface divide-y overflow-clip p-0">
            {@render rows(sideboard, 'sideboard')}
          </div>{/if}
      </section>
      {#each sets.extras as set (set.name)}<section class="space-y-2">
          <h2 class="text-xl font-semibold">{set.name}</h2>
          <p class="text-sm text-muted-foreground">Separate from the main deck.</p>
          <div class="ob-surface divide-y overflow-clip p-0">
            {#each set.cards as card (card.id)}<CardArtRow
                {card}
                count={card.quantity}
                countLabel="extra set"
              />{/each}
          </div>
        </section>{/each}
    </div>
  </div>
</DeckTabs>
