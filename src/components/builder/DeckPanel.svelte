<script lang="ts">
  import { Button } from '@chrisjobando/obando-ui/svelte';
  import {
    ArrowDown,
    ArrowUp,
    ChevronDown,
    CircleAlert,
    Info,
    Layers,
    TriangleAlert,
  } from '@lucide/svelte';
  import { untrack } from 'svelte';

  import { deckSwap, highlightChanges } from '@/components/builder/deckAnalysis';
  import DeckBreakdown from '@/components/builder/DeckBreakdown.svelte';
  import DeckTotal from '@/components/builder/DeckTotal.svelte';
  import HeroSets from '@/components/builder/HeroSets.svelte';
  import CardListItem from '@/components/cards/CardListItem.svelte';
  import AnimatedValue from '@/components/ui/AnimatedValue.svelte';
  import Progress from '@/components/ui/Progress.svelte';
  import { isCardLegalForDeck, MAX_DECK_SIZE, MAX_SIDEBOARD, MIN_DECK_SIZE } from '@/lib/deckRules';
  import { groupDeckEntries, typeHeading } from '@/lib/deckStats';
  import { openingHandSize } from '@/lib/openingHand';

  import type { Draft, Target } from '@/components/builder/useDeckBuilder';
  import type { BuilderCard } from '@/lib/builder-data';
  import type { HeroIdentity } from '@/lib/db';
  import type { ValidationResult } from '@/lib/deckRules';
  import type { HeroSet } from '@/lib/heroSets';
  import type { DeckCardEntry } from '@/lib/types';

  type Props = {
    canMove: (card: BuilderCard, from: Target) => boolean;
    cardLookup: ReadonlyMap<string, BuilderCard>;
    copyLimit: (card: BuilderCard, target: Target, transfer?: boolean) => number;
    draft: Draft;
    hero: {
      id: string;
      identities: Pick<HeroIdentity, 'handSize' | 'id' | 'identityType'>[];
      name: string;
    };
    onChange: (cardId: string, delta: 1 | -1, target: Target) => void;
    onMove: (card: BuilderCard, from: Target) => void;
    onStarter?: () => void;
    pile?: BuilderCard[] | null;
    saving: boolean;
    sets: { extras: HeroSet<BuilderCard>[]; signature: HeroSet<BuilderCard> };
    validation: ValidationResult;
  };
  let {
    canMove,
    copyLimit,
    cardLookup,
    draft,
    hero,
    onChange,
    onMove,
    onStarter,
    pile,
    saving,
    sets,
    validation,
  }: Props = $props();
  let { totalCards } = $derived(validation);
  const chosenHeading = { current: null as HTMLHeadingElement | null };
  const sideHeading = { current: null as HTMLHeadingElement | null };
  const feedback = { current: null as HTMLSpanElement | null };
  const previous = { current: untrack(() => draft.cards) };
  const removal = {
    current: null as {
      message: string;
      next: HTMLElement | null;
      row: Element;
      target: Target;
    } | null,
  };
  let sideCount = $derived(draft.sideboard.reduce((sum, entry) => sum + entry.quantity, 0));
  let chosenCount = $derived(totalCards - sets.signature.count);
  let groups = $derived.by(() => groupDeckEntries(draft.cards, cardLookup));
  let blocking = $derived(
    validation.errors.filter(({ code }) => code !== 'TOO_FEW_CARDS' && code !== 'TOO_MANY_CARDS')
  );
  let sizeIssue = $derived(
    validation.errors.find(({ code }) => code === 'TOO_FEW_CARDS' || code === 'TOO_MANY_CARDS')
  );
  let choosing = $derived(
    !chosenCount && !sideCount && blocking.length === 1 && blocking[0].code === 'TOO_FEW_ASPECTS'
  );
  $effect(() => {
    void [cardLookup, draft.cards, draft.sideboard];
    return untrack(() => {
      const before = previous.current;
      previous.current = draft.cards;
      const pending = removal.current;
      removal.current = null;
      if (!feedback.current) return;
      if (pending && !pending.row.isConnected) {
        const heading = pending.target === 'cards' ? chosenHeading : sideHeading;
        (pending.next?.isConnected ? pending.next : heading.current)?.focus();
        feedback.current.textContent = pending.message;
        return;
      }
      if (before === draft.cards) return;
      const swap = deckSwap(before, draft.cards);
      feedback.current.textContent = swap
        ? `Replaced ${cardLookup.get(swap.from)?.name ?? swap.from} with ${cardLookup.get(swap.to)?.name ?? swap.to}.`
        : '';
      if (!swap) return;
      const panel = chosenHeading.current?.closest('[data-deck-panel]');
      const row = panel?.querySelector(
        `[data-pile="cards"] [data-deck-card="${CSS.escape(swap.to)}"]`
      );
      const highlight =
        row?.closest('details:not([open])')?.querySelector('summary') ??
        row?.closest('.mc-deck-entry') ??
        chosenHeading.current;
      if (highlight) return highlightChanges([highlight]);
    });
  });
  function jumpTo(heading: HTMLHeadingElement | null) {
    if (!heading) return;
    const panel = heading.closest('[data-deck-panel]');
    if (!panel) return;
    panel.scrollTop += heading.getBoundingClientRect().top - panel.getBoundingClientRect().top - 8;
    heading.focus({ preventScroll: true });
  }
</script>

{#snippet entries(
  target: Target,
  rows: DeckCardEntry[]
)}{#each rows as { cardId, quantity } (cardId)}
    {const card = $derived(cardLookup.get(cardId))}

    {const remove = (move = false) => {
      if (quantity === 1) {
        const row = document.activeElement?.closest('.mc-deck-entry');
        if (row) {
          const next = row.nextElementSibling ?? row.previousElementSibling;
          const name = card?.name ?? cardId;
          removal.current = {
            row,
            target,
            next: next?.querySelector<HTMLElement>('button:not(:disabled)') ?? null,
            message: move
              ? `Moved ${name} to the ${target === 'cards' ? 'sideboard' : 'deck'}.`
              : `Removed ${name} from the ${target === 'cards' ? 'deck' : 'sideboard'}.`,
          };
        }
      }
      if (move && card) onMove(card, target);
      else onChange(cardId, -1, target);
    }}
    {#if !card}{#key cardId}<div class="mc-deck-entry flex items-center justify-between gap-2 py-2">
          <span class="break-all">
            Unknown card {cardId} ×{quantity}
          </span>
          <Button disabled={saving} onclick={() => remove()}>Remove one</Button>
        </div>{/key}{:else}
      {const max = $derived(copyLimit(card, target))}

      {const legal = $derived(
        !card.heroId &&
          !card.setType &&
          isCardLegalForDeck(card, { heroId: hero.id, aspects: draft.aspects })
      )}
      {#key cardId}<CardListItem
          {card}
          class="mc-deck-entry"
          count={quantity}
          disabled={saving}
          disableInc={quantity >= max ||
            (target === 'sideboard' && sideCount >= MAX_SIDEBOARD) ||
            !legal}
          move={{
            disabled: !legal || !canMove(card, target),
            onClick: () => remove(true),
            to: target === 'cards' ? 'sideboard' : 'deck',
          }}
          onDec={() => remove()}
          onInc={() => onChange(cardId, 1, target)}
          resources={card}
        ></CardListItem>{/key}{/if}{/each}{/snippet}
<div class="[&>.ob-notice]:mb-3">
  <span
    class="sr-only"
    {@attach (node) => {
      feedback.current = node;
      return () => {
        feedback.current = null;
      };
    }}
    role="status"
  ></span>
  <div class="pb-3">
    <div class="flex items-center justify-between gap-2">
      <h2 class="text-xl font-semibold tracking-tight">Your deck</h2>
      <DeckTotal {validation}></DeckTotal>
    </div>
    <Progress
      aria-label="Deck size"
      aria-valuetext={`${totalCards} cards, minimum ${MIN_DECK_SIZE}, maximum ${MAX_DECK_SIZE}`}
      class="mt-2"
      value={Math.min(100, (totalCards / MAX_DECK_SIZE) * 100)}
    />
  </div>
  {#if blocking.length > 0}<div
      class="ob-notice mc-feedback"
      data-kind={choosing ? 'info' : 'error'}
      role="status"
    >
      {#if choosing}<Info aria-hidden="true"></Info>{:else}<CircleAlert aria-hidden="true"
        ></CircleAlert>{/if}
      <ul class="space-y-1">
        {#each blocking as issue, index (index)}<li>{issue.message}</li>{/each}
      </ul>
    </div>{/if}
  {#if sizeIssue && !choosing}<p
      class="ob-notice mc-feedback"
      data-kind={totalCards > MAX_DECK_SIZE ? 'error' : 'info'}
      role="status"
    >
      <Info aria-hidden="true"></Info>
      <span>
        {sizeIssue.message}
        {#if validation.canSave && draft.name.trim()}
          You can save this draft.{/if}
      </span>
    </p>{/if}
  {#if validation.warnings.length > 0}<details
      class="ob-notice mc-feedback block"
      data-kind="warning"
    >
      <summary class="flex items-center gap-2">
        <TriangleAlert aria-hidden="true"></TriangleAlert>
        Collection warnings ({validation.warnings.length})
      </summary>
      <ul class="mt-2 space-y-1 font-normal">
        {#each validation.warnings as issue (issue.cardId)}<li class="[overflow-wrap:anywhere]">
            {issue.message}
          </li>{/each}
      </ul>
    </details>{/if}
  <HeroSets {...sets}></HeroSets>
  <div class="flex flex-wrap items-center justify-between gap-x-2 border-t">
    <h3
      class="flex items-center gap-2 text-base font-semibold"
      {@attach (node) => {
        chosenHeading.current = node;
        return () => {
          chosenHeading.current = null;
        };
      }}
      tabindex="-1"
    >
      Chosen cards
      <AnimatedValue
        class="text-sm font-medium text-muted-foreground tabular-nums"
        data-pile-count="cards"
        value={chosenCount}
      />
    </h3>
    <button
      class="mc-action gap-1 text-xs"
      onclick={() => jumpTo(sideHeading.current)}
      type="button"
    >
      <ArrowDown aria-hidden="true" class="size-3.5"></ArrowDown>
      <span>Sideboard (<AnimatedValue value={sideCount} />/{MAX_SIDEBOARD})</span>
    </button>
  </div>
  {#if draft.cards.length > 0}<div class="divide-y" data-pile="cards">
      {#each groups as group (group.type)}<details class="mc-disclosure" open>
          <summary>
            <span class="flex-1">{typeHeading(group.type, group.count)}</span>
            <span class="text-sm tabular-nums">{group.count}</span>
            <ChevronDown aria-hidden="true" class="size-4"></ChevronDown>
          </summary>
          <div class="divide-y divide-border/50">{@render entries('cards', group.entries)}</div>
        </details>{/each}
    </div>{:else}<div class="space-y-2 pb-3">
      <p class="text-sm text-muted-foreground">Use + in the card pool to add a card here.</p>
      {#if onStarter}<Button
          class="w-full"
          variant="secondary"
          disabled={saving}
          onclick={onStarter}
        >
          <Layers aria-hidden="true" class="size-4 shrink-0"></Layers>
          <span>Use {hero.name}’s starter deck</span>
        </Button>{/if}
    </div>{/if}
  <section class="border-t" data-pile="sideboard">
    <div class="flex flex-wrap items-center justify-between gap-x-2">
      <h3
        class="flex items-center gap-2 text-base font-semibold"
        {@attach (node) => {
          sideHeading.current = node;
          return () => {
            sideHeading.current = null;
          };
        }}
        tabindex="-1"
      >
        Sideboard
        <span
          aria-live="polite"
          class="text-sm font-medium text-muted-foreground tabular-nums"
          data-pile-count="sideboard"
        >
          <AnimatedValue value={sideCount} /> / {MAX_SIDEBOARD}
        </span>
      </h3>
      <button
        class="mc-action gap-1 text-xs"
        onclick={() => jumpTo(chosenHeading.current)}
        type="button"
      >
        <ArrowUp aria-hidden="true" class="size-3.5"></ArrowUp>
        Chosen cards
      </button>
    </div>
    {#if draft.sideboard.length}
      <p class="text-sm text-muted-foreground">
        {sideCount >= MAX_SIDEBOARD
          ? 'Sideboard full. Move or remove a card to make room.'
          : 'Not counted toward deck size or statistics.'}
      </p>
      <div class="divide-y divide-border/50">{@render entries('sideboard', draft.sideboard)}</div>
    {:else}<p class="text-sm text-muted-foreground">
        Keep alternatives here without changing your deck size.
      </p>{/if}
  </section>
  <div class="border-t">
    <DeckBreakdown
      cards={draft.cards}
      handSize={openingHandSize(hero.identities)}
      kit={sets.signature.cards}
      lookup={cardLookup}
      {pile}
    />
  </div>
</div>
