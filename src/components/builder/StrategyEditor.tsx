import { BookOpen, ChevronDown, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';

import StrategyField from '@/components/builder/StrategyField';
import StrategyGuide, {
  CardReference,
  HandOdds,
  SwapStatus,
} from '@/components/decks/StrategyGuide';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { compareCardNames, displayAspect, formatType } from '@/lib/cardFormatting';
import {
  ARCHETYPES,
  hasStrategy,
  PLAN_STAGES,
  strategyCards,
  strategyIds,
  substitutionStatus,
} from '@/lib/deckStrategy';

import type { ReactNode } from 'react';

import type { BuilderCard } from '@/lib/builder-data';
import type { Guide, GuideDeck, Strategy } from '@/lib/deckStrategy';

function CardChoices({
  cards,
  deck,
  label,
  onChange,
  selected,
}: {
  cards: BuilderCard[];
  deck: GuideDeck;
  label: string;
  onChange: (ids: string[]) => void;
  selected: string[];
}) {
  const names = new Set(selected.map((id) => deck.cardLookup.get(id)?.name));
  return (
    <div className="space-y-2">
      <label className="ob-field">
        <span className="text-sm font-semibold">{label}</span>
        <select
          className="ob-control"
          disabled={!cards.length || selected.length >= 50}
          onChange={(event) => onChange([...selected, event.target.value])}
          value=""
        >
          <option disabled value="">
            {cards.length ? 'Choose a card…' : 'No cards to choose from'}
          </option>
          {cards.map((card) => (
            <option disabled={names.has(card.name)} key={card.id} value={card.id}>
              {card.name}
            </option>
          ))}
        </select>
      </label>
      {!!selected.length && (
        <div className="flex flex-wrap gap-2">
          {selected.map((id) => (
            <button
              aria-label={`Remove ${deck.cardLookup.get(id)?.name ?? id}`}
              className="ob-button gap-2 px-3 text-sm"
              data-variant="secondary"
              key={id}
              onClick={() => onChange(selected.filter((other) => other !== id))}
              type="button"
            >
              {deck.cardLookup.get(id)?.name ?? id} <X aria-hidden className="size-4" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Editor({ deck: input, guide, onChange }: EditorProps) {
  const [preview, setPreview] = useState(false);
  const [combo, setCombo] = useState<string[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const {
    aspects,
    cardLookup,
    deck: entries,
    handSize,
    hero,
    heroCardCount,
    ownedPacks,
    pile,
    sideboard,
  } = input;
  const deck = useMemo(
    () => ({
      aspects,
      cardLookup,
      deck: entries,
      handSize,
      hero,
      heroCardCount,
      ownedPacks,
      pile,
      sideboard,
    }),
    [aspects, cardLookup, entries, handSize, hero, heroCardCount, ownedPacks, pile, sideboard]
  );
  const { description, strategy } = guide;
  const { archetypes, combos, priorities, substitutions } = strategy;
  const change = (patch: Partial<Strategy>) =>
    onChange({ description, strategy: { ...strategy, ...patch } });
  const players = useMemo(
    () =>
      [...new Set(cardLookup.values())]
        .filter((card) => !card.heroId && !card.setType)
        .sort(byName),
    [cardLookup]
  );
  const { cards, chosen, main, titles } = useMemo(() => {
    const main = strategyCards(deck).sort(byName);
    return {
      cards: [...new Set([...main, ...players])],
      chosen: main.filter((card) => !card.heroId),
      main,
      titles: [...new Map(main.map((card) => [card.name, card])).values()],
    };
  }, [deck, players]);
  const removed = strategyIds(description, strategy).filter((id) => {
    const card = deck.cardLookup.get(id);
    return !card || (!main.includes(card) && !substitutions.some((swap) => swap.to === id));
  });
  const swap = useMemo(
    () => (from && to ? substitutionStatus(deck, from, to) : null),
    [deck, from, to]
  );
  const query = search.trim().toLowerCase();
  const matches = useMemo(
    () => (!to && query ? players.filter((card) => card.name.toLowerCase().includes(query)) : []),
    [players, query, to]
  );

  return (
    <>
      <div className="space-y-1">
        <DialogTitle>Deck strategy</DialogTitle>
        <DialogDescription>
          Optional. Anyone who can view this deck can read its strategy.
        </DialogDescription>
      </div>
      <div
        aria-label="Strategy mode"
        className="mc-segments grid grid-cols-2 [&>button]:min-h-11"
        role="group"
      >
        <button aria-pressed={!preview} onClick={() => setPreview(false)} type="button">
          Write
        </button>
        <button aria-pressed={preview} onClick={() => setPreview(true)} type="button">
          Preview
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-1.5 pb-2" hidden={!preview}>
        {preview && <StrategyGuide deck={deck} guide={guide} />}
      </div>
      <div
        className="min-h-0 overflow-y-auto overscroll-contain px-1.5 motion-safe:scroll-smooth"
        hidden={preview}
      >
        <div className="space-y-4 pb-4">
          <p className="text-sm text-muted-foreground">
            Type @ to link a card. Use **bold** or *italic* for emphasis.
          </p>
          {!!removed.length && (
            <p className="ob-notice text-sm" data-kind="warning" role="status">
              Not in the main deck:{' '}
              {removed.map((id) => deck.cardLookup.get(id)?.name ?? id).join(', ')}. Review these
              references before sharing.
            </p>
          )}
          <StrategyField
            cards={cards}
            label="Overview"
            onChange={(value) => onChange({ description: value || null, strategy })}
            placeholder="What does the deck do and how does it win?"
            value={description ?? ''}
          />
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Archetypes</legend>
            <div className="flex flex-wrap gap-2">
              {ARCHETYPES.map((tag) => (
                <button
                  aria-pressed={archetypes.includes(tag)}
                  className="ob-button px-3 text-sm"
                  data-variant="secondary"
                  key={tag}
                  onClick={() =>
                    change({
                      archetypes: archetypes.includes(tag)
                        ? archetypes.filter((item) => item !== tag)
                        : [...archetypes, tag],
                    })
                  }
                  type="button"
                >
                  {tag}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        <Section filled={!!priorities.length || !!strategy.mulligan.trim()} title="Mulligan guide">
          <CardChoices
            cards={titles}
            deck={deck}
            label="Opening priorities"
            onChange={(ids) => change({ priorities: ids })}
            selected={priorities}
          />
          {priorities.length > 0 && <HandOdds deck={deck} ids={priorities} mode="any" />}
          <StrategyField
            cards={cards}
            label="What to keep"
            onChange={(mulligan) => change({ mulligan })}
            placeholder="Which cards do you keep or replace, and why?"
            value={strategy.mulligan}
          />
        </Section>
        <Section filled={PLAN_STAGES.some(([stage]) => !!strategy[stage].trim())} title="Game plan">
          {PLAN_STAGES.map(([key, title]) => (
            <StrategyField
              cards={cards}
              key={key}
              label={title}
              onChange={(value) => change({ [key]: value })}
              placeholder={`Describe your ${title.toLowerCase()} priorities…`}
              value={strategy[key]}
            />
          ))}
        </Section>
        <Section filled={!!combos.length} title="Key combos">
          {combos.map(({ cards: ids, note }, index) => (
            <div className="space-y-2 border-b pb-3" key={ids.join(':')}>
              <div className="flex flex-wrap items-center gap-2">
                {ids.map((id) => (
                  <CardReference deck={deck} id={id} key={id} />
                ))}
                <button
                  className="mc-action ml-auto"
                  onClick={() => change({ combos: combos.filter((_, i) => i !== index) })}
                  type="button"
                >
                  Remove combo
                </button>
              </div>
              <HandOdds deck={deck} ids={ids} mode="all" />
              <StrategyField
                cards={cards}
                label="How it works"
                onChange={(value) =>
                  change({
                    combos: combos.map((item, i) =>
                      i === index ? { ...item, note: value } : item
                    ),
                  })
                }
                placeholder="Explain the sequence and timing…"
                value={note}
              />
            </div>
          ))}
          <CardChoices
            cards={titles}
            deck={deck}
            label="Combine two or more cards"
            onChange={setCombo}
            selected={combo}
          />
          <Button
            disabled={
              combo.length < 2 ||
              combos.length >= 50 ||
              combos.some(
                (item) =>
                  item.cards.length === combo.length && item.cards.every((id) => combo.includes(id))
              )
            }
            onClick={() => {
              change({ combos: [...combos, { cards: combo, note: '' }] });
              setCombo([]);
            }}
            variant="secondary"
          >
            <Plus aria-hidden className="size-4" /> Add combo
          </Button>
        </Section>
        <Section filled={!!substitutions.length} title="Substitutions">
          {substitutions.map(({ from: source, to: target, note }, index) => (
            <div className="space-y-2 border-b pb-3" key={`${source}:${target}`}>
              <div className="flex flex-wrap items-center gap-2">
                <CardReference deck={deck} id={source} /> →{' '}
                <CardReference deck={deck} id={target} replacement />
                <button
                  className="mc-action ml-auto"
                  onClick={() =>
                    change({ substitutions: substitutions.filter((_, i) => i !== index) })
                  }
                  type="button"
                >
                  Remove substitution
                </button>
              </div>
              <SwapStatus deck={deck} from={source} to={target} />
              <StrategyField
                cards={cards}
                label="When to swap"
                onChange={(value) =>
                  change({
                    substitutions: substitutions.map((item, i) =>
                      i === index ? { ...item, note: value } : item
                    ),
                  })
                }
                placeholder="Why would you make this swap?"
                value={note}
              />
            </div>
          ))}
          <label className="ob-field">
            <span className="text-sm font-semibold">Replace one copy of</span>
            <select
              className="ob-control"
              disabled={!chosen.length}
              onChange={(event) => setFrom(event.target.value)}
              value={from}
            >
              <option disabled value="">
                {chosen.length ? 'Choose a card…' : 'Add a player card first'}
              </option>
              {chosen.map((card) => (
                <option key={card.id} value={card.id}>
                  {card.name}
                </option>
              ))}
            </select>
          </label>
          <label className="ob-field">
            <span className="text-sm font-semibold">Replacement</span>
            <input
              className="ob-control"
              onChange={(event) => {
                setTo('');
                setSearch(event.target.value);
              }}
              placeholder="Search player cards…"
              type="search"
              value={search}
            />
          </label>
          {!to && search.trim() && (
            <div className="max-h-44 overflow-y-auto rounded-lg border">
              {matches.map((card) => (
                <button
                  className="flex min-h-11 w-full flex-wrap items-center justify-between gap-x-2 px-3 text-left text-sm hover:bg-muted"
                  key={card.id}
                  onClick={() => {
                    setTo(card.id);
                    setSearch(card.name);
                  }}
                  type="button"
                >
                  <strong>{card.name}</strong>
                  <span className="text-muted-foreground">
                    {displayAspect(card)} · {formatType(card.type)} · {card.id}
                  </span>
                </button>
              ))}
              {!matches.length && <p className="p-3 text-sm">No matching player cards.</p>}
            </div>
          )}
          {swap && <SwapStatus deck={deck} from={from} status={swap} to={to} />}
          <Button
            disabled={
              !swap ||
              substitutions.length >= 50 ||
              !!swap.error ||
              substitutions.some((item) => item.from === from && item.to === to)
            }
            onClick={() => {
              change({ substitutions: [...substitutions, { from, note: '', to }] });
              setSearch('');
              setTo('');
              setFrom('');
            }}
            variant="secondary"
          >
            <Plus aria-hidden className="size-4" /> Add substitution
          </Button>
        </Section>
        <Section filled={!!strategy.multiplayer.trim()} title="Multiplayer">
          <StrategyField
            cards={cards}
            label="Team role"
            onChange={(multiplayer) => change({ multiplayer })}
            placeholder="How should teammates support this deck?"
            value={strategy.multiplayer}
          />
        </Section>
      </div>
      <div className="flex items-center justify-between gap-3 border-t pt-3">
        <p className="text-sm text-muted-foreground">Save the deck to keep your changes.</p>
        <DialogClose asChild>
          <Button>Done</Button>
        </DialogClose>
      </div>
    </>
  );
}

type EditorProps = { deck: GuideDeck; guide: Guide; onChange: (guide: Guide) => void };

function Section({
  children,
  filled,
  title,
}: {
  children: ReactNode;
  filled: boolean;
  title: string;
}) {
  const [visited, setVisited] = useState(false);
  return (
    <details
      className="mc-disclosure border-t"
      onToggle={({ currentTarget }) => {
        if (!currentTarget.open) return;
        setVisited(true);
        currentTarget.scrollIntoView({ block: 'start' });
      }}
    >
      <summary>
        <span className="flex-1">{title}</span>
        {filled && <span className="text-xs font-normal text-muted-foreground">Included</span>}
        <ChevronDown aria-hidden className="size-4" />
      </summary>
      {visited && <div className="space-y-3 pb-5">{children}</div>}
    </details>
  );
}

export default function StrategyEditor({
  disabled,
  initialOpen,
  ...props
}: EditorProps & { disabled: boolean; initialOpen?: boolean }) {
  return (
    <Dialog defaultOpen={initialOpen}>
      <DialogTrigger asChild>
        <Button
          aria-label={hasStrategy(props.guide) ? 'Edit strategy' : 'Add strategy'}
          className="gap-2 px-3 max-sm:px-2"
          disabled={disabled}
          variant="secondary"
        >
          <BookOpen aria-hidden className="size-4" />
          <span className="sm:hidden">Strategy</span>
          <span className="max-sm:hidden">
            {hasStrategy(props.guide) ? 'Edit strategy' : 'Add strategy'}
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent
        className="flex h-[90dvh] max-h-[50rem] flex-col gap-3 overflow-hidden p-4 sm:max-w-2xl sm:p-6"
        onEscapeKeyDown={(event) => {
          if (
            event.target instanceof HTMLTextAreaElement &&
            event.target.hasAttribute('aria-controls')
          )
            event.preventDefault();
        }}
      >
        <Editor {...props} />
      </DialogContent>
    </Dialog>
  );
}

function byName(a: BuilderCard, b: BuilderCard) {
  return compareCardNames(a.name, b.name);
}
