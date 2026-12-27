<script lang="ts">
  import { Checkbox, SearchField } from '@chrisjobando/obando-ui/svelte';
  import { SvelteSet } from 'svelte/reactivity';

  let {
    onChange,
    onEscape,
    options,
    selected,
  }: {
    onChange: (next: Set<string>) => void;
    onEscape?: () => void;
    options: string[];
    selected: Set<string>;
  } = $props();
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
  <div class="shrink-0 [&_label]:sr-only">
    <SearchField
      label="Search packs"
      bind:value={query}
      onkeydown={(event) => {
        if (event.key !== 'Escape') return;
        if (event.isComposing || event.keyCode === 229) {
          // Let the IME handle Escape without also dismissing the disclosure.
          event.stopPropagation();
          return;
        }
        // The dropdown keeps its query on close. In the drawer, Escape clears first.
        if (!onEscape || event.defaultPrevented) return;
        event.preventDefault();
        event.stopPropagation();
        onEscape();
      }}
      placeholder="Pack name"
    />
  </div>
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
    {#each matches as name (name)}
      <Checkbox label={name} checked={selected.has(name)} onchange={() => toggle(name)} />
    {/each}
    {#if !matches.length}<p class="py-2 text-sm" role="status">No matching packs.</p>{/if}
  </div>
</div>
