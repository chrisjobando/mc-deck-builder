<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Button, Notice, RadioGroup, Select } from '@chrisjobando/obando-ui/svelte';
  import { untrack } from 'svelte';

  import Comparison from '@/components/builder/Comparison.svelte';
  import { createSuggestionPlan } from '@/components/builder/suggestionPlan';
  import SuggestionRows from '@/components/builder/SuggestionRows.svelte';
  import Swaps from '@/components/builder/Swaps.svelte';
  import TeamPlan from '@/components/builder/TeamPlan.svelte';
  import { isRecord } from '@/lib/deckInput';
  import { MAX_DECK_SIZE } from '@/lib/deckRules';
  import { feedbackKey } from '@/lib/profile';

  import type { SelectOption, SelectOptionGroup } from '@chrisjobando/obando-ui/svelte';

  import type { SuggestionsProps } from '@/components/builder/Suggestions';
  import type { Feedback, RecommendationData } from '@/lib/recommendationContext';

  type Preview = { id?: string; stamp: string };
  type Props = SuggestionsProps & {
    data: RecommendationData;
    personal?: { error?: string; start: () => void; value?: RecommendationData };
  };
  type TeamFilter = 'all' | 'discussion' | 'mine';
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
  let {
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
  }: Props = $props();
  let team = $derived(!!onReserve);
  let key = $derived(feedbackKey(viewerId));
  let feedback = $state(untrack(() => loadFeedback(key)));
  function setFeedback(value: typeof feedback | ((current: typeof feedback) => typeof feedback)) {
    feedback =
      typeof value === 'function'
        ? (value as (current: typeof feedback) => typeof feedback)(feedback)
        : value;
  }
  let dismissed = $state<string[]>([]);
  function setDismissed(value: string[] | ((current: typeof dismissed) => typeof dismissed)) {
    dismissed =
      typeof value === 'function'
        ? (value as (current: typeof dismissed) => typeof dismissed)(dismissed)
        : value;
  }
  let showTeam = $state(untrack(() => team));
  const viewName = $props.id();
  let filter = $state<TeamFilter>('mine');
  function setFilter(value: TeamFilter | ((current: typeof filter) => typeof filter)) {
    filter =
      typeof value === 'function'
        ? (value as (current: typeof filter) => typeof filter)(filter)
        : value;
  }
  let scenario = $state(untrack(() => villain));
  function setScenario(value: typeof scenario | ((current: typeof scenario) => typeof scenario)) {
    scenario =
      typeof value === 'function'
        ? (value as (current: typeof scenario) => typeof scenario)(scenario)
        : value;
  }
  let source = $state('');
  function setFrom(value: typeof source | ((current: typeof source) => typeof source)) {
    source =
      typeof value === 'function'
        ? (value as (current: typeof source) => typeof source)(source)
        : value;
  }
  let preview = $state<Preview | undefined>(undefined);
  function setPreview(value: Preview | undefined | ((current: typeof preview) => typeof preview)) {
    preview =
      typeof value === 'function'
        ? (value as (current: typeof preview) => typeof preview)(preview)
        : value;
  }
  let pending = $state(false);
  function setPending(value: typeof pending | ((current: typeof pending) => typeof pending)) {
    pending =
      typeof value === 'function'
        ? (value as (current: typeof pending) => typeof pending)(pending)
        : value;
  }
  let message = $state('');
  function setMessage(value: typeof message | ((current: typeof message) => typeof message)) {
    message =
      typeof value === 'function'
        ? (value as (current: typeof message) => typeof message)(message)
        : value;
  }
  let error = $state('');
  function setError(value: typeof error | ((current: typeof error) => typeof error)) {
    error =
      typeof value === 'function'
        ? (value as (current: typeof error) => typeof error)(error)
        : value;
  }
  const heading = { current: null as HTMLHeadingElement | null };
  let selected = $derived(team ? villain : scenario);
  let plan = $derived.by(() =>
    createSuggestionPlan({
      data,
      me,
      modules,
      pool,
      products,
      seats,
      team,
      villain: selected,
    })
  );
  let { current, mine, name, own, stamp } = $derived(plan);
  let from = $derived(
    mine.cards.some(({ cardId }) => cardId === source) && !mine.reserved.includes(source)
      ? source
      : ''
  );
  let waiting = $derived(!!personal && !personal.value);
  let options = $derived.by(() =>
    showTeam || waiting ? [] : plan.options(from, feedback, dismissed)
  );
  let pick = $derived(options.find(({ card }) => card.id === preview?.id));
  let next = $derived(
    preview && preview.stamp === stamp ? (preview.id ? pick?.next : plan.proposed) : null
  );
  let blocked = $derived(disabled || pending);
  let changeOptions = $derived<(SelectOption | SelectOptionGroup)[]>([
    { value: '', label: 'Add one card' },
    {
      label: 'Replace one copy',
      options: plan.byName(mine).map(({ cardId }) => {
        const reserved = mine.reserved.includes(cardId);
        return {
          value: cardId,
          label: `Replace ${name(cardId)}${reserved ? ' (protected)' : ''}`,
          disabled: reserved,
        };
      }),
    },
  ]);
  let scenarioName = $derived(data.villains.find(({ code }) => code === selected)?.name);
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
    const accepted = pick?.card;
    const confirmation = accepted
      ? from
        ? `Replaced one ${name(from)} with ${accepted.name}.`
        : `Added one ${accepted.name}.`
      : `Applied ${own.length} ${own.length === 1 ? 'swap' : 'swaps'} to ${mine.name}. Teammates’ decks haven’t changed.`;
    onChange(next);
    review();
    if (accepted) {
      remember(accepted.id, 1);
      setFrom('');
    } else {
      setFilter('mine');
    }
    setMessage(confirmation);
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
</script>

{#if team && !preview}
  <RadioGroup
    label="Suggestions view"
    name={viewName}
    segmented
    class="[&>div]:grid [&>legend]:sr-only"
    options={[
      {
        value: 'team',
        label: plan.conflicts.length ? `Team plan (${plan.conflicts.length})` : 'Team plan',
      },
      { value: 'mine', label: 'My suggestions' },
    ]}
    bind:value={
      () => (showTeam ? 'team' : 'mine'),
      (next: string) => {
        showTeam = next === 'team';
        if (!showTeam && !personal?.error) personal?.start();
      }
    }
  />
{/if}
{#if error}<Notice kind="error">{error}</Notice>{/if}
<p class="text-sm [overflow-wrap:anywhere] empty:hidden" role="status">
  {#if pending}Updating protected cards…{:else}{#if message}{#key message}<span
          class="motion-safe:animate-[mc-appear_var(--ob-select)_var(--ob-ease)]"
        >
          {message}
        </span>{/key}{/if}{/if}
</p>
{#key preview ? 'preview' : showTeam ? 'team' : 'personal'}<div
    class="min-h-24 space-y-3 overflow-y-auto overscroll-contain px-1.5 pb-2 text-sm [overflow-wrap:anywhere]"
  >
    <h3
      class="text-base font-semibold"
      {@attach (node) => {
        heading.current = node;
        return () => {
          heading.current = null;
        };
      }}
      tabindex="-1"
    >
      {preview
        ? 'Review your changes'
        : showTeam
          ? `Shared copies · ${current.valid ? 'Your deck is legal' : 'Your deck isn’t legal yet'}`
          : `Your deck · ${current.totalCards} cards`}
    </h3>
    {#if preview}{#if !next}<p class="ob-notice" data-kind="warning" role="alert">
          The deck or team changed. Go back and review a new suggestion.
        </p>{:else}
        {#if pick}
          <p>
            {from ? 'Replace one copy.' : 'Add one copy.'}
            {pick.reason}
          </p>
          <Comparison {from} {plan} to={pick.card.id}></Comparison>
        {:else}
          <p>
            Review all {own.length} swaps together for {mine.name}. Each replaces one copy.
          </p>
          <Swaps {plan} review swaps={own}></Swaps>
        {/if}
        <p class="text-muted-foreground">
          {current.totalCards} → {current.totalCards + (pick && !from ? 1 : 0)} cards · Sideboard unchanged
        </p>
      {/if}{:else}{#if showTeam}<TeamPlan
          {blocked}
          {filter}
          onFilter={setFilter}
          onReserve={reserve}
          {plan}
          scenario={scenarioName}
        ></TeamPlan>{:else}{#if waiting && personal}{#if personal.error}
            <p role="alert">{personal.error} The team plan is still available.</p>
            <Button onclick={personal.start} variant="secondary">Retry</Button>
          {:else}<p role="status">Checking your deck…</p>{/if}{:else}
          {#if team}{#if scenarioName}<p>Scenario: {scenarioName}</p>{/if}{:else}
            <Select
              {@attach selectionMotion}
              label="Scenario"
              bind:value={() => selected ?? '', (value: string) => setScenario(value || null)}
              options={[
                { value: '', label: 'Any villain' },
                ...data.villains.map(({ code, name }) => ({ value: code, label: name })),
              ]}
            />
          {/if}
          {#if !!plan.insights.length}<ul class="list-disc space-y-1 pl-4 text-muted-foreground">
              {#each plan.insights as text (text)}<li>{text}</li>{/each}
            </ul>{/if}
          <p class="text-muted-foreground">Estimated card roles: {plan.coverage}</p>
          <div class="[&_label]:font-semibold">
            <Select
              {@attach selectionMotion}
              label="Main deck change"
              options={changeOptions}
              bind:value={() => from, setFrom}
            />
          </div>
          {#if !options.length}<p role="status">
              {!from && current.totalCards >= MAX_DECK_SIZE
                ? 'Your deck is full. Choose a card to replace.'
                : (current.errors.find(({ code }) => code !== 'TOO_FEW_CARDS')?.message ??
                  'No matching cards available. Try another change or check your collection.')}
            </p>{/if}
          <SuggestionRows
            {blocked}
            dismiss={(id) => {
              remember(id, -1);
              setDismissed([...dismissed, id]);
              setMessage(`Dismissed ${name(id)}.`);
            }}
            {options}
            preview={(id) => review({ id, stamp })}
          ></SuggestionRows>
          <p class="text-xs text-muted-foreground">
            Accepting or dismissing a card tunes your suggestions in this browser
            {team ? ', not the team plan' : ''}.&#32;
            {#if !!(dismissed.length || Object.keys(feedback).length)}<button
                class="mc-action"
                onclick={() => {
                  remember();
                  setDismissed([]);
                  setMessage('Reset personal suggestions.');
                }}
                type="button"
              >
                Reset preferences
              </button>{/if}
          </p>
        {/if}{/if}{/if}
  </div>{/key}
{#if preview}<div class="flex flex-wrap justify-between gap-2 border-t pt-3">
    <Button onclick={() => review()} variant="secondary">Back</Button>
    <Button disabled={blocked || !next} onclick={approve}>
      {preview.id ? (from ? 'Replace one' : 'Add one') : 'Apply my swaps'}
    </Button>
  </div>{:else}{#if showTeam && !!own.length}<Button
      disabled={blocked || !plan.proposed}
      onclick={() => review({ stamp })}
    >
      Review my swaps ({own.length})
    </Button>{/if}{/if}
