<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Switch } from '@chrisjobando/obando-ui/svelte';
  import { Search, X } from '@lucide/svelte';

  import EmptyState from '@/components/app/EmptyState.svelte';
  import HeroCardTile from '@/components/heroes/HeroCardTile.svelte';
  import AnimatedValue from '@/components/ui/AnimatedValue.svelte';
  import FilterResults from '@/components/ui/FilterResults.svelte';
  import { heroSearchKey } from '@/lib/heroForms';

  import type { loadHeroGrid } from '@/lib/builder-data';

  const ALL_PACKS = '__all__';
  let {
    heroes,
    pickForDeck = false,
  }: {
    heroes: Awaited<ReturnType<typeof loadHeroGrid>>;
    pickForDeck?: boolean;
  } = $props();
  let search: HTMLInputElement;
  let query = $state('');
  let pack = $state(ALL_PACKS);
  let ownedOnly = $state(false);
  let starterOnly = $state(false);
  const tracking = $derived(heroes.some((hero) => hero.owned !== undefined));
  const packs = $derived(
    [...new Set(heroes.flatMap((hero) => (hero.packName ? [hero.packName] : [])))].sort()
  );
  const filtered = $derived.by(() => {
    const q = heroSearchKey(query);
    return heroes.filter((hero) => {
      if ((ownedOnly && !hero.owned) || (starterOnly && !hero.starter)) return false;
      if (pack !== ALL_PACKS && hero.packName !== pack) return false;
      return !q || [hero.name, ...hero.aliases].some((name) => heroSearchKey(name).includes(q));
    });
  });
  function reset() {
    query = '';
    pack = ALL_PACKS;
    ownedOnly = false;
    starterOnly = false;
    search.focus();
  }
</script>

<div class="space-y-4">
  <div class="ob-surface mc-panel grid gap-3 p-4 sm:grid-cols-[1fr_16rem] sm:items-center">
    <div class="ob-field relative block min-w-0">
      <Search
        class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <input
        aria-label="Search heroes"
        class="ob-control pl-9"
        placeholder="Search hero or alter-ego"
        bind:this={search}
        type="search"
        bind:value={query}
      />
    </div>
    <select
      {@attach selectionMotion}
      aria-label="Hero pack"
      class="ob-control sm:w-64"
      bind:value={pack}
    >
      <option value={ALL_PACKS}>All packs</option>
      {#each packs as name (name)}<option>{name}</option>{/each}
    </select>
    <div class="flex flex-wrap items-center gap-x-5 gap-y-1 sm:col-span-2">
      {#if tracking}<Switch label="Owned only" bind:checked={ownedOnly} />{/if}
      <Switch label="Starter available" bind:checked={starterOnly} />
      {#if ownedOnly || starterOnly || query || pack !== ALL_PACKS}
        <button class="mc-action sm:ml-auto" onclick={reset} type="button">
          <X aria-hidden="true" class="size-4" />Reset filters
        </button>
      {/if}
    </div>
  </div>
  <div aria-atomic="true" aria-live="polite" class="text-sm text-muted-foreground">
    <AnimatedValue value={filtered.length} />
    {filtered.length === 1 ? 'hero' : 'heroes'}
  </div>
  {#if !filtered.length}<EmptyState
      body="Try a different name or change your filters."
      icon={Search}
      title="No heroes found"
    />{/if}
  <FilterResults
    class="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
    results={filtered}
  >
    {#each filtered as hero (hero.id)}
      <HeroCardTile
        {hero}
        href={pickForDeck ? `/build?hero=${encodeURIComponent(hero.id)}` : undefined}
      />
    {/each}
  </FilterResults>
</div>
