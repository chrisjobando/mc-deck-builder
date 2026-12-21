import { ArrowRight } from 'lucide-react';
import { useMemo } from 'react';

import OpeningHand from '@/components/builder/OpeningHand';
import CardTile from '@/components/cards/CardTile';
import {
  CARD_MENTION,
  hasStrategy,
  PLAN_STAGES,
  strategyOdds,
  substitutionStatus,
} from '@/lib/deckStrategy';
import { percentage } from '@/lib/openingHand';

import type { ReactNode } from 'react';

import type { Guide, GuideDeck } from '@/lib/deckStrategy';

export function CardReference({
  deck,
  id,
  label,
  replacement,
}: {
  deck: GuideDeck;
  id: string;
  label?: string;
  replacement?: boolean;
}) {
  const card = deck.cardLookup.get(id);
  if (!card) return <span className="text-destructive">{label ?? id} (unavailable)</span>;
  const missing =
    !replacement &&
    card.heroId !== deck.hero?.id &&
    !deck.deck.some((entry) => card.allIds.includes(entry.cardId));
  return (
    <CardTile
      card={card}
      className="inline w-auto rounded-sm font-semibold text-ring underline decoration-ring/40 underline-offset-2 hover:decoration-ring"
      inline
    >
      {card.name}
      {missing && <span className="text-sm text-destructive"> (not in deck)</span>}
    </CardTile>
  );
}

export function HandOdds({
  deck,
  ids,
  mode,
}: {
  deck: GuideDeck;
  ids: string[];
  mode: 'all' | 'any';
}) {
  const chance = useMemo(() => strategyOdds(deck, ids, mode), [deck, ids, mode]);
  return (
    <span className="block text-sm text-muted-foreground">
      {chance === null ? (
        'Opening odds unavailable'
      ) : (
        <>
          <strong className="text-foreground tabular-nums">{percentage(chance)}</strong>
          {mode === 'any' ? ' to open with at least one priority' : ' to open with all combo cards'}
        </>
      )}
    </span>
  );
}

export default function StrategyGuide({ deck, guide }: { deck: GuideDeck; guide: Guide }) {
  const { description, strategy } = guide;
  const { archetypes, combos, mulligan, multiplayer, priorities, substitutions } = strategy;
  const plan = PLAN_STAGES.filter(([stage]) => strategy[stage].trim());
  if (!hasStrategy(guide))
    return <p className="text-muted-foreground">Add a section to preview your strategy.</p>;
  const priorityNames = priorities.flatMap((id) => {
    const card = deck.cardLookup.get(id);
    return card && deck.pile?.includes(card) ? [card.name] : [];
  });
  const references = (ids: string[]) =>
    ids.map((id) => <CardReference deck={deck} id={id} key={id} />);
  return (
    <article className="divide-y [overflow-wrap:anywhere] [&>section]:space-y-3 [&>section]:py-5 [&>section:first-child]:pt-0 [&>section:last-child]:pb-0 [&_h2]:text-xl [&_h2]:font-semibold">
      {(!!description?.trim() || archetypes.length > 0) && (
        <section>
          <h2>Overview</h2>
          {archetypes.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {archetypes.map((tag) => (
                <span className="mc-badge" key={tag}>
                  {tag}
                </span>
              ))}
            </div>
          )}
          <StrategyText deck={deck} text={description ?? ''} />
        </section>
      )}
      {(!!mulligan.trim() || priorities.length > 0) && (
        <section>
          <h2>Mulligan guide</h2>
          {priorities.length > 0 && (
            <>
              <div className="flex flex-wrap gap-x-4 gap-y-2">{references(priorities)}</div>
              <HandOdds deck={deck} ids={priorities} mode="any" />
            </>
          )}
          <StrategyText deck={deck} text={mulligan} />
          <div className="max-w-xs">
            <OpeningHand pile={deck.pile} priorities={priorityNames} size={deck.handSize} />
          </div>
        </section>
      )}
      {plan.length > 0 && (
        <section>
          <h2>Game plan</h2>
          {plan.map(([stage, title]) => (
            <div key={stage}>
              <h3 className="mb-1 font-semibold">{title}</h3>
              <StrategyText deck={deck} text={strategy[stage]} />
            </div>
          ))}
        </section>
      )}
      {combos.length > 0 && (
        <section>
          <h2>Key combos</h2>
          {combos.map(({ cards, note }, i) => (
            <div className="space-y-2" key={i}>
              <div className="flex flex-wrap items-baseline gap-2">
                {references(cards).map((ref, index) => (
                  <span key={cards[index]}>
                    {index > 0 && <span className="mr-2 text-muted-foreground">+</span>}
                    {ref}
                  </span>
                ))}
              </div>
              <HandOdds deck={deck} ids={cards} mode="all" />
              <StrategyText deck={deck} text={note} />
            </div>
          ))}
        </section>
      )}
      {substitutions.length > 0 && (
        <section>
          <h2>Substitutions</h2>
          <p className="text-sm text-muted-foreground">
            Each suggestion replaces one copy, independently of the others.
          </p>
          {substitutions.map(({ from, to, note }, i) => (
            <div className="space-y-2" key={i}>
              <div className="flex flex-wrap items-center gap-2">
                <CardReference deck={deck} id={from} />
                <ArrowRight aria-label="replace with" className="size-4" />
                <CardReference deck={deck} id={to} replacement />
              </div>
              <SwapStatus deck={deck} from={from} to={to} />
              <StrategyText deck={deck} text={note} />
            </div>
          ))}
        </section>
      )}
      {!!multiplayer.trim() && (
        <section>
          <h2>Multiplayer</h2>
          <StrategyText deck={deck} text={multiplayer} />
        </section>
      )}
    </article>
  );
}

export function StrategyText({ deck, text }: { deck: GuideDeck; text: string }) {
  if (!text.trim()) return null;
  function mentions(part: string) {
    const nodes: ReactNode[] = [];
    let offset = 0;
    for (const match of part.matchAll(CARD_MENTION)) {
      nodes.push(
        part.slice(offset, match.index),
        <CardReference deck={deck} id={match[2]} key={match.index} label={match[1]} />
      );
      offset = match.index + match[0].length;
    }
    return [...nodes, part.slice(offset)];
  }
  return (
    <p className="whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]">
      {text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).map((part, i) => {
        if (i % 2 === 0) return mentions(part);
        return part.startsWith('**') ? (
          <strong key={i}>{mentions(part.slice(2, -2))}</strong>
        ) : (
          <em key={i}>{mentions(part.slice(1, -1))}</em>
        );
      })}
    </p>
  );
}

export function SwapStatus({
  deck,
  from,
  status: preview,
  to,
}: {
  deck: GuideDeck;
  from: string;
  status?: ReturnType<typeof substitutionStatus>;
  to: string;
}) {
  const status = useMemo(
    () => preview ?? substitutionStatus(deck, from, to),
    [deck, from, preview, to]
  );
  return (
    <p className="text-sm text-muted-foreground">
      {status.error ? <span className="text-destructive">{status.error}</span> : 'Fits deck rules'}
      {status.owned != null && ` · ${status.owned} owned, ${status.needed} needed`}
    </p>
  );
}
