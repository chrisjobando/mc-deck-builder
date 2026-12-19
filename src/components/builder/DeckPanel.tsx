import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';

import DeckBreakdown from '@/components/builder/DeckBreakdown';
import HeroSets from '@/components/builder/HeroSets';
import CardListItem from '@/components/cards/CardListItem';
import { Progress } from '@/components/ui/progress';
import {
  getMaxCopies,
  isCardLegalForDeck,
  MAX_DECK_SIZE,
  MAX_SIDEBOARD,
  MIN_DECK_SIZE,
} from '@/lib/deckRules';

import type { Draft, Target } from '@/components/builder/useDeckBuilder';
import type { BuilderCard } from '@/lib/builder-data';
import type { ValidationResult } from '@/lib/deckRules';
import type { HeroSet } from '@/lib/heroSets';

export default function DeckPanel({
  cardLookup,
  draft,
  hero,
  onChange,
  saving,
  sets,
  validation,
}: Props) {
  const { totalCards } = validation;
  const sideCount = draft.sideboard.reduce((sum, entry) => sum + entry.quantity, 0);
  const chosenCount = totalCards - sets.signature.count;
  const problems = validation.errors.filter((issue) => issue.code !== 'TOO_FEW_ASPECTS');

  function entries(target: Target) {
    return draft[target].map(({ cardId, quantity }) => {
      const card = cardLookup.get(cardId);
      if (!card)
        return (
          <div className="flex items-center justify-between gap-2 py-2" key={cardId}>
            <span className="break-all">
              Unknown card {cardId} ×{quantity}
            </span>
            <button
              className="ob-button"
              disabled={saving}
              onClick={() => onChange(cardId, -1, target)}
              type="button"
            >
              Remove one
            </button>
          </div>
        );
      return (
        <CardListItem
          card={card}
          count={quantity}
          disabled={saving}
          disableInc={
            quantity >= getMaxCopies(card, hero.id) ||
            (target === 'sideboard' && sideCount >= MAX_SIDEBOARD) ||
            !isCardLegalForDeck(card, { heroId: hero.id, aspects: draft.aspects })
          }
          key={cardId}
          onDec={() => onChange(cardId, -1, target)}
          onInc={() => onChange(cardId, 1, target)}
        />
      );
    });
  }

  return (
    <div className="space-y-3">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-2xl font-semibold tracking-tight">Your deck</h2>
          <span aria-live="polite" className="mc-count" data-deck-total>
            {totalCards} cards
          </span>
        </div>
        <Progress
          aria-label="Progress toward the deck minimum"
          className="mt-3 h-2"
          value={Math.min(100, (totalCards / MIN_DECK_SIZE) * 100)}
        />
        <p className="mt-2 text-sm text-muted-foreground">
          {sets.signature.count} signature + {chosenCount} chosen · {MIN_DECK_SIZE}–{MAX_DECK_SIZE}{' '}
          total
        </p>
      </div>
      {validation.valid && (
        <p className="ob-notice mc-feedback" data-kind="success" role="status">
          <CircleCheck aria-hidden />
          Legal deck
        </p>
      )}
      {problems.length > 0 && (
        <div
          className="ob-notice mc-feedback"
          data-kind={validation.canSave || !draft.aspects.length ? 'info' : 'error'}
          role="status"
        >
          {validation.canSave || !draft.aspects.length ? (
            <Info aria-hidden />
          ) : (
            <CircleAlert aria-hidden />
          )}
          <ul className="space-y-1">
            {problems.map((issue, index) => (
              <li key={index}>{issue.message}</li>
            ))}
          </ul>
        </div>
      )}
      {validation.warnings.length > 0 && (
        <details className="ob-notice mc-feedback block" data-kind="warning">
          <summary className="flex items-center gap-2">
            <TriangleAlert aria-hidden />
            Collection warnings ({validation.warnings.length})
          </summary>
          <ul className="mt-2 space-y-1 font-normal">
            {validation.warnings.map((issue) => (
              <li key={issue.cardId}>{issue.message}</li>
            ))}
          </ul>
        </details>
      )}
      <HeroSets {...sets} />
      <DeckBreakdown cards={draft.cards} kit={sets.signature.cards} lookup={cardLookup} />
      <h3 className="flex items-center justify-between border-t pt-4 text-lg font-semibold">
        Chosen cards{' '}
        <span className="mc-count" data-pile-count="cards">
          {chosenCount}
        </span>
      </h3>
      {draft.cards.length > 0 ? (
        <div className="divide-y divide-border/50" data-pile="cards">
          {entries('cards')}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Use + on a card to add it here.</p>
      )}
      <section className="border-t pt-3" data-pile="sideboard">
        <h3 className="mb-2 flex items-center justify-between text-lg font-semibold">
          Sideboard{' '}
          <span className="mc-count" data-pile-count="sideboard">
            {sideCount} / {MAX_SIDEBOARD}
          </span>
        </h3>
        {draft.sideboard.length ? (
          entries('sideboard')
        ) : (
          <p className="text-sm text-muted-foreground">
            Keep alternatives here without changing your deck size.
          </p>
        )}
      </section>
    </div>
  );
}

type Props = {
  cardLookup: ReadonlyMap<string, BuilderCard>;
  draft: Draft;
  hero: { id: string; name: string };
  onChange: (cardId: string, delta: 1 | -1, target: Target) => void;
  saving: boolean;
  sets: { extras: HeroSet<BuilderCard>[]; signature: HeroSet<BuilderCard> };
  validation: ValidationResult;
};
