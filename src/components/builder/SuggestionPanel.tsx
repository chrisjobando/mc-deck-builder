import { ChevronDown } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

import { createSuggestionPlan } from '@/components/builder/suggestionPlan';
import AspectChip from '@/components/cards/AspectChip';
import CardTile from '@/components/cards/CardTile';
import { Button } from '@/components/ui/button';
import { displayAspect, formatCost, formatType } from '@/lib/cardFormatting';
import { isRecord } from '@/lib/deckInput';
import { MAX_DECK_SIZE } from '@/lib/deckRules';

import type { SuggestionPlan } from '@/components/builder/suggestionPlan';
import type { SuggestionsProps } from '@/components/builder/Suggestions';
import type { BuilderCard } from '@/lib/builder-data';
import type { Feedback } from '@/lib/recommendationContext';
import type { TeamSwap } from '@/lib/teamOptimizer';

function CardName({ card }: { card: BuilderCard }) {
  return (
    <CardTile
      card={card}
      className="inline w-auto font-semibold text-ring underline underline-offset-2"
      inline
    >
      {card.name}
    </CardTile>
  );
}

type Preview = { id?: string; stamp: string };

export default function SuggestionPanel({
  data,
  disabled,
  me,
  modules,
  onChange,
  onReserve,
  pool,
  products,
  seats,
  viewerId,
  villain,
}: SuggestionsProps) {
  const team = !!onReserve;
  const key = `mc:suggestions:${viewerId}`;
  const [feedback, setFeedback] = useState(() => loadFeedback(key));
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [showTeam, setShowTeam] = useState(team);
  const [scenario, setScenario] = useState(villain);
  const [source, setFrom] = useState('');
  const [preview, setPreview] = useState<Preview>();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const selected = team ? villain : scenario;
  const plan = useMemo(
    () =>
      createSuggestionPlan({
        data,
        me,
        modules,
        pool,
        products,
        seats,
        team,
        villain: selected,
      }),
    [data, me, modules, pool, products, seats, team, selected]
  );
  const { current, mine, name, own, stamp } = plan;
  const from =
    mine.cards.some(({ cardId }) => cardId === source) && !mine.reserved.includes(source)
      ? source
      : '';
  const options = useMemo(
    () => (showTeam ? [] : plan.options(from, feedback, dismissed)),
    [showTeam, plan, from, feedback, dismissed]
  );
  const pick = options.find(({ card }) => card.id === preview?.id);
  const next =
    preview && preview.stamp === stamp ? (preview.id ? pick?.next : plan.proposed) : null;
  const blocked = disabled || pending;
  const scenarioName = data.villains.find(({ code }) => code === selected)?.name;

  function review(change?: Preview) {
    setMessage('');
    setError('');
    setPreview(change);
    requestAnimationFrame(() => heading.current?.focus());
  }

  function remember(id?: string, delta = 0) {
    const updated = id
      ? { ...feedback, [id]: Math.max(-2, Math.min(2, (feedback[id] ?? 0) + delta)) }
      : {};
    setFeedback(updated);
    try {
      if (id) localStorage.setItem(key, JSON.stringify(updated));
      else localStorage.removeItem(key);
    } catch {
      setError('This browser can’t save your suggestion preferences.');
    }
  }

  function approve() {
    if (blocked || !next) return;
    onChange(next);
    review();
    if (pick) {
      remember(pick.card.id, 1);
      setMessage(
        from ? `Replaced one ${name(from)} with ${pick.card.name}.` : `Added one ${pick.card.name}.`
      );
      setFrom('');
    } else {
      setMessage('Applied your swaps. Teammates’ decks haven’t changed.');
    }
  }

  async function reserve(id: string) {
    if (!onReserve || blocked) return;
    setPending(true);
    setError('');
    setMessage('');
    try {
      const remove = mine.reserved.includes(id);
      await onReserve(
        remove ? mine.reserved.filter((card) => card !== id) : [...mine.reserved, id]
      );
      setMessage(`${name(id)} ${remove ? 'unprotected' : 'protected'}.`);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Couldn’t update protected cards. Try again.'
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {team && !preview && (
        <div
          aria-label="Suggestions view"
          className="mc-segments grid grid-cols-2 [&>button]:min-h-11 [&>button]:px-1"
          role="group"
        >
          <button aria-pressed={showTeam} onClick={() => setShowTeam(true)} type="button">
            Team plan{plan.conflicts.length > 0 && ` (${plan.conflicts.length})`}
          </button>
          <button aria-pressed={!showTeam} onClick={() => setShowTeam(false)} type="button">
            My suggestions
          </button>
        </div>
      )}
      {error && (
        <p className="ob-notice text-sm" data-kind="error" role="alert">
          {error}
        </p>
      )}
      <p className="text-sm empty:hidden" role="status">
        {pending ? 'Updating protected cards…' : message}
      </p>
      <div
        className="min-h-0 space-y-3 overflow-y-auto overscroll-contain px-1.5 pb-2 text-sm [overflow-wrap:anywhere]"
        key={preview ? 'preview' : showTeam ? 'team' : 'personal'}
      >
        <h3 className="text-base font-semibold" ref={heading} tabIndex={-1}>
          {preview
            ? 'Review your changes'
            : showTeam
              ? 'Shared copies'
              : `Your deck · ${current.totalCards} cards`}
        </h3>
        {preview ? (
          !next ? (
            <p className="ob-notice" data-kind="warning" role="alert">
              The deck or team changed. Go back and review a new suggestion.
            </p>
          ) : (
            <>
              {pick ? (
                <p>
                  {from ? `Replace one ${name(from)} with ` : 'Add one '}
                  <CardName card={pick.card} />.
                </p>
              ) : (
                <Swaps plan={plan} swaps={own} />
              )}
              <p className="text-muted-foreground">
                {current.totalCards} → {current.totalCards + (pick && !from ? 1 : 0)} cards ·
                Sideboard unchanged
              </p>
            </>
          )
        ) : (
          <>
            {team ? (
              scenarioName && <p>Scenario: {scenarioName}</p>
            ) : (
              <label className="ob-field">
                <span className="font-semibold">Scenario</span>
                <select
                  className="ob-control"
                  onChange={(event) => setScenario(event.target.value || null)}
                  value={selected ?? ''}
                >
                  <option value="">Any villain</option>
                  {data.villains.map(({ code, name }) => (
                    <option key={code} value={code}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!!plan.insights.length && (
              <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                {plan.insights.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            )}
            {showTeam ? (
              <TeamPlan blocked={blocked} onReserve={reserve} plan={plan} />
            ) : (
              <>
                <p className="text-muted-foreground">Estimated card roles: {plan.coverage}</p>
                <label className="ob-field">
                  <span className="font-semibold">Main deck change</span>
                  <select
                    className="ob-control"
                    onChange={(e) => setFrom(e.target.value)}
                    value={from}
                  >
                    <option value="">Add one card</option>
                    <optgroup label="Replace one copy">
                      {plan.byName(mine).map(({ cardId }) => (
                        <option
                          disabled={mine.reserved.includes(cardId)}
                          key={cardId}
                          value={cardId}
                        >
                          Replace {name(cardId)}
                          {mine.reserved.includes(cardId) ? ' (protected)' : ''}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </label>
                {!options.length && (
                  <p role="status">
                    {!from && current.totalCards >= MAX_DECK_SIZE
                      ? 'Your deck is full. Choose a card to replace.'
                      : (current.errors.find(({ code }) => code !== 'TOO_FEW_CARDS')?.message ??
                        'No matching cards available. Try another change or check your collection.')}
                  </p>
                )}
                <SuggestionRows
                  blocked={blocked}
                  dismiss={(id) => {
                    remember(id, -1);
                    setDismissed([...dismissed, id]);
                    setMessage(`Dismissed ${name(id)}.`);
                  }}
                  options={options}
                  preview={(id) => review({ id, stamp })}
                />
                <p className="text-xs text-muted-foreground">
                  Accepting or dismissing a card tunes your suggestions in this browser
                  {team ? ', not the team plan' : ''}.{' '}
                  {!!(dismissed.length || Object.keys(feedback).length) && (
                    <button
                      className="mc-action"
                      onClick={() => {
                        remember();
                        setDismissed([]);
                        setMessage('Reset personal suggestions.');
                      }}
                      type="button"
                    >
                      Reset preferences
                    </button>
                  )}
                </p>
              </>
            )}
          </>
        )}
      </div>
      {preview ? (
        <div className="flex flex-wrap justify-between gap-2 border-t pt-3">
          <Button onClick={() => review()} variant="secondary">
            Back
          </Button>
          <Button disabled={blocked || !next} onClick={approve}>
            {preview.id ? (from ? 'Replace one' : 'Add one') : 'Apply my swaps'}
          </Button>
        </div>
      ) : (
        showTeam &&
        !!own.length && (
          <Button disabled={blocked || !plan.proposed} onClick={() => review({ stamp })}>
            Review my swaps ({own.length})
          </Button>
        )
      )}
    </>
  );
}

function SuggestionRows({
  blocked,
  dismiss,
  options,
  preview,
}: {
  blocked: boolean;
  dismiss: (id: string) => void;
  options: ReturnType<SuggestionPlan['options']>;
  preview: (id: string) => void;
}) {
  return (
    <ol className="divide-y">
      {options.map(({ card, reason }) => (
        <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3" key={card.id}>
          <div className="min-w-0 flex-[1_1_15rem] space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <CardName card={card} />
              <AspectChip aspect={displayAspect(card)} size="xs" />
              <span className="text-xs">
                {formatType(card.type)}
                {card.cost !== null && ` · Cost ${formatCost(card.cost)}`}
              </span>
            </div>
            <p className="text-muted-foreground">{reason}</p>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <button
              aria-label={`Dismiss ${card.name}`}
              className="mc-action"
              disabled={blocked}
              onClick={() => dismiss(card.id)}
              type="button"
            >
              Dismiss
            </button>
            <Button
              aria-label={`Preview ${card.name}`}
              disabled={blocked}
              onClick={() => preview(card.id)}
              variant="secondary"
            >
              Preview
            </Button>
          </div>
        </li>
      ))}
    </ol>
  );
}

function Swaps({ plan, swaps }: { plan: SuggestionPlan; swaps: TeamSwap[] }) {
  return (
    <ul className="divide-y">
      {swaps.map(({ from, reason, to }, index) => (
        <li className="py-2" key={index}>
          {plan.name(from)} → <CardName card={plan.cardLookup.get(to)!} />
          <p className="text-muted-foreground">{reason}</p>
        </li>
      ))}
    </ul>
  );
}

function TeamPlan({
  blocked,
  onReserve,
  plan,
}: {
  blocked: boolean;
  onReserve: (id: string) => void;
  plan: SuggestionPlan;
}) {
  const { conflicts, mine, name, own, proposed, seats, swaps } = plan;
  return (
    <>
      {conflicts.length ? (
        <ul className="space-y-2">
          {conflicts.map(({ cardId, message, resolved }, i) => (
            <li key={`${cardId}:${i}`}>
              {message} <strong>{resolved ? 'Swap proposed' : 'Needs discussion'}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p>No copy or unique conflicts in the main decks.</p>
      )}
      {!!swaps.length && (
        <section>
          <h4 className="font-semibold">Proposed swaps · one copy each</h4>
          {seats.map(({ id, name }) => {
            const group = swaps.filter(({ seatId }) => seatId === id);
            return (
              !!group.length && (
                <div className="mt-3" key={id}>
                  <strong>
                    {name}
                    {id === mine.id && ' · Editing'}
                  </strong>
                  <Swaps plan={plan} swaps={group} />
                </div>
              )
            );
          })}
          {!!own.length && !proposed && (
            <p role="status">
              Your swaps aren’t available yet. Check the other decks and your deck rules first.
            </p>
          )}
        </section>
      )}
      <section>
        <h4 className="font-semibold">Team decks</h4>
        <p className="text-muted-foreground">
          Protect essentials in your deck to keep them out of swaps.
        </p>
        {seats.map((seat) => {
          const cards = plan.byName(seat);
          const active = seat.id === mine.id;
          const signature = seat.signatures.reduce((sum, card) => sum + card.quantity, 0);
          return (
            <details className="mc-disclosure border-b" key={seat.id}>
              <summary>
                <span className="min-w-0 flex-1">
                  {seat.name}
                  {active && ' · Editing'} · {seat.aspects.join(' / ')}
                </span>
                <span>{cards.reduce((sum, entry) => sum + entry.quantity, signature)} cards</span>
                <ChevronDown aria-hidden className="size-4" />
              </summary>
              {!cards.length && <p>No chosen cards yet.</p>}
              {cards.map(({ cardId, quantity }) => {
                const protectedCard = seat.reserved.includes(cardId);
                return (
                  <div className="flex items-center justify-between gap-2 py-1" key={cardId}>
                    <span>
                      {quantity}× {name(cardId)}
                    </span>
                    {active ? (
                      <button
                        aria-label={`${protectedCard ? 'Unprotect' : 'Protect'} ${name(cardId)}`}
                        className="mc-action"
                        disabled={blocked}
                        onClick={() => onReserve(cardId)}
                        type="button"
                      >
                        {protectedCard ? 'Unprotect' : 'Protect'}
                      </button>
                    ) : (
                      protectedCard && <span>Protected</span>
                    )}
                  </div>
                );
              })}
              {!!signature && (
                <p className="py-2 text-muted-foreground">
                  Signature cards:{' '}
                  {seat.signatures.map((card) => `${card.quantity}× ${card.name}`).join(', ')}.
                </p>
              )}
            </details>
          );
        })}
      </section>
    </>
  );
}

function loadFeedback(key: string): Feedback {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '{}');
    if (isRecord(value) && Object.values(value).every(Number.isSafeInteger))
      return value as Feedback;
  } catch {
    // Private browsing and invalid saved preferences must not block deck edits.
  }
  return {};
}
