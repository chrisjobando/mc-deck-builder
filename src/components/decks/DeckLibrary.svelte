<script lang="ts">
  import { Button } from '@chrisjobando/obando-ui/svelte';
  import { ArrowDownToLine, CircleCheck, Globe, Layers, Lock, Pencil, Plus } from '@lucide/svelte';
  import { tick, untrack } from 'svelte';

  import EmptyState from '@/components/app/EmptyState.svelte';
  import AspectChip from '@/components/cards/AspectChip.svelte';
  import { deleteDeck } from '@/components/decks/deckActions';
  import DeckCollection from '@/components/decks/DeckCollection.svelte';
  import DeleteDeck from '@/components/decks/DeleteDeck.svelte';
  import ImportDeck from '@/components/decks/ImportDeck.svelte';
  import { filterDecks } from '@/lib/deckLibrary';
  import { cn } from '@/lib/utils';

  import type { ComponentProps } from 'svelte';

  import type { DeckFilters, DeckSummary } from '@/lib/deckLibrary';

  import { resolve } from '$app/paths';

  const EMPTY_FILTERS: DeckFilters = { hero: '', query: '', status: '' };
  let {
    decks,
    onDelete = deleteDeck,
    ...importProps
  }: ComponentProps<typeof ImportDeck> & {
    decks: DeckSummary[];
    onDelete?: typeof deleteDeck;
  } = $props();
  let items = $state(untrack(() => decks));
  let importing = $state(false);
  let filters = $state(EMPTY_FILTERS);
  let deleted = $state('');
  let heading: HTMLHeadingElement;
  let importer: HTMLDivElement;
  let search = $state<HTMLInputElement>();
  let list = $state<HTMLUListElement>();
  const heroes = $derived(
    [...new Set(items.map(({ hero }) => hero))].sort((a, b) => a.localeCompare(b, 'en'))
  );
  const matches = $derived(filterDecks(items, filters));
  async function toggleImport() {
    importing = !importing;
    if (importing) {
      await tick();
      importer?.querySelector('textarea')?.focus();
    }
  }
  function updateFilters(patch: Partial<DeckFilters>) {
    deleted = '';
    filters = { ...filters, ...patch };
  }
  async function remove(deck: DeckSummary, index: number) {
    await onDelete(deck.id);
    const reset = matches.length === 1 && items.length > 1;
    if (reset) filters = EMPTY_FILTERS;
    deleted = `Deleted “${deck.name}”.${reset ? ' Filters cleared.' : ''}`;
    items = items.filter(({ id }) => id !== deck.id);
    await tick();
    const focusIndex = reset ? 0 : index;
    const links = list?.querySelectorAll<HTMLAnchorElement>('h2 a');
    (links?.[focusIndex] ?? links?.[focusIndex - 1] ?? heading)?.focus();
  }
</script>

<div class="space-y-6">
  <header class="flex flex-wrap items-center justify-between gap-4">
    <h1 class="text-3xl font-bold tracking-tight sm:text-4xl" bind:this={heading} tabindex="-1">
      My decks
    </h1>
    <div class="flex flex-wrap items-center gap-2">
      <Button
        aria-controls="deck-import"
        aria-expanded={importing}
        onclick={toggleImport}
        variant="secondary"
      >
        <ArrowDownToLine aria-hidden="true" class="size-4" /><span>Import</span>
      </Button><a class="ob-button" href={resolve('/build')}>
        <Plus aria-hidden="true" class="size-4" /><span>New deck</span>
      </a>
    </div>
  </header>
  <div hidden={!importing} id="deck-import" bind:this={importer}>
    <ImportDeck {...importProps} />
  </div>
  {#if items.length > 0}
    <div
      aria-label="Saved deck filters"
      class="grid grid-cols-2 items-end gap-3 sm:grid-cols-[2fr_1fr_1fr_auto]"
      role="search"
    >
      <label class="ob-field col-span-2 min-w-0 sm:col-span-1">
        <span>Deck name</span><input
          class="ob-control"
          oninput={(event) => updateFilters({ query: event.currentTarget.value })}
          placeholder="Search decks…"
          bind:this={search}
          type="search"
          value={filters.query}
        />
      </label>
      <label class="ob-field min-w-0">
        <span>Hero</span><select
          class="ob-control"
          onchange={(event) => updateFilters({ hero: event.currentTarget.value })}
          value={filters.hero}
        >
          <option value="">All heroes</option>{#each heroes as hero (hero)}<option>
              {hero}
            </option>{/each}
        </select>
      </label>
      <label class="ob-field min-w-0">
        <span>Legality</span><select
          class="ob-control"
          onchange={(event) => updateFilters({ status: event.currentTarget.value })}
          value={filters.status}
        >
          <option value="">
            All statuses
          </option>{#each ['Legal', 'Draft', 'Needs edits', 'Unavailable'] as status (status)}<option>
              {status}
            </option>{/each}
        </select>
      </label>
      <button
        class="mc-action col-span-2 justify-self-start sm:col-span-1"
        disabled={!filters.hero && !filters.query && !filters.status}
        onclick={() => {
          updateFilters(EMPTY_FILTERS);
          search?.focus();
        }}
        type="button"
      >
        Clear filters
      </button>
    </div>
  {/if}
  <p class="text-sm text-muted-foreground [overflow-wrap:anywhere] empty:sr-only" role="status">
    {deleted ? `${deleted} ` : ''}{items.length > 0
      ? matches.length
        ? `${matches.length} of ${items.length} ${items.length === 1 ? 'deck' : 'decks'}`
        : 'No matching decks. Try a different name or clear the filters.'
      : ''}
  </p>
  {#if matches.length}
    <ul aria-label="Saved decks" class="grid gap-4 md:grid-cols-2 lg:grid-cols-3" bind:this={list}>
      {#each matches as deck, index (deck.id)}
        <li class="ob-surface relative flex min-w-0 flex-col p-4">
          <div class="flex flex-1 items-start gap-4">
            <div class="mc-art relative aspect-[5/7] w-20 shrink-0 overflow-hidden">
              <Layers
                aria-hidden="true"
                class="mx-auto h-full text-muted-foreground"
              />{#if deck.imageUrl}<img
                  alt=""
                  class="absolute inset-0 size-full object-cover"
                  loading="lazy"
                  onerror={(e) => ((e.currentTarget as HTMLImageElement).hidden = true)}
                  src={deck.imageUrl}
                />{/if}
            </div>
            <div class="min-w-0 flex-1 space-y-2">
              <h2 class="text-xl font-bold leading-tight tracking-tight [overflow-wrap:anywhere]">
                <a
                  aria-label={`View ${deck.name}`}
                  class="after:absolute after:inset-0 after:rounded-[inherit] hover:text-ring focus-visible:text-ring"
                  href={resolve('/decks/[id]', { id: deck.id })}
                >
                  {deck.name}
                </a>
              </h2>
              <div
                class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm font-medium"
              >
                <span>{deck.hero}</span><span
                  class={cn(
                    'inline-flex items-center gap-1 text-xs',
                    deck.isPublic ? 'text-ring' : 'text-muted-foreground'
                  )}
                >
                  {#if deck.isPublic}<Globe aria-hidden="true" class="size-3.5" />{:else}<Lock
                      aria-hidden="true"
                      class="size-3.5"
                    />{/if}{deck.isPublic ? 'Public' : 'Private'}
                </span>
              </div>
              <div class="flex flex-wrap gap-1">
                {#each deck.aspects as aspect (aspect)}<AspectChip {aspect} size="xs" />{/each}
              </div>
              <div class="flex flex-wrap items-center gap-x-2 text-sm tabular-nums">
                {#if deck.total !== undefined}<span>{deck.total} cards</span>{/if}<span
                  class={cn(
                    'flex items-center gap-1 font-medium',
                    deck.status === 'Legal'
                      ? 'text-(--ob-success)'
                      : deck.status === 'Draft'
                        ? 'text-muted-foreground'
                        : 'text-destructive'
                  )}
                >
                  {#if deck.status === 'Legal'}<CircleCheck
                      aria-hidden="true"
                      class="size-4"
                    />{/if}{#if deck.status === 'Draft'}<Pencil
                      aria-hidden="true"
                      class="size-3.5"
                    />{/if}{deck.status}
                </span>
              </div>
              <DeckCollection name={deck.name} ownership={deck.ownership} />
            </div>
          </div>
          <div class="mt-4 flex items-center justify-between border-t pt-1">
            <span class="text-sm text-muted-foreground">
              Updated {deck.updated}
            </span>{#if deck.total !== undefined}<a
                aria-label={`Edit ${deck.name}`}
                class="mc-action relative ml-auto px-2"
                href={resolve(`/build?deck=${encodeURIComponent(deck.id)}`)}
              >
                Edit
              </a>{/if}<DeleteDeck {deck} onDelete={() => remove(deck, index)} />
          </div>
        </li>
      {/each}
    </ul>
  {:else if !items.length && !importing}<EmptyState
      body="Choose a hero to build a new deck, or import one from MarvelCDB or a card list."
      icon={Layers}
      title="No saved decks yet"
    />{/if}
</div>
