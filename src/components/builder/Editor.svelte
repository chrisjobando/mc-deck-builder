<script lang="ts">
  import { Button } from '@chrisjobando/obando-ui/svelte';
  import { Plus } from '@lucide/svelte';

  import CardChoices from '@/components/builder/CardChoices.svelte';
  import Section from '@/components/builder/Section.svelte';
  import StrategyField from '@/components/builder/StrategyField.svelte';
  import CardReference from '@/components/decks/CardReference.svelte';
  import HandOdds from '@/components/decks/HandOdds.svelte';
  import StrategyGuide from '@/components/decks/StrategyGuide.svelte';
  import SwapStatus from '@/components/decks/SwapStatus.svelte';
  import { compareCardNames, displayAspect, formatType } from '@/lib/cardFormatting';
  import {
    ARCHETYPES,
    PLAN_STAGES,
    strategyCards,
    strategyIds,
    substitutionStatus,
  } from '@/lib/deckStrategy';

  import type { BuilderCard } from '@/lib/builder-data';
  import type { Guide, GuideDeck, Strategy } from '@/lib/deckStrategy';

  type EditorProps = {
    deck: GuideDeck;
    guide: Guide;
    onChange: (guide: Guide) => void;
    onClose: () => void;
  };
  function byName(a: BuilderCard, b: BuilderCard) {
    return compareCardNames(a.name, b.name);
  }
  let { deck: input, guide, onChange, onClose }: EditorProps = $props();
  let preview = $state(false);
  function setPreview(value: typeof preview | ((current: typeof preview) => typeof preview)) {
    preview =
      typeof value === 'function'
        ? (value as (current: typeof preview) => typeof preview)(preview)
        : value;
  }
  let combo = $state<string[]>([]);
  function setCombo(value: string[] | ((current: typeof combo) => typeof combo)) {
    combo =
      typeof value === 'function'
        ? (value as (current: typeof combo) => typeof combo)(combo)
        : value;
  }
  let from = $state('');
  function setFrom(value: typeof from | ((current: typeof from) => typeof from)) {
    from =
      typeof value === 'function' ? (value as (current: typeof from) => typeof from)(from) : value;
  }
  let to = $state('');
  function setTo(value: typeof to | ((current: typeof to) => typeof to)) {
    to = typeof value === 'function' ? (value as (current: typeof to) => typeof to)(to) : value;
  }
  let search = $state('');
  function setSearch(value: typeof search | ((current: typeof search) => typeof search)) {
    search =
      typeof value === 'function'
        ? (value as (current: typeof search) => typeof search)(search)
        : value;
  }
  let {
    aspects,
    cardLookup,
    deck: entries,
    handSize,
    hero,
    heroCardCount,
    ownedPacks,
    pile,
    sideboard,
  } = $derived(input);
  let deck = $derived.by(() => ({
    aspects,
    cardLookup,
    deck: entries,
    handSize,
    hero,
    heroCardCount,
    ownedPacks,
    pile,
    sideboard,
  }));
  let { description, strategy } = $derived(guide);
  let { archetypes, combos, priorities, substitutions } = $derived(strategy);
  let change = $derived((patch: Partial<Strategy>) =>
    onChange({ description, strategy: { ...strategy, ...patch } })
  );
  let players = $derived.by(() =>
    [...new Set(cardLookup.values())].filter((card) => !card.heroId && !card.setType).sort(byName)
  );
  let { cards, chosen, main, titles } = $derived.by(() => {
    const main = strategyCards(deck).sort(byName);
    return {
      cards: [...new Set([...main, ...players])],
      chosen: main.filter((card) => !card.heroId),
      main,
      titles: [...new Map(main.map((card) => [card.name, card])).values()],
    };
  });
  let removed = $derived(
    strategyIds(description, strategy).filter((id) => {
      const card = deck.cardLookup.get(id);
      return !card || (!main.includes(card) && !substitutions.some((swap) => swap.to === id));
    })
  );
  let swap = $derived.by(() => (from && to ? substitutionStatus(deck, from, to) : null));
  let query = $derived(search.trim().toLowerCase());
  let matches = $derived.by(() =>
    !to && query ? players.filter((card) => card.name.toLowerCase().includes(query)) : []
  );
</script>

<div class="space-y-1">
  <h2>Deck strategy</h2>
  <p>Optional. Anyone who can view this deck can read its strategy.</p>
</div>
<div
  aria-label="Strategy mode"
  class="mc-segments grid grid-cols-2 [&>button]:min-h-11"
  role="group"
>
  <button aria-pressed={!preview} onclick={() => setPreview(false)} type="button"> Write </button>
  <button aria-pressed={preview} onclick={() => setPreview(true)} type="button"> Preview </button>
</div>
<div class="min-h-0 overflow-y-auto overscroll-contain px-1.5 pb-2" hidden={!preview}>
  {#if preview}<StrategyGuide {deck} {guide}></StrategyGuide>{/if}
</div>
<div
  class="min-h-0 overflow-y-auto overscroll-contain px-1.5 motion-safe:scroll-smooth"
  hidden={preview}
>
  <div class="space-y-4 pb-4">
    <p class="text-sm text-muted-foreground">
      Type @ to link a card. Use **bold** or *italic* for emphasis.
    </p>
    {#if !!removed.length}<p class="ob-notice text-sm" data-kind="warning" role="status">
        Not in the main deck:&#32;
        {removed.map((id) => deck.cardLookup.get(id)?.name ?? id).join(', ')}. Review these
        references before sharing.
      </p>{/if}
    <StrategyField
      {cards}
      label="Overview"
      onChange={(value) => onChange({ description: value || null, strategy })}
      placeholder="What does the deck do and how does it win?"
      value={description ?? ''}
    ></StrategyField>
    <fieldset>
      <legend class="mb-2 text-sm font-semibold">Archetypes</legend>
      <div class="flex flex-wrap gap-2">
        {#each ARCHETYPES as tag (tag)}<button
            aria-pressed={archetypes.includes(tag)}
            class="ob-button px-3 text-sm"
            data-variant="secondary"
            onclick={() =>
              change({
                archetypes: archetypes.includes(tag)
                  ? archetypes.filter((item) => item !== tag)
                  : [...archetypes, tag],
              })}
            type="button"
          >
            {tag}
          </button>{/each}
      </div>
    </fieldset>
  </div>
  <Section filled={!!priorities.length || !!strategy.mulligan.trim()} title="Mulligan guide">
    <CardChoices
      cards={titles}
      {deck}
      label="Opening priorities"
      onChange={(ids) => change({ priorities: ids })}
      selected={priorities}
    ></CardChoices>
    {#if priorities.length > 0}<HandOdds {deck} ids={priorities} mode="any"></HandOdds>{/if}
    <StrategyField
      {cards}
      label="What to keep"
      onChange={(mulligan) => change({ mulligan })}
      placeholder="Which cards do you keep or replace, and why?"
      value={strategy.mulligan}
    ></StrategyField>
  </Section>
  <Section filled={PLAN_STAGES.some(([stage]) => !!strategy[stage].trim())} title="Game plan">
    {#each PLAN_STAGES as [key, title] (key)}<StrategyField
        {cards}
        label={title}
        onChange={(value) => change({ [key]: value })}
        placeholder={`Describe your ${title.toLowerCase()} priorities…`}
        value={strategy[key]}
      ></StrategyField>{/each}
  </Section>
  <Section filled={!!combos.length} title="Key combos">
    {#each combos as { cards: ids, note }, index (ids.join(':'))}<div
        class="space-y-2 border-b pb-3"
      >
        <div class="flex flex-wrap items-center gap-2">
          {#each ids as id (id)}<CardReference {deck} {id}></CardReference>{/each}
          <button
            class="mc-action ml-auto"
            onclick={() => change({ combos: combos.filter((_, i) => i !== index) })}
            type="button"
          >
            Remove combo
          </button>
        </div>
        <HandOdds {deck} {ids} mode="all"></HandOdds>
        <StrategyField
          {cards}
          label="How it works"
          onChange={(value) =>
            change({
              combos: combos.map((item, i) => (i === index ? { ...item, note: value } : item)),
            })}
          placeholder="Explain the sequence and timing…"
          value={note}
        ></StrategyField>
      </div>{/each}
    <CardChoices
      cards={titles}
      {deck}
      label="Combine two or more cards"
      onChange={setCombo}
      selected={combo}
    ></CardChoices>
    <Button
      disabled={combo.length < 2 ||
        combos.length >= 50 ||
        combos.some(
          (item) =>
            item.cards.length === combo.length && item.cards.every((id) => combo.includes(id))
        )}
      onclick={() => {
        change({ combos: [...combos, { cards: combo, note: '' }] });
        setCombo([]);
      }}
      variant="secondary"
    >
      <Plus aria-hidden="true" class="size-4"></Plus> Add combo
    </Button>
  </Section>
  <Section filled={!!substitutions.length} title="Substitutions">
    {#each substitutions as { from: source, to: target, note }, index (`${source}:${target}`)}<div
        class="space-y-2 border-b pb-3"
      >
        <div class="flex flex-wrap items-center gap-2">
          <CardReference {deck} id={source}></CardReference> →&#32;
          <CardReference {deck} id={target} replacement></CardReference>
          <button
            class="mc-action ml-auto"
            onclick={() => change({ substitutions: substitutions.filter((_, i) => i !== index) })}
            type="button"
          >
            Remove substitution
          </button>
        </div>
        <SwapStatus {deck} from={source} to={target}></SwapStatus>
        <StrategyField
          {cards}
          label="When to swap"
          onChange={(value) =>
            change({
              substitutions: substitutions.map((item, i) =>
                i === index ? { ...item, note: value } : item
              ),
            })}
          placeholder="Why would you make this swap?"
          value={note}
        ></StrategyField>
      </div>{/each}
    <label class="ob-field">
      <span class="text-sm font-semibold">Replace one copy of</span>
      <select
        class="ob-control"
        disabled={!chosen.length}
        onchange={(event) => setFrom(event.currentTarget.value)}
        value={from}
      >
        <option disabled value="">
          {chosen.length ? 'Choose a card…' : 'Add a player card first'}
        </option>
        {#each chosen as card (card.id)}<option value={card.id}>
            {card.name}
          </option>{/each}
      </select>
    </label>
    <label class="ob-field">
      <span class="text-sm font-semibold">Replacement</span>
      <input
        class="ob-control"
        oninput={(event) => {
          setTo('');
          setSearch(event.currentTarget.value);
        }}
        placeholder="Search player cards…"
        type="search"
        value={search}
      />
    </label>
    {#if !to && search.trim()}<div class="max-h-44 overflow-y-auto rounded-lg border">
        {#each matches as card (card.id)}<button
            class="flex min-h-11 w-full flex-wrap items-center justify-between gap-x-2 px-3 text-left text-sm hover:bg-muted"
            onclick={() => {
              setTo(card.id);
              setSearch(card.name);
            }}
            type="button"
          >
            <strong>{card.name}</strong>
            <span class="text-muted-foreground">
              {displayAspect(card)} · {formatType(card.type)} · {card.id}
            </span>
          </button>{/each}
        {#if !matches.length}<p class="p-3 text-sm">No matching player cards.</p>{/if}
      </div>{/if}
    {#if swap}<SwapStatus {deck} {from} status={swap} {to}></SwapStatus>{/if}
    <Button
      disabled={!swap ||
        substitutions.length >= 50 ||
        !!swap.error ||
        substitutions.some((item) => item.from === from && item.to === to)}
      onclick={() => {
        change({ substitutions: [...substitutions, { from, note: '', to }] });
        setSearch('');
        setTo('');
        setFrom('');
      }}
      variant="secondary"
    >
      <Plus aria-hidden="true" class="size-4"></Plus> Add substitution
    </Button>
  </Section>
  <Section filled={!!strategy.multiplayer.trim()} title="Multiplayer">
    <StrategyField
      {cards}
      label="Team role"
      onChange={(multiplayer) => change({ multiplayer })}
      placeholder="How should teammates support this deck?"
      value={strategy.multiplayer}
    ></StrategyField>
  </Section>
</div>
<div class="flex items-center justify-between gap-3 border-t pt-3">
  <p class="text-sm text-muted-foreground">Save the deck to keep your changes.</p>
  <Button onclick={onClose}>Done</Button>
</div>
