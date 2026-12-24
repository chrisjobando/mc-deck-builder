<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Button } from '@chrisjobando/obando-ui/svelte';
  import { X } from '@lucide/svelte';

  import { matchingVillains, villainBoxes } from '@/lib/scenario';

  import type { EncounterSet } from '@/lib/lobby';
  let {
    onChange,
    sets,
    value,
  }: {
    onChange: (code: string) => void;
    sets: EncounterSet[];
    value: string;
  } = $props();
  let changing = $state(false);
  let box = $state('');
  let query = $state('');
  let index = $state(-1);
  const id = $props.id();
  let changeButton = $state<{ current: HTMLButtonElement | null }>({ current: null });
  let search = $state<{ current: HTMLInputElement | null }>({ current: null });
  let boxes = $derived(villainBoxes(sets));
  let selected = $derived(sets.find((set) => set.setCode === value));
  let matches = $derived(matchingVillains(sets, box, query));
  function choose(code: string) {
    onChange(code);
    changing = false;
    query = '';
    box = '';
    index = -1;
    requestAnimationFrame(() => (code ? changeButton : search).current?.focus());
  }
</script>

<div class="space-y-2">
  {#if selected && !changing}<div class="flex items-center gap-3 border-b pb-3">
      <div aria-live="polite" class="min-w-0 flex-1">
        <strong class="block text-lg">{selected.setName}</strong>
        {#if selected.packName && selected.packName !== selected.setName}<span
            class="text-sm text-muted-foreground"
          >
            {selected.packName}
          </span>{/if}
      </div>
      <button
        class="mc-action"
        onclick={() => {
          changing = true;
          requestAnimationFrame(() => search.current?.focus());
        }}
        bind:this={changeButton.current}
        type="button"
      >
        Change
      </button>
      <Button
        aria-label="Clear villain"
        onclick={() => choose('')}
        class="mc-icon"
        variant="secondary"
      >
        <X aria-hidden="true" class="size-4" />
      </Button>
    </div>{:else}
    <div class="ob-field">
      <div class="flex items-center justify-between">
        <label class="text-sm font-semibold" for={`${id}-box`}> Box or scenario pack </label>
        {#if changing}<button class="mc-action" onclick={() => choose(value)} type="button">
            Cancel change
          </button>{/if}
      </div>
      <select
        {@attach selectionMotion}
        class="ob-control"
        id={`${id}-box`}
        bind:value={
          () => box,
          (next: string) => {
            box = next;
            index = -1;
          }
        }
      >
        <option value="">All boxes and scenario packs</option>
        {#each boxes as name (name)}<option>{name}</option>{/each}
      </select>
    </div>
    <input
      aria-activedescendant={matches[index] ? `${id}-${index}` : undefined}
      aria-autocomplete="list"
      aria-controls={`${id}-results`}
      aria-expanded="true"
      aria-label="Search villains"
      class="ob-control"
      onblur={() => (index = -1)}
      oninput={(event) => {
        query = event.currentTarget.value;
        index = -1;
      }}
      onkeydown={(event) => {
        if (event.isComposing) return;
        if (event.key === 'Enter') {
          event.preventDefault();
          const match = matches[index] ?? (matches.length === 1 ? matches[0] : null);
          if (match) choose(match.setCode);
        } else if (matches.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
          event.preventDefault();
          const next =
            event.key === 'ArrowDown'
              ? (index + 1) % matches.length
              : index <= 0
                ? matches.length - 1
                : index - 1;
          index = next;
          document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
        }
      }}
      placeholder="Search villains"
      bind:this={search.current}
      role="combobox"
      type="search"
      value={query}
    />
    {#key `${box}:${query}`}
      <div
        aria-label="Villains"
        class="grid max-h-48 divide-y overflow-y-auto overscroll-contain rounded-lg border bg-card"
        id={`${id}-results`}
        role="listbox"
      >
        {#each matches as set, i (set.setCode)}<button
            aria-selected={index === i || (index === -1 && value === set.setCode)}
            class="min-h-11 px-3 py-1 text-left hover:bg-muted aria-selected:bg-secondary"
            id={`${id}-${i}`}
            onclick={() => choose(set.setCode)}
            role="option"
            tabindex={-1}
            type="button"
          >
            <span>
              {set.setName}
              {#if !box && set.packName && set.packName !== set.setName}<span
                  class="block text-xs text-muted-foreground"
                >
                  {set.packName}
                </span>{/if}
            </span>
          </button>{/each}
        {#if !matches.length}<p class="p-2 text-sm text-muted-foreground" role="status">
            No matching villains. {#if box}Try another box or search.{:else}Try another name.{/if}
          </p>{/if}
      </div>
    {/key}
  {/if}
</div>
