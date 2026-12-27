<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { RadioGroup, Select } from '@chrisjobando/obando-ui/svelte';
  import { Plus, X } from '@lucide/svelte';
  import { onMount, untrack } from 'svelte';

  import AspectChip from '@/components/cards/AspectChip.svelte';
  import HeroAspectFields from '@/components/decks/HeroAspectFields.svelte';
  import CampaignSelect from '@/components/games/CampaignSelect.svelte';
  import ScenarioForm from '@/components/games/ScenarioForm.svelte';
  import { focusStep } from '@/components/ui/dialogInteractions';
  import { SELECTABLE_ASPECTS } from '@/lib/deckRules';
  import { gameLineup, gameSource } from '@/lib/games';
  import { MAX_PLAYERS } from '@/lib/sessionConstants';

  import type { SelectOption, SelectOptionGroup } from '@chrisjobando/obando-ui/svelte';

  import type { Campaign } from '@/lib/campaigns';
  import type { GameInput, GameOptions, GamePick, GameRematch } from '@/lib/games';
  let {
    busy,
    campaign,
    initialSource,
    onBusy,
    options,
    onLog,
    rematch,
  }: {
    busy: boolean;
    campaign?: Campaign;
    initialSource: string;
    onBusy: (value: boolean) => void;
    onLog: (input: GameInput) => Promise<void>;
    options: GameOptions;
    rematch?: GameRematch;
  } = $props();
  function today() {
    const date = new Date();
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
  let { campaigns, decks, heroes } = $derived(options);
  let sessions = $derived(
    options.sessions.filter(
      (s) =>
        !campaign ||
        ((!s.campaignId || s.campaignId === campaign.id) &&
          (!s.villainSetCode || s.villainSetCode === campaign.next))
    )
  );
  let source = $state(untrack(() => initialSource));
  let sourceOptions = $derived.by(() => {
    const items: (SelectOption | SelectOptionGroup)[] = [
      { value: 'manual', label: 'Manual entry' },
    ];
    if (decks.length) {
      items.push({
        label: 'My decks',
        options: decks.map((d) => ({
          value: `deck:${d.id}`,
          label: `${d.name} · ${heroes.find((h) => h.id === d.heroCardId)?.name ?? ''} · ${d.aspects.join(' / ')}`,
        })),
      });
    }
    if (sessions.length) {
      items.push({
        label: 'Completed sessions',
        options: sessions.map((s) => ({
          value: `session:${s.code}`,
          label: `${s.name} · ${s.code}`,
        })),
      });
    }
    return items;
  });
  let selection = $state('');
  let next = $state(false);
  let error: Error | null = $state(null);
  let picks: GamePick[] = $state(
    untrack(() => rematch?.players ?? [{ heroCardId: '', aspects: [] }])
  );
  let drafts: Record<string, string> = $state({});
  let date = $state(today());
  let won: boolean | undefined = $state(undefined);
  const titleId = $props.id();
  onMount(() => void focusStep(titleId));
  let deck = $derived(decks.find((d) => source === `deck:${d.id}`));
  let session = $derived(sessions.find((s) => source === `session:${s.code}`));
  let { audience, input } = $derived(gameSource(drafts, deck, session));
  let linked = $derived(campaigns.find((c) => c.id === session?.campaignId));
  let current = $derived(
    campaign ??
      (linked
        ? linked.next && linked.next === session?.villainSetCode
          ? linked
          : undefined
        : campaigns.find((c) => c.id === selection && c.next))
  );
  let available = $derived(
    campaigns.filter(
      (c) =>
        !c.archived && c.next && (!session?.villainSetCode || c.next === session.villainSetCode)
    )
  );
  let lineup = $derived(
    session?.players ??
      picks.map((p, i) =>
        i === 0 && deck ? { heroCardId: deck.heroCardId, aspects: deck.aspects } : p
      )
  );
  let issue = $derived(gameLineup(lineup, heroes));
  function step(value: boolean) {
    next = value;
    error = null;
    void focusStep(titleId, true);
  }
  async function submit(
    event: SubmitEvent & { currentTarget: EventTarget & HTMLFormElement },
    scenario: Pick<GameInput, 'villainSetCode' | 'modularSetCodes' | 'expert'>
  ) {
    event.preventDefault();
    if (busy || won === undefined || typeof issue === 'string') return;
    if (!next) {
      step(true);
      return;
    }
    onBusy(true);
    error = null;
    try {
      await onLog({
        ...scenario,
        ...input,
        won,
        playedOn: date,
        campaignId: current?.id,
        players: lineup,
      });
      location.assign(current ? `/games?campaign=${encodeURIComponent(current.id)}` : '/games');
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      error = cause;
      onBusy(false);
    }
  }
</script>

<div class="space-y-1">
  <h2 class="outline-none" id={titleId} tabindex="-1">
    {#if next}Scenario &amp; notes{:else}{#if rematch}Log rematch{:else}Log game{/if}{/if}
  </h2>
  <p>
    {#if next}Step 2 of 2 · Check the setup you played.{:else}Step 1 of 2 · Record a result and
      lineup.{/if}
  </p>
</div>
{#key `${audience}:${current?.id ?? ''}`}<ScenarioForm
    {busy}
    campaign={current}
    {error}
    {next}
    notes={input.notes}
    onBack={() => step(false)}
    onNotes={(value) => (drafts = ((drafts) => ({ ...drafts, [audience]: value }))(drafts))}
    onSubmit={submit}
    {options}
    ready={!!date && won !== undefined && typeof issue !== 'string'}
    rematch={!session && (!current || current.next === rematch?.villainSetCode)
      ? rematch
      : undefined}
    {session}
  >
    <Select
      {@attach selectionMotion}
      label="Played with"
      options={sourceOptions}
      bind:value={
        () => source,
        (value: string) => {
          const room = sessions.find((s) => value === `session:${s.code}`);
          if (room?.campaignId || (room?.villainSetCode && room.villainSetCode !== current?.next))
            selection = '';
          source = value;
        }
      }
    />
    {#if campaign || linked}<p class="text-sm [overflow-wrap:anywhere]">
        {#if current}{`${current.name} · ${options.sets.find((s) => s.setCode === current.next)?.setName}`}{:else}This
          campaign has moved past this scenario. This result will be logged as a standalone game.{/if}
      </p>{:else}{#if !!available.length}<CampaignSelect
          campaigns={available}
          onChange={(value) => {
            selection = value;
          }}
          sets={options.sets}
          value={selection}
        />{/if}{/if}
    <div class="grid gap-3 sm:grid-cols-2">
      <label class="ob-field min-w-0">
        <span>Date played</span>
        <input
          class="ob-control"
          max={today()}
          oninput={(e) => (date = e.currentTarget.value)}
          required
          type="date"
          value={date}
        />
      </label>
      <RadioGroup
        class="space-y-1"
        label="Result"
        name="won"
        options={[
          { label: 'Win', value: 'true' },
          { label: 'Loss', value: 'false' },
        ]}
        bind:value={
          () => won?.toString(),
          (value: string | undefined) => {
            won = value === undefined ? undefined : value === 'true';
          }
        }
      />
    </div>
    {#if session && lineup.length > 1}<p class="text-sm text-muted-foreground">
        One result and notes will appear for all {lineup.length} players. Each player can see their own
        saved card list.
      </p>{:else if session}<p class="text-sm text-muted-foreground">
        Only you will see this game and its notes.
      </p>{/if}
    {#each lineup as player, i (i)}<div class="space-y-2 border-t pt-3">
        {#if !session && !i && lineup.length > 1}<strong>You</strong>{/if}
        {#if session || (deck && i === 0)}<div class="flex flex-wrap items-center gap-2">
            <strong>{heroes.find((h) => h.id === player.heroCardId)?.name}</strong>
            {#each player.aspects as a (a)}<AspectChip aspect={a} />{/each}
          </div>{:else}
          {#if i > 0}<div class="flex items-center justify-between">
              <strong>Player {i + 1}</strong>
              <button
                class="mc-action"
                onclick={() => (picks = picks.filter((_, j) => i !== j))}
                type="button"
              >
                <X aria-hidden="true" class="size-4" />
                Remove
              </button>
            </div>{/if}
          <HeroAspectFields
            aspects={player.aspects}
            available={[...SELECTABLE_ASPECTS]}
            {heroes}
            heroId={player.heroCardId}
            onChange={(heroCardId, aspects) =>
              (picks = picks.map((p, j) => (i === j ? { heroCardId, aspects } : p)))}
          />
        {/if}
      </div>{/each}
    {#if !session && picks.length < MAX_PLAYERS}<button
        class="mc-action"
        onclick={() => (picks = [...picks, { heroCardId: '', aspects: [] }])}
        type="button"
      >
        <Plus aria-hidden="true" class="size-4" />
        Add another hero
      </button>{/if}
    {#if !session}<p class="text-sm text-muted-foreground">
        {#if deck}Your saved deck list will be captured as it is now.{:else}{#if rematch}This
            rematch uses the same heroes and setup without sharing a result or copying saved lists.{:else}Manual
            entries track heroes and aspects without a deck list.{/if}{/if}
        Only you will see this game.
      </p>{/if}
    {#if typeof issue === 'string' && lineup.every((p) => p.heroCardId)}<p
        class="text-sm text-muted-foreground"
        role="status"
      >
        {issue}
      </p>{/if}
  </ScenarioForm>{/key}
