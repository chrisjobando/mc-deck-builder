import { ChevronDown } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { createSuggestionPlan } from '@/components/builder/suggestionPlan';
import AspectChip from '@/components/cards/AspectChip';
import CardTile from '@/components/cards/CardTile';
import ResourcePips from '@/components/cards/ResourcePips';
import { Button } from '@/components/ui/button';
import { displayAspect, formatCost, formatType } from '@/lib/cardFormatting';
import { isRecord } from '@/lib/deckInput';
import { MAX_DECK_SIZE } from '@/lib/deckRules';
import { feedbackKey } from '@/lib/profile';

import type { SuggestionPlan } from '@/components/builder/suggestionPlan';
import type { SuggestionsProps } from '@/components/builder/Suggestions';
import type { BuilderCard } from '@/lib/builder-data';
import type { Feedback, RecommendationData } from '@/lib/recommendationContext';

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

function Comparison({ from, plan, to }: { from: string; plan: SuggestionPlan; to: string }) {
  return (
    <div className={from ? 'grid grid-cols-2 gap-3' : undefined}>
      {[from, to].map((id) => {
        const details = plan.compare(id);
        if (!details) return null;
        const { card, roles, supply, uniqueInUse, used } = details;
        return (
          <section className="min-w-0 space-y-1" key={id}>
            <h4 className="font-semibold">{id === from ? 'Before' : 'After'}</h4>
            <CardName card={card} />
            <p>
              {formatType(card.type)} · Cost {formatCost(card.cost) ?? '—'}
            </p>
            <p className="flex flex-wrap gap-1">
              <ResourcePips card={card} showLabels />
            </p>
            <p>Role: {roles.join(', ') || 'Other'}</p>
            <p className="text-muted-foreground">
              {supply === null
                ? 'Collection not tracked'
                : `${used} in use · ${supply} total supply`}
              {card.isUnique && (uniqueInUse ? ' · Unique title in use' : ' · Unique')}
            </p>
          </section>
        );
      })}
    </div>
  );
}

type Preview = { id?: string; stamp: string };

type Props = SuggestionsProps & {
  data: RecommendationData;
  personal?: { error?: string; start: () => void; value?: RecommendationData };
};

export default function SuggestionPanel({
  data,
  disabled,
  me,
  modules,
  onChange,
  onReserve,
  personal,
  pool,
  products,
  seats,
  viewerId,
  villain,
}: Props) {
  const team = !!onReserve;
  const key = feedbackKey(viewerId);
  const [feedback, setFeedback] = useState(() => loadFeedback(key));
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [showTeam, setShowTeam] = useState(team);
  const [filter, setFilter] = useState<TeamFilter>('mine');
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
  const waiting = !!personal && !personal.value;
  const options = useMemo(
    () => (showTeam || waiting ? [] : plan.options(from, feedback, dismissed)),
    [showTeam, waiting, plan, from, feedback, dismissed]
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
      setFilter('mine');
      setMessage(
        `Applied ${own.length} ${own.length === 1 ? 'swap' : 'swaps'} to ${mine.name}. Teammates’ decks haven’t changed.`
      );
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
          <button
            aria-pressed={!showTeam}
            onClick={() => {
              setShowTeam(false);
              if (!personal?.error) personal?.start();
            }}
            type="button"
          >
            My suggestions
          </button>
        </div>
      )}
      {error && (
        <p className="ob-notice text-sm" data-kind="error" role="alert">
          {error}
        </p>
      )}
      <p className="text-sm [overflow-wrap:anywhere] empty:hidden" role="status">
        {pending
          ? 'Updating protected cards…'
          : message && (
              <span
                className="motion-safe:animate-[mc-appear_var(--ob-select)_var(--ob-ease)]"
                key={message}
              >
                {message}
              </span>
            )}
      </p>
      <div
        className="min-h-24 space-y-3 overflow-y-auto overscroll-contain px-1.5 pb-2 text-sm [overflow-wrap:anywhere]"
        key={preview ? 'preview' : showTeam ? 'team' : 'personal'}
      >
        <h3 className="text-base font-semibold" ref={heading} tabIndex={-1}>
          {preview
            ? 'Review your changes'
            : showTeam
              ? `Shared copies · ${current.valid ? 'Your deck is legal' : 'Your deck isn’t legal yet'}`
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
                <>
                  <p>
                    {from ? 'Replace one copy.' : 'Add one copy.'} {pick.reason}
                  </p>
                  <Comparison from={from} plan={plan} to={pick.card.id} />
                </>
              ) : (
                <>
                  <p>
                    Review all {own.length} swaps together for {mine.name}. Each replaces one copy.
                  </p>
                  <Swaps plan={plan} review swaps={own} />
                </>
              )}
              <p className="text-muted-foreground">
                {current.totalCards} → {current.totalCards + (pick && !from ? 1 : 0)} cards ·
                Sideboard unchanged
              </p>
            </>
          )
        ) : showTeam ? (
          <TeamPlan
            blocked={blocked}
            filter={filter}
            onFilter={setFilter}
            onReserve={reserve}
            plan={plan}
            scenario={scenarioName}
          />
        ) : waiting ? (
          personal.error ? (
            <>
              <p role="alert">{personal.error} The team plan is still available.</p>
              <Button onClick={personal.start} variant="secondary">
                Retry
              </Button>
            </>
          ) : (
            <p role="status">Checking your deck…</p>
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
            <p className="text-muted-foreground">Estimated card roles: {plan.coverage}</p>
            <label className="ob-field">
              <span className="font-semibold">Main deck change</span>
              <select className="ob-control" onChange={(e) => setFrom(e.target.value)} value={from}>
                <option value="">Add one card</option>
                <optgroup label="Replace one copy">
                  {plan.byName(mine).map(({ cardId }) => (
                    <option disabled={mine.reserved.includes(cardId)} key={cardId} value={cardId}>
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

function Swaps({
  plan,
  review,
  swaps,
}: {
  plan: SuggestionPlan;
  review?: boolean;
  swaps: SuggestionPlan['swaps'];
}) {
  const [expanded, setExpanded] = useState(review ? `${swaps[0].from}:${swaps[0].to}:0` : '');
  return (
    <ul className="divide-y">
      {swaps.map(({ conflict, from, reason, to }, index) => {
        const key = `${from}:${to}:${index}`;
        const comparing = expanded === key;
        return (
          <li className="py-1" key={key}>
            <button
              aria-expanded={comparing}
              className="flex min-h-11 w-full items-center justify-between gap-2 text-left"
              onClick={() => setExpanded(comparing ? '' : key)}
              type="button"
            >
              <span className="min-w-0">
                {plan.name(from)} → <strong>{plan.name(to)}</strong>
              </span>
              <span className="font-semibold text-ring">{comparing ? 'Hide' : 'Compare'}</span>
            </button>
            {comparing && (
              <div className="space-y-2 pb-3">
                <p>{conflict}</p>
                <Comparison from={from} plan={plan} to={to} />
                <p className="text-muted-foreground">{reason}</p>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function TeamDeck({
  blocked,
  onReserve,
  plan,
  seat,
}: {
  blocked: boolean;
  onReserve: (id: string) => void;
  plan: SuggestionPlan;
  seat: SuggestionPlan['mine'];
}) {
  const active = seat.id === plan.mine.id;
  const [open, setOpen] = useState(active);
  const signature = seat.signatures.reduce((sum, card) => sum + card.quantity, 0);
  const total = seat.cards.reduce((sum, entry) => sum + entry.quantity, signature);
  const stamp = JSON.stringify([seat.cards, seat.reserved]);
  const [previous, setPrevious] = useState(stamp);
  const changed = previous !== stamp;
  useEffect(() => {
    if (!changed) return;
    const timer = window.setTimeout(() => setPrevious(stamp), 1000);
    return () => window.clearTimeout(timer);
  }, [changed, stamp]);
  return (
    <details
      className="mc-disclosure border-b"
      onToggle={(event) => setOpen(event.currentTarget.open)}
      open={open}
    >
      <summary
        className="data-[changed=true]:bg-muted motion-safe:transition-colors"
        data-changed={changed}
      >
        <span className="min-w-0 flex-1">
          {seat.name}
          {active && ' · Editing'} · {seat.aspects.join(' / ')}
          {changed && ' · Updated'}
        </span>
        <span>{total} cards</span>
        <ChevronDown aria-hidden className="size-4" />
      </summary>
      {open && (
        <>
          {!seat.cards.length && <p>No chosen cards yet.</p>}
          {plan.byName(seat).map(({ cardId, quantity }) => {
            const protectedCard = seat.reserved.includes(cardId);
            return (
              <div
                className="flex items-center justify-between gap-2 py-1 data-[protected=true]:bg-muted motion-safe:transition-colors"
                data-protected={protectedCard}
                key={cardId}
              >
                <span>
                  {quantity}× {plan.name(cardId)}
                </span>
                {active ? (
                  <button
                    aria-label={`${protectedCard ? 'Unprotect' : 'Protect'} ${plan.name(cardId)}`}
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
        </>
      )}
    </details>
  );
}

type TeamFilter = 'all' | 'discussion' | 'mine';

function TeamPlan({
  blocked,
  filter,
  onFilter,
  onReserve,
  plan,
  scenario,
}: {
  blocked: boolean;
  filter: TeamFilter;
  onFilter: (filter: TeamFilter) => void;
  onReserve: (id: string) => void;
  plan: SuggestionPlan;
  scenario?: string;
}) {
  const { conflicts, discussion, mine, own, proposed, seats, swaps } = plan;
  const [showDecks, setShowDecks] = useState(false);
  const issues = filter === 'all' ? conflicts : discussion;
  const ordered = [mine, ...seats.filter((seat) => seat !== mine)];
  return (
    <>
      <details
        className="mc-disclosure border-y"
        onToggle={(event) => setShowDecks(event.currentTarget.open)}
      >
        <summary>
          <span className="flex-1">Team decks &amp; protection</span>
          <ChevronDown aria-hidden className="size-4" />
        </summary>
        <p className="text-muted-foreground">
          Protect essentials in your deck to keep them out of swaps.
        </p>
        {showDecks &&
          ordered.map((seat) => (
            <TeamDeck
              blocked={blocked}
              key={seat.id}
              onReserve={onReserve}
              plan={plan}
              seat={seat}
            />
          ))}
      </details>
      <div
        aria-label="Team plan filter"
        className="mc-segments grid grid-cols-[1fr_1.5fr_0.8fr] [&>button]:min-h-11 [&>button]:px-1"
        role="group"
      >
        <button aria-pressed={filter === 'mine'} onClick={() => onFilter('mine')} type="button">
          My actions ({own.length})
        </button>
        <button
          aria-pressed={filter === 'discussion'}
          onClick={() => onFilter('discussion')}
          type="button"
        >
          Needs discussion ({discussion.length})
        </button>
        <button aria-pressed={filter === 'all'} onClick={() => onFilter('all')} type="button">
          All ({conflicts.length})
        </button>
      </div>
      {!conflicts.length ? (
        <p>No copy or unique conflicts in the main decks.</p>
      ) : filter === 'mine' ? (
        own.length ? (
          <section>
            <h4 className="font-semibold">Your proposed swaps · one copy each</h4>
            <Swaps plan={plan} swaps={own} />
          </section>
        ) : (
          <p>No swaps proposed for your deck. Check the team’s remaining conflicts.</p>
        )
      ) : (
        <>
          {issues.length ? (
            <ul className="space-y-2">
              {issues.map(({ cardId, message, resolved }, i) => (
                <li key={`${cardId}:${i}`}>
                  {message} <strong>{resolved ? 'Swap proposed' : 'Needs discussion'}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p>Every conflict has a proposed fix. Each player still needs to confirm.</p>
          )}
          {filter === 'all' && !!swaps.length && (
            <section>
              <h4 className="font-semibold">Proposed swaps · one copy each</h4>
              {ordered.map(({ id, name }) => {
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
            </section>
          )}
        </>
      )}
      {!!own.length && !proposed && (
        <p role="status">
          Your swaps aren’t available yet. Check the other decks and your deck rules first.
        </p>
      )}
      {scenario && <p>Scenario: {scenario}</p>}
      {!!plan.insights.length && (
        <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
          {plan.insights.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      )}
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
