<script lang="ts">
  import { ChevronDown, Search, X } from '@lucide/svelte';

  import { createScenario } from '@/components/sessions/createScenario.svelte.ts';
  import VillainPicker from '@/components/sessions/VillainPicker.svelte';
  import { EXPERT_SETS, STANDARD_SETS } from '@/lib/scenario';
  let { setup }: { setup: ReturnType<typeof createScenario> } = $props();
  let {
    sets,
    locked,
    villain,
    modules,
    standard,
    expert,
    difficulty,
    query,
    recommended,
    isRecommended,
    matches,
    choose,
    remove,
    setStandard,
    setExpert,
    setQuery,
    setModules,
  } = $derived(setup);
</script>

{#if locked}<p class="font-semibold">
    {sets.find((s) => s.setCode === villain)?.setName ?? villain}
  </p>{:else}<VillainPicker onChange={choose} {sets} value={villain} />{/if}
{#if difficulty.expert}<div class="grid grid-cols-2 gap-3">
    {#if difficulty.standard}<label class="ob-field min-w-0">
        <span class="text-sm font-semibold">Standard set</span>
        <select
          class="ob-control"
          onchange={(e) => setStandard(e.currentTarget.value)}
          value={standard}
        >
          {#each [...STANDARD_SETS] as [code, label] (code)}<option value={code}>
              {label}
            </option>{/each}
        </select>
      </label>{:else}<p class="self-center text-sm text-muted-foreground">
        Kingpin skips the Standard set.
      </p>{/if}
    <label class="ob-field min-w-0">
      <span class="text-sm font-semibold">Expert set</span>
      <select class="ob-control" onchange={(e) => setExpert(e.currentTarget.value)} value={expert}>
        <option value="">None</option>
        {#each [...EXPERT_SETS] as [code, label] (code)}<option value={code}>
            {label}
          </option>{/each}
      </select>
    </label>
  </div>{:else}<p class="text-sm text-muted-foreground">
    The Wrecking Crew uses neither Standard nor Expert sets.
  </p>{/if}
<details class="mc-disclosure border-t">
  <summary>
    <span class="flex-1">Modular sets ({modules.length})</span>
    {#if recommended.length > 0}<span class="text-xs font-normal text-muted-foreground">
        {#if isRecommended}Recommended{:else}Custom{/if}
      </span>{/if}
    <ChevronDown aria-hidden="true" class="size-4" />
  </summary>
  <label class="relative block">
    <Search
      aria-hidden="true"
      class="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
    />
    <input
      aria-label="Search modular sets"
      class="ob-control pl-10"
      oninput={(event) => setQuery(event.currentTarget.value)}
      onkeydown={(e) => {
        if (e.key === 'Enter') e.preventDefault();
      }}
      placeholder="Search by set or pack"
      type="search"
      value={query}
    />
  </label>
  <div class="my-2 max-h-44 divide-y overflow-y-auto overscroll-contain">
    {#each matches as s (s.setCode)}<label class="ob-choice flex min-h-11 w-full">
        <input
          checked={modules.includes(s.setCode)}
          oninput={(event) =>
            event.currentTarget.checked ? setModules([...modules, s.setCode]) : remove(s.setCode)}
          type="checkbox"
        />
        <span>
          {s.setName}
          <span class="text-xs font-normal text-muted-foreground">{s.packName}</span>
        </span>
      </label>{/each}
    {#if !matches.length}<p class="py-2 text-sm text-muted-foreground" role="status">
        No matching sets.
      </p>{/if}
  </div>
</details>
{#if modules.length > 0 || villain}<div
    aria-live="polite"
    class="flex flex-wrap items-center gap-x-4 gap-y-1"
  >
    {#each modules as code (code)}
      {const title = $derived(sets.find((s) => s.setCode === code)?.setName ?? code)}
      <button
        aria-label={`Remove ${title}`}
        class="mc-action"
        onclick={() => remove(code)}
        type="button"
      >
        {title}
        <X aria-hidden="true" class="size-4" />
      </button>{/each}
    {#if recommended.length > 0 && !isRecommended}<button
        class="mc-action"
        onclick={() => setModules(recommended)}
        type="button"
      >
        Reset to recommended
      </button>{/if}
    {#if !recommended.length && villain && !modules.length}<p class="text-sm text-muted-foreground">
        No named recommendations. Add modular sets as needed.
      </p>{/if}
  </div>{/if}
