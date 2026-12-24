<script lang="ts">
  import { Checkbox, Dialog, RadioGroup, Switch } from '@chrisjobando/obando-ui/svelte';
  import { ArrowLeft, Check, ChevronDown, Lock, Search } from '@lucide/svelte';
  import { untrack } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';

  import DeckGaps from '@/components/account/DeckGaps.svelte';
  import { saveCollection } from '@/components/account/settings';
  import SettingsActions from '@/components/account/SettingsActions.svelte';
  import { dialogInteractions } from '@/components/ui/dialogInteractions';
  import Progress from '@/components/ui/Progress.svelte';
  import { compareCardNames } from '@/lib/cardFormatting';
  import { ALL_PACKS, ALWAYS_OWNED_CODES, CYCLES } from '@/lib/packs';

  import type { CollectionSettings, Pack } from '@/lib/packs';

  import { beforeNavigate } from '$app/navigation';
  import { resolve } from '$app/paths';

  type Card = { id: string; name: string; packCodes: string[] };
  type Hero = { aliases: string[]; imageUrl: string | null; name: string; packCode: string | null };
  const TYPES = { expansion: 'Expansion', hero_pack: 'Hero pack', scenario: 'Scenario pack' };
  let {
    cards,
    heroes,
    initial,
    onSave = saveCollection,
  }: {
    cards: Card[];
    heroes: Hero[];
    initial: CollectionSettings;
    onSave?: typeof saveCollection;
  } = $props();
  let saved = $state(untrack(() => initial));
  let tracking = $state(untrack(() => initial.collectionTracking));
  let owned = $state(untrack(() => new Set([...ALWAYS_OWNED_CODES, ...initial.ownedPacks])));
  let query = $state('');
  let filter = $state('All');
  let busy = $state(false);
  let error = $state<Error | null>(null);
  let confirmed = $state(false);
  let missingOpen = $state(false);
  let missingQuery = $state('');
  let limit = $state(20);
  const selected = $derived(ALL_PACKS.filter((pack) => owned.has(pack.code)));
  const dirty = $derived(
    tracking !== saved.collectionTracking ||
      ALL_PACKS.some(
        (pack) => !pack.alwaysOwned && owned.has(pack.code) !== saved.ownedPacks.includes(pack.code)
      )
  );
  const configured = $derived(saved.ownedPacks.length > 0 || !saved.collectionTracking);
  const missing = $derived(cards.filter((card) => !card.packCodes.some((code) => owned.has(code))));
  const missingMatches = $derived(
    missing
      .filter((card) => card.name.toLowerCase().includes(missingQuery.trim().toLowerCase()))
      .toSorted((a, b) => compareCardNames(a.name, b.name))
  );
  const heroCount = $derived(
    heroes.filter((hero) => hero.packCode && owned.has(hero.packCode)).length
  );
  const term = $derived(query.trim().toLowerCase());
  const cycles = $derived(
    CYCLES.map((cycle) => ({
      ...cycle,
      packs: cycle.packs.filter((pack) => {
        if (filter === 'Owned' && !owned.has(pack.code)) return false;
        if (filter === 'Missing' && owned.has(pack.code)) return false;
        return (
          !term ||
          `${cycle.name} ${pack.name} ${TYPES[pack.type]}`.toLowerCase().includes(term) ||
          heroes.some(
            (hero) =>
              hero.packCode === pack.code &&
              [hero.name, ...hero.aliases].some((name) => name.toLowerCase().includes(term))
          )
        );
      }),
    })).filter((cycle) => cycle.packs.length)
  );
  const shown = $derived(cycles.flatMap((cycle) => cycle.packs));
  beforeNavigate(({ cancel, willUnload }) => {
    if (!willUnload && (dirty || busy) && !window.confirm('Discard your unsaved changes?'))
      cancel();
  });
  function warn(event: BeforeUnloadEvent) {
    if (dirty || busy) {
      event.preventDefault();
      event.returnValue = true;
    }
  }
  function change(packs: Pack[], add: boolean) {
    const next = new SvelteSet(owned);
    for (const pack of packs) {
      if (pack.alwaysOwned) continue;
      if (add) next.add(pack.code);
      else next.delete(pack.code);
    }
    owned = next;
    confirmed = false;
    error = null;
  }
  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (busy || (configured && !dirty)) return;
    busy = true;
    error = null;
    try {
      const settings = await onSave({
        collectionTracking: tracking,
        ownedPacks: selected.map((pack) => pack.code),
      });
      saved = settings;
      owned = new Set([...ALWAYS_OWNED_CODES, ...settings.ownedPacks]);
      confirmed = true;
    } catch (cause) {
      error = cause instanceof Error ? cause : new Error('Could not save your collection.');
    } finally {
      busy = false;
    }
  }
</script>

<svelte:window onbeforeunload={warn} />
{#snippet actions()}
  <SettingsActions
    allowInitialSave={!configured}
    {busy}
    {dirty}
    {error}
    label="Save collection"
    onReset={() => {
      tracking = saved.collectionTracking;
      owned = new Set([...ALWAYS_OWNED_CODES, ...saved.ownedPacks]);
      error = null;
      confirmed = false;
    }}
    saved={confirmed}
  />
{/snippet}
<form class="mx-auto max-w-6xl space-y-5" onsubmit={submit}>
  <header class="flex flex-wrap items-center justify-between gap-2">
    <h1 class="text-3xl font-bold tracking-tight sm:text-4xl">My collection</h1>
    <a class="mc-action" href={resolve('/profile')}>
      <ArrowLeft aria-hidden="true" class="size-4" /> Profile & settings
    </a>
  </header>
  <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
    <aside
      class="ob-surface mc-panel min-w-0 space-y-3 p-4 lg:sticky lg:top-20 lg:col-start-2 lg:row-start-1"
    >
      <div class="flex items-baseline justify-between gap-2">
        <h2 class="text-lg font-semibold">Owned products</h2>
        <strong class="tabular-nums" role="status">{selected.length} / {ALL_PACKS.length}</strong>
      </div>
      <Progress
        aria-label="Owned products"
        aria-valuetext={`${selected.length} of ${ALL_PACKS.length} products`}
        class="h-2"
        max={ALL_PACKS.length}
        value={selected.length}
      />
      <dl class="grid grid-cols-2 gap-2 text-sm">
        <div>
          <dt class="text-muted-foreground">Heroes</dt>
          <dd class="text-lg font-semibold tabular-nums">{heroCount} / {heroes.length}</dd>
        </div>
        <div>
          <dt class="text-muted-foreground">Player cards</dt>
          <dd class="text-lg font-semibold tabular-nums">
            {cards.length - missing.length} / {cards.length}
          </dd>
        </div>
      </dl>
      <div class="flex flex-col items-start gap-x-4 sm:flex-row sm:flex-wrap lg:flex-col">
        <button
          class="mc-action"
          type="button"
          disabled={!missing.length}
          onclick={() => (missingOpen = true)}
        >
          {#if missing.length}{missing.length} missing player cards <ChevronDown
              aria-hidden="true"
              class="size-4"
            />{:else}<Check aria-hidden="true" class="size-4" /> All player cards owned{/if}
        </button>
        {#if tracking}<DeckGaps {owned} />{/if}
      </div>
      <div class="border-t pt-2">
        <Switch
          disabled={busy}
          label="Track my collection"
          bind:checked={
            () => tracking,
            (next: boolean) => {
              tracking = next;
              confirmed = false;
              error = null;
            }
          }
        />
        <p class="text-sm text-muted-foreground">
          {tracking
            ? 'Show ownership in Browse and My decks. The builder starts with Owned only.'
            : 'Your selections stay saved. Ownership filters and deck checks are off.'}
        </p>
      </div>
      <div class="hidden lg:block">{@render actions()}</div>
    </aside>
    <fieldset class="min-w-0 space-y-4 lg:col-start-1 lg:row-start-1" disabled={busy}>
      <legend class="sr-only">Choose products you own</legend>
      <div class="flex flex-wrap items-center gap-3">
        <label class="ob-field relative block min-w-0 flex-1 basis-60">
          <Search
            aria-hidden="true"
            class="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          /><input
            aria-label="Search collection"
            class="ob-control pl-10"
            bind:value={query}
            placeholder="Search packs, cycles or heroes"
            type="search"
          />
        </label>
        <RadioGroup
          label="Filter products"
          name="product-filter"
          class="[&>legend]:sr-only"
          segmented
          options={['All', 'Owned', 'Missing'].map((value) => ({ label: value, value }))}
          bind:value={filter}
        />
      </div>
      {#if shown.length}
        <div class="flex flex-wrap items-center justify-between gap-x-4">
          <span class="text-sm text-muted-foreground" role="status">
            {shown.length}
            {shown.length === 1 ? 'product' : 'products'}
          </span>
          <div class="flex gap-4">
            <button
              class="mc-action disabled:opacity-50"
              disabled={shown.every((p) => owned.has(p.code))}
              onclick={() => change(shown, true)}
              type="button"
            >
              {shown.length === ALL_PACKS.length ? 'Select all' : 'Select shown'}
            </button><button
              class="mc-action disabled:opacity-50"
              disabled={!shown.some((p) => !p.alwaysOwned && owned.has(p.code))}
              onclick={() => change(shown, false)}
              type="button"
            >
              {shown.length === ALL_PACKS.length ? 'Clear all' : 'Clear shown'}
            </button>
          </div>
        </div>
      {:else}<div class="ob-notice bg-card" role="status">
          <p>No matching products.</p>
          <button
            class="mc-action"
            onclick={() => {
              query = '';
              filter = 'All';
            }}
            type="button"
          >
            Reset filters
          </button>
        </div>{/if}
      {#each cycles as { name, number, packs } (number)}
        {const count = $derived(packs.filter((p) => owned.has(p.code)).length)}
        <section class="ob-surface min-w-0 p-4">
          <div class="mb-2 flex flex-wrap items-center justify-between gap-x-3">
            <h2 class="text-base font-semibold">{name}</h2>
            <button
              aria-label={`${count === packs.length ? 'Clear' : 'Select'} ${name}`}
              class="mc-action text-sm"
              disabled={packs.every((p) => p.alwaysOwned)}
              onclick={() => change(packs, count !== packs.length)}
              type="button"
            >
              {count === packs.length ? 'Clear' : 'Select'}
              <span class="tabular-nums text-muted-foreground">{count}/{packs.length}</span>
            </button>
          </div>
          <div class="products grid gap-2 sm:grid-cols-2">
            {#each packs as pack (pack.code)}
              {const included = $derived(owned.has(pack.code))}{const art = $derived(
                heroes.find((hero) => hero.packCode === pack.code)?.imageUrl
              )}
              {const detail = $derived(pack.alwaysOwned ? 'Always included' : TYPES[pack.type])}
              <Checkbox
                label={`${pack.name} ${detail}`}
                checked={included}
                disabled={pack.alwaysOwned}
                onchange={(event) => change([pack], event.currentTarget.checked)}
              >
                {#snippet content()}
                  <span class="flex items-center gap-3">
                    <span class="min-w-0 flex-1">
                      <span class="block font-semibold">{pack.name}</span>
                      <span class="block text-xs font-normal text-muted-foreground">{detail}</span>
                    </span>
                    {#if pack.alwaysOwned}<Lock aria-hidden="true" class="size-4" />{/if}
                    {#if art}<img
                        alt=""
                        class="h-11 w-9 rounded-md object-cover object-[center_24%]"
                        loading="lazy"
                        onerror={(event) => event.currentTarget.setAttribute('hidden', '')}
                        src={art}
                      />{/if}
                  </span>
                {/snippet}
              </Checkbox>
            {/each}
          </div>
        </section>
      {/each}
    </fieldset>
  </div>
  <div
    class="sticky bottom-0 z-10 border-t bg-card px-3 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))] lg:hidden"
  >
    {@render actions()}
  </div>
</form>
<Dialog bind:open={missingOpen} title="Missing player cards">
  <div class="space-y-3" {@attach dialogInteractions}>
    <p>Cards not in your selection. Owning any listed pack adds that card. Reprints count once.</p>
    <input
      aria-label="Search missing cards"
      class="ob-control shrink-0"
      oninput={(event) => {
        missingQuery = event.currentTarget.value;
        limit = 20;
      }}
      placeholder="Search by card name"
      type="search"
      value={missingQuery}
    />
    <div class="max-h-[60dvh] overflow-y-auto overscroll-contain">
      <ul class="divide-y">
        {#each missingMatches.slice(0, limit) as card (card.id)}<li class="py-2">
            <strong class="block text-sm">{card.name}</strong><span
              class="text-sm text-muted-foreground"
            >
              {card.packCodes
                .map((code) => ALL_PACKS.find((p) => p.code === code)?.name ?? code)
                .join(' · ')}
            </span>
          </li>{/each}
      </ul>
      {#if !missingMatches.length}<p class="py-4" role="status">
          No matching cards.
        </p>{/if}{#if missingMatches.length > limit}<button
          class="mc-action"
          onclick={() => (limit += 20)}
          type="button"
        >
          Show more ({missingMatches.length - limit} remaining)
        </button>{/if}
    </div>
  </div>
</Dialog>

<style>
  .products > :global(label) {
    min-width: 0;
    padding: var(--ob-space-2);
    border: 1px solid var(--border);
    border-radius: var(--ob-space-2);
  }
  .products > :global(label > span) {
    min-width: 0;
    flex: 1;
  }
  .products > :global(label:hover) {
    background: var(--muted);
  }
  .products > :global(label:has(:checked)) {
    border-color: color-mix(in srgb, var(--ob-focus) 60%, transparent);
    background: var(--secondary);
  }
</style>
