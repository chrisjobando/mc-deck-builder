<script lang="ts">
  import { SvelteSet } from 'svelte/reactivity';
  let {
    onChange,
    options,
    selected,
  }: { onChange: (next: Set<string>) => void; options: string[]; selected: Set<string> } = $props();
  let query = $state('');
  const matches = $derived(
    options.filter((name) => name.toLowerCase().includes(query.trim().toLowerCase()))
  );
  function toggle(name: string) {
    const next = new SvelteSet(selected);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    onChange(next);
  }
</script>

<div class="flex min-h-0 flex-col gap-1">
  <input
    aria-label="Search packs"
    class="ob-control shrink-0"
    bind:value={query}
    placeholder="Search packs"
    type="search"
  />
  <div class="flex shrink-0 items-center justify-between gap-2">
    <span aria-live="polite" class="text-sm text-muted-foreground tabular-nums">
      {selected.size ? `${selected.size} selected` : 'All packs'}
    </span><button
      class="mc-action disabled:opacity-50"
      disabled={!selected.size && !query}
      onclick={() => {
        onChange(new Set());
        query = '';
      }}
      type="button"
    >
      Clear packs
    </button>
  </div>
  <div class="grid max-h-64 overflow-y-auto overscroll-contain px-1">
    {#each matches as name (name)}<label class="ob-choice gap-2 px-1">
        <input checked={selected.has(name)} onchange={() => toggle(name)} type="checkbox" />{name}
      </label>{/each}
    {#if !matches.length}<p class="py-2 text-sm" role="status">No matching packs.</p>{/if}
  </div>
</div>
