import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Info,
  Layers,
  TriangleAlert,
} from 'lucide-react';
import { useLayoutEffect, useMemo, useRef } from 'react';

import { deckSwap, highlightChanges } from '@/components/builder/deckAnalysis';
import DeckBreakdown from '@/components/builder/DeckBreakdown';
import HeroSets from '@/components/builder/HeroSets';
import { canMoveCopy } from '@/components/builder/useDeckBuilder';
import CardListItem from '@/components/cards/CardListItem';
import { Progress } from '@/components/ui/progress';
import {
  getMaxCopies,
  isCardLegalForDeck,
  MAX_DECK_SIZE,
  MAX_SIDEBOARD,
  MIN_DECK_SIZE,
} from '@/lib/deckRules';
import { groupDeckEntries, typeHeading } from '@/lib/deckStats';
import { openingHandSize } from '@/lib/openingHand';

import type { Draft, Target } from '@/components/builder/useDeckBuilder';
import type { BuilderCard } from '@/lib/builder-data';
import type { HeroIdentity } from '@/lib/db';
import type { ValidationResult } from '@/lib/deckRules';
import type { HeroSet } from '@/lib/heroSets';
import type { DeckCardEntry } from '@/lib/types';

export default function DeckPanel({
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
}: Props) {
  const { totalCards } = validation;
  const chosenHeading = useRef<HTMLHeadingElement>(null);
  const sideHeading = useRef<HTMLHeadingElement>(null);
  const feedback = useRef<HTMLSpanElement>(null);
  const previous = useRef(draft.cards);
  const removal = useRef<{
    message: string;
    next: HTMLElement | null;
    row: Element;
    target: Target;
  } | null>(null);
  const sideCount = draft.sideboard.reduce((sum, entry) => sum + entry.quantity, 0);
  const chosenCount = totalCards - sets.signature.count;
  const groups = useMemo(
    () => groupDeckEntries(draft.cards, cardLookup),
    [draft.cards, cardLookup]
  );
  const blocking = validation.errors.filter(
    ({ code }) => code !== 'TOO_FEW_CARDS' && code !== 'TOO_MANY_CARDS'
  );
  const sizeIssue = validation.errors.find(
    ({ code }) => code === 'TOO_FEW_CARDS' || code === 'TOO_MANY_CARDS'
  );
  const choosing =
    !chosenCount && !sideCount && blocking.length === 1 && blocking[0].code === 'TOO_FEW_ASPECTS';

  useLayoutEffect(() => {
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
  }, [cardLookup, draft.cards, draft.sideboard]);

  function jumpTo(heading: HTMLHeadingElement | null) {
    if (!heading) return;
    const panel = heading.closest('[data-deck-panel]');
    if (!panel) return;
    panel.scrollTop += heading.getBoundingClientRect().top - panel.getBoundingClientRect().top - 8;
    heading.focus({ preventScroll: true });
  }

  function entries(target: Target, rows: DeckCardEntry[]) {
    return rows.map(({ cardId, quantity }) => {
      const card = cardLookup.get(cardId);
      function remove(move = false) {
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
      }
      if (!card)
        return (
          <div className="mc-deck-entry flex items-center justify-between gap-2 py-2" key={cardId}>
            <span className="break-all">
              Unknown card {cardId} ×{quantity}
            </span>
            <button className="ob-button" disabled={saving} onClick={() => remove()} type="button">
              Remove one
            </button>
          </div>
        );
      const max = getMaxCopies(card, hero.id);
      const legal =
        !card.heroId &&
        !card.setType &&
        isCardLegalForDeck(card, { heroId: hero.id, aspects: draft.aspects });
      return (
        <CardListItem
          card={card}
          className="mc-deck-entry"
          count={quantity}
          disabled={saving}
          disableInc={
            quantity >= max || (target === 'sideboard' && sideCount >= MAX_SIDEBOARD) || !legal
          }
          key={cardId}
          move={{
            disabled: !legal || !canMoveCopy(draft, cardId, target, max),
            onClick: () => remove(true),
            to: target === 'cards' ? 'sideboard' : 'deck',
          }}
          onDec={() => remove()}
          onInc={() => onChange(cardId, 1, target)}
          resources={card}
        />
      );
    });
  }

  return (
    <div className="[&>.ob-notice]:mb-3">
      <span className="sr-only" ref={feedback} role="status" />
      <div className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-semibold tracking-tight">Your deck</h2>
          <DeckTotal validation={validation} />
        </div>
        <Progress
          aria-label="Deck size"
          aria-valuetext={`${totalCards} cards, minimum ${MIN_DECK_SIZE}, maximum ${MAX_DECK_SIZE}`}
          className="mt-2"
          value={Math.min(100, (totalCards / MAX_DECK_SIZE) * 100)}
        />
      </div>
      {blocking.length > 0 && (
        <div
          className="ob-notice mc-feedback"
          data-kind={choosing ? 'info' : 'error'}
          role="status"
        >
          {choosing ? <Info aria-hidden /> : <CircleAlert aria-hidden />}
          <ul className="space-y-1">
            {blocking.map((issue, index) => (
              <li key={index}>{issue.message}</li>
            ))}
          </ul>
        </div>
      )}
      {sizeIssue && !choosing && (
        <p
          className="ob-notice mc-feedback"
          data-kind={totalCards > MAX_DECK_SIZE ? 'error' : 'info'}
          role="status"
        >
          <Info aria-hidden />
          <span>
            {sizeIssue.message}
            {validation.canSave && draft.name.trim() && ' You can save this draft.'}
          </span>
        </p>
      )}
      {validation.warnings.length > 0 && (
        <details className="ob-notice mc-feedback block" data-kind="warning">
          <summary className="flex items-center gap-2">
            <TriangleAlert aria-hidden />
            Collection warnings ({validation.warnings.length})
          </summary>
          <ul className="mt-2 space-y-1 font-normal">
            {validation.warnings.map((issue) => (
              <li className="[overflow-wrap:anywhere]" key={issue.cardId}>
                {issue.message}
              </li>
            ))}
          </ul>
        </details>
      )}
      <HeroSets {...sets} />
      <DeckBreakdown
        cards={draft.cards}
        handSize={openingHandSize(hero.identities)}
        kit={sets.signature.cards}
        lookup={cardLookup}
        pile={pile}
      />
      <div className="flex flex-wrap items-center justify-between gap-x-2 border-t">
        <h3
          className="flex items-center gap-2 text-base font-semibold"
          ref={chosenHeading}
          tabIndex={-1}
        >
          Chosen cards
          <span
            className="text-sm font-medium text-muted-foreground tabular-nums"
            data-pile-count="cards"
          >
            {chosenCount}
          </span>
        </h3>
        <button
          className="mc-action gap-1 text-xs"
          onClick={() => jumpTo(sideHeading.current)}
          type="button"
        >
          <ArrowDown aria-hidden className="size-3.5" />
          Sideboard ({sideCount}/{MAX_SIDEBOARD})
        </button>
      </div>
      {draft.cards.length > 0 ? (
        <div className="divide-y" data-pile="cards">
          {groups.map((group) => (
            <details className="mc-disclosure" key={group.type} open>
              <summary>
                <span className="flex-1">{typeHeading(group.type, group.count)}</span>
                <span className="text-sm tabular-nums">{group.count}</span>
                <ChevronDown aria-hidden className="size-4" />
              </summary>
              <div className="divide-y divide-border/50">{entries('cards', group.entries)}</div>
            </details>
          ))}
        </div>
      ) : (
        <div className="space-y-2 pb-3">
          <p className="text-sm text-muted-foreground">
            Use + in the card pool to add a card here.
          </p>
          {onStarter && (
            <button
              className="ob-button w-full"
              data-variant="secondary"
              disabled={saving}
              onClick={onStarter}
              type="button"
            >
              <Layers aria-hidden className="size-4 shrink-0" />
              <span>Use {hero.name}’s starter deck</span>
            </button>
          )}
        </div>
      )}
      <section className="border-t" data-pile="sideboard">
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <h3
            className="flex items-center gap-2 text-base font-semibold"
            ref={sideHeading}
            tabIndex={-1}
          >
            Sideboard
            <span
              aria-live="polite"
              className="text-sm font-medium text-muted-foreground tabular-nums"
              data-pile-count="sideboard"
            >
              {sideCount} / {MAX_SIDEBOARD}
            </span>
          </h3>
          <button
            className="mc-action gap-1 text-xs"
            onClick={() => jumpTo(chosenHeading.current)}
            type="button"
          >
            <ArrowUp aria-hidden className="size-3.5" />
            Chosen cards
          </button>
        </div>
        {draft.sideboard.length ? (
          <>
            <p className="text-sm text-muted-foreground">
              {sideCount >= MAX_SIDEBOARD
                ? 'Sideboard full. Move or remove a card to make room.'
                : 'Not counted toward deck size or statistics.'}
            </p>
            <div className="divide-y divide-border/50">{entries('sideboard', draft.sideboard)}</div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            Keep alternatives here without changing your deck size.
          </p>
        )}
      </section>
    </div>
  );
}

export function DeckTotal({ validation }: { validation: ValidationResult }) {
  return (
    <span
      aria-atomic="true"
      aria-live="polite"
      className="flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap tabular-nums"
      data-deck-total
      title={`${MIN_DECK_SIZE}–${MAX_DECK_SIZE} cards`}
    >
      {validation.totalCards} / {MAX_DECK_SIZE}
      <span className="sr-only"> cards, minimum {MIN_DECK_SIZE}</span>
      {validation.valid && (
        <span title="Legal deck">
          <CircleCheck aria-hidden className="size-4 text-(--ob-success)" />
          <span className="sr-only">Legal deck</span>
        </span>
      )}
    </span>
  );
}

type Props = {
  cardLookup: ReadonlyMap<string, BuilderCard>;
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
