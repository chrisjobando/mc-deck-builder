<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Accordion, Checkbox, SearchField, Select } from '@chrisjobando/obando-ui/svelte';
  import { X } from '@lucide/svelte';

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
  const moduleLabel = $derived(`Modular sets (${modules.length})`);
  const recommendation = $derived(
    recommended.length ? (isRecommended ? 'Recommended' : 'Custom') : ''
  );
</script>

{#if locked}<p class="font-semibold">
    {sets.find((s) => s.setCode === villain)?.setName ?? villain}
  </p>{:else}<VillainPicker onChange={choose} {sets} value={villain} />{/if}
{#if difficulty.expert}<div class="grid grid-cols-2 gap-3">
    {#if difficulty.standard}<Select
        {@attach selectionMotion}
        label="Standard set"
        options={[...STANDARD_SETS].map(([value, label]) => ({ value, label }))}
        bind:value={() => standard, setStandard}
      />{:else}<p class="self-center text-sm text-muted-foreground">
        Kingpin skips the Standard set.
      </p>{/if}
    <Select
      {@attach selectionMotion}
      label="Expert set"
      options={[
        { value: '', label: 'None' },
        ...[...EXPERT_SETS].map(([value, label]) => ({ value, label })),
      ]}
      bind:value={() => expert, setExpert}
    />
  </div>{:else}<p class="text-sm text-muted-foreground">
    The Wrecking Crew uses neither Standard nor Expert sets.
  </p>{/if}
{#snippet moduleSummary()}
  <strong>{moduleLabel}</strong>
  {#if recommendation}<span class="ob-caption">{recommendation}</span>{/if}
{/snippet}
{#snippet moduleOptions()}
  <div class="min-w-0 [&_label]:sr-only">
    <SearchField
      label="Search modular sets"
      bind:value={() => query, setQuery}
      onkeydown={(e) => {
        if (e.key === 'Enter') e.preventDefault();
      }}
      placeholder="Search by set or pack"
    />
  </div>
  <div class="my-2 grid max-h-44 divide-y overflow-y-auto overscroll-contain">
    {#each matches as s (s.setCode)}
      <Checkbox
        label={[s.setName, s.packName].filter(Boolean).join(' ')}
        checked={modules.includes(s.setCode)}
        onchange={(event) =>
          event.currentTarget.checked ? setModules([...modules, s.setCode]) : remove(s.setCode)}
      >
        {#snippet content()}
          {s.setName}
          <span class="text-xs font-normal text-muted-foreground">{s.packName}</span>
        {/snippet}
      </Checkbox>
    {/each}
    {#if !matches.length}<p class="py-2 text-sm text-muted-foreground" role="status">
        No matching sets.
      </p>{/if}
  </div>
{/snippet}
<Accordion
  items={[
    {
      id: 'modules',
      label: `${moduleLabel} ${recommendation}`.trim(),
      summary: moduleSummary,
      content: moduleOptions,
    },
  ]}
/>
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
