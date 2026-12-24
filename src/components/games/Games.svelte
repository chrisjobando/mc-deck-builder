<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Button, Notice, TopNav } from '@chrisjobando/obando-ui/svelte';
  import { Plus, SlidersHorizontal, Trophy } from '@lucide/svelte';
  import { untrack } from 'svelte';

  import EmptyState from '@/components/app/EmptyState.svelte';
  import CampaignProgress from '@/components/games/CampaignProgress.svelte';
  import Campaigns from '@/components/games/Campaigns.svelte';
  import GameDetails from '@/components/games/GameDetails.svelte';
  import GameLogger from '@/components/games/GameLogger.svelte';
  import GameRow from '@/components/games/GameRow.svelte';
  import Performance from '@/components/games/Performance.svelte';
  import { consumeResult } from '@/components/games/preferences';
  import { gameActions } from '@/components/games/requests';
  import LobbyError from '@/components/sessions/LobbyError.svelte';
  import { BREAKDOWNS } from '@/lib/games';

  import type { SavedResult } from '@/components/games/preferences';
  import type { loadGames } from '@/lib/gameData';
  import type { GameFilters } from '@/lib/games';

  import { resolve } from '$app/paths';
  let {
    actions = gameActions,
    campaignId,
    data,
    deckId,
    sessionCode,
    viewer,
  }: {
    actions?: typeof gameActions;
    campaignId?: string | null;
    data: Awaited<ReturnType<typeof loadGames>>;
    deckId?: string | null;
    sessionCode?: string | null;
    viewer: string;
  } = $props();

  const allGames = { href: resolve('/games'), label: 'All games' };
  const campaigns = { href: resolve('/games?campaigns'), label: 'Campaigns' };
  let listing = $derived('campaigns' in data);
  let page = $state(untrack(() => ('history' in data ? data.history : null)));
  let campaign = $derived(page?.campaign ?? null);
  let saved: SavedResult | undefined = $state(undefined);
  let pending = $state(false);
  let error: Error | undefined = $state(undefined);
  let filters: GameFilters = $state(untrack(() => page?.filters ?? {}));
  let expanded = $state(false);
  let heading = $state<{ current: HTMLHeadingElement | null }>({ current: null });
  let existing = $derived(
    sessionCode ? page?.items.find((g) => g.sessionCode === sessionCode) : undefined
  );
  let preset = $derived(
    !listing && !campaign && !existing
      ? deckId
        ? `deck:${deckId}`
        : sessionCode
          ? `session:${sessionCode}`
          : undefined
      : undefined
  );
  let active = $derived(Object.values(filters).filter(Boolean).length);
  let stats = $derived(page?.totals);
  let total = $derived(stats ? stats.wins + stats.losses : 0);

  $effect(() => {
    [viewer, campaignId];
    return untrack(() => {
      const result = consumeResult(viewer);
      if (result && result.campaignId === (campaignId ?? undefined)) saved = result;
    });
  });
  async function load(next: GameFilters, cursor?: string) {
    if (pending) return;
    pending = true;
    error = undefined;
    try {
      const result = await actions.history(campaign?.id, next, cursor);
      page = result;
      filters = next;
      if (cursor) requestAnimationFrame(() => heading.current?.focus());
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      error = cause;
    } finally {
      pending = false;
    }
  }
</script>

{#snippet logger()}<GameLogger {actions} {campaign} {preset} {viewer}>
    {#snippet children(openLogger)}
      <Button onclick={openLogger}>
        <Plus aria-hidden="true" class="size-4" />
        {#if campaign}Log attempt{:else}Log game{/if}
      </Button>
    {/snippet}
  </GameLogger>{/snippet}
<div class="mx-auto max-w-5xl space-y-5">
  <header class="flex flex-wrap items-center justify-between gap-3">
    <h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Games</h1>
    {#if !listing && !campaign}{@render logger()}{/if}
  </header>
  <div class="border-b [&>nav]:max-w-60">
    <TopNav
      current={listing || campaign ? campaigns.href : allGames.href}
      items={[allGames, campaigns]}
      label="Games"
    />
  </div>
  {#if campaignId && !campaign}<Notice kind="error">Campaign not found.</Notice>{/if}
  <div class="empty:sr-only" role="status">
    {#if saved}<p class="ob-notice">
        {#if saved.won}Win saved.{:else}Loss saved.{/if}
        {#if campaign && !saved.won && campaign.next === saved.villainSetCode}
          Retry this scenario when ready.{/if}
        {#if campaign && saved.won && campaign.steps.some((s) => s.id === saved?.villainSetCode && s.wins)}{#if campaign.next}
            Next scenario unlocked.{:else}
            Campaign complete.{/if}{/if}
      </p>{/if}
  </div>
  {#if campaign}<CampaignProgress
      {campaign}
      confirmed={saved?.won ? saved.villainSetCode : undefined}
    >
      {@render logger()}
    </CampaignProgress>{/if}
  {#if existing && !active}<p class="ob-notice" role="status">
      This session already has a result.
      <a class="underline" href={`#game-${existing.id}`}> View game </a>
    </p>{/if}
  {#if error}<LobbyError {error} />{/if}
  {#if 'campaigns' in data}<Campaigns
      {actions}
      campaigns={data.campaigns}
      sets={data.sets}
      {viewer}
    />{:else}{#if !active && !total && campaign}<p class="ob-notice">
        Log your first attempt here or start a multiplayer session. A win unlocks the next scenario.
      </p>{:else}{#if !active && !total}<EmptyState
          body="Log a win or loss with a hero, a saved deck or a completed session. Your record and matchups will appear here."
          icon={Trophy}
          title="No games yet"
        />{:else}{#if page && stats}
          <div
            class="flex flex-col items-start justify-between gap-2 border-y py-3 sm:flex-row sm:flex-wrap sm:items-center"
          >
            <div
              aria-live="polite"
              class="flex flex-wrap items-baseline gap-x-4 text-sm tabular-nums"
            >
              <strong class="text-2xl">
                {stats.wins}W · {stats.losses}L
              </strong>
              <span>
                {#if stats.rate === null}No matches{:else}{`${stats.rate}% win rate`}{/if}
              </span>
              <span class="text-muted-foreground">
                {total}
                {#if total === 1}game{:else}games{/if}
              </span>
            </div>
            <div class="flex flex-wrap items-center gap-3">
              {#if !!active}<button
                  class="mc-action"
                  disabled={pending}
                  onclick={() => void load({})}
                  type="button"
                >
                  Clear filters
                </button>{/if}
              <Button
                aria-expanded={expanded}
                onclick={() => (expanded = !expanded)}
                variant="secondary"
              >
                <SlidersHorizontal aria-hidden="true" class="size-4" />
                Filters{#if active}{` (${active})`}{:else}{/if}
              </Button>
            </div>
            {#if expanded}<div class="grid w-full min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {#each BREAKDOWNS as key (key)}
                  <label class="ob-field">
                    <span>{key}</span>
                    <select
                      {@attach selectionMotion}
                      class="ob-control"
                      disabled={pending}
                      onchange={({ currentTarget }) => {
                        const next = { ...filters, [key]: currentTarget.value };
                        // Keep the last confirmed filter until the new history query succeeds.
                        currentTarget.value = filters[key] ?? '';
                        void load(next);
                      }}
                      value={filters[key] ?? ''}
                    >
                      <option value="">All</option>
                      {#each page.groups[key] as row (row.id)}
                        <option value={row.id}>{row.label}</option>
                      {/each}
                    </select>
                  </label>
                {/each}
              </div>{/if}
          </div>
          {#if pending}<p role="status">Loading games…</p>{/if}
          {#if !total}<Notice kind="empty">No games match those filters.</Notice>{:else}<div
              class="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]"
            >
              <Performance groups={page.groups} />
              <section class="min-w-0 space-y-3 lg:col-start-1 lg:row-start-1">
                <h2
                  class="scroll-mt-24 text-xl font-semibold"
                  bind:this={heading.current}
                  tabindex="-1"
                >
                  Game history
                </h2>
                <div class="divide-y rounded-2xl border bg-card px-4">
                  {#each page.items as game (game.id)}<GameRow
                      {game}
                      initialOpen={game.id === existing?.id}
                    >
                      <GameDetails {actions} {campaign} {game} {viewer} />
                    </GameRow>{/each}
                </div>
                {#if page.previousCursor || page.nextCursor}<nav
                    aria-label="Game history pages"
                    class="flex flex-wrap items-center justify-between gap-2"
                  >
                    <Button
                      disabled={pending || !page.previousCursor}
                      onclick={() => void load(filters, page?.previousCursor ?? undefined)}
                      variant="secondary"
                    >
                      Newer
                    </Button>
                    <span class="text-sm tabular-nums" role="status">
                      {page.start + 1}–{page.start + page.items.length} of {total}
                    </span>
                    <Button
                      disabled={pending || !page.nextCursor}
                      onclick={() => void load(filters, page?.nextCursor ?? undefined)}
                      variant="secondary"
                    >
                      Older
                    </Button>
                  </nav>{/if}
              </section>
            </div>{/if}
        {/if}{/if}{/if}{/if}
</div>
