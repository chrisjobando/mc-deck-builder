<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Checkbox } from '@chrisjobando/obando-ui/svelte';
  import { SvelteMap, SvelteSet } from 'svelte/reactivity';

  import { compareCardNames, costBucket } from '@/lib/cardFormatting';
  import { drawOdds, percentage, printedIcons } from '@/lib/openingHand';

  import type { BuilderCard } from '@/lib/builder-data';

  function toggle<T>(values: Set<T>, item: T) {
    const next = new SvelteSet(values);
    if (next.has(item)) next.delete(item);
    else next.add(item);
    return next;
  }
  let { pile, size }: { pile: BuilderCard[]; size: number } = $props();
  let draws = $derived(size);
  const selected = new SvelteSet<string>();
  function setSelected(value: ReadonlySet<string>) {
    const next = [...value];
    selected.clear();
    for (const name of next) selected.add(name);
  }
  let { expensive, multi, titles } = $derived.by(() => {
    const counts = new SvelteMap<string, number>();
    for (const card of pile) counts.set(card.name, (counts.get(card.name) ?? 0) + 1);
    return {
      expensive: pile.filter((card) => costBucket(card) === 4).length,
      multi: pile.filter((card) => printedIcons(card) >= 2).length,
      titles: [...counts].sort(([a], [b]) => compareCardNames(a, b)),
    };
  });
  let groups = $derived(titles.filter(([name]) => selected.has(name)).map(([, copies]) => copies));
  let chance = $derived((copies: number) => drawOdds(pile.length, draws, [copies]));
</script>

<div class="flex flex-wrap items-center justify-between gap-2">
  <label class="flex items-center gap-2 font-medium">
    Cards drawn
    <select {@attach selectionMotion} class="ob-control w-20" bind:value={draws}>
      {#each pile as _, i (i)}<option value={i + 1}>
          {i + 1}
        </option>{/each}
    </select>
  </label>
  <button
    class="mc-action"
    disabled={!selected.size}
    onclick={() => setSelected(new Set())}
    type="button"
  >
    Clear ({selected.size})
  </button>
</div>
<div class="space-y-1 rounded-lg bg-secondary px-3 py-2" role="status">
  {#if selected.size > 0}<p class="flex items-center justify-between gap-3 font-semibold">
      At least one of each selected title
      <strong class="text-xl tabular-nums">
        {percentage(drawOdds(pile.length, draws, groups))}
      </strong>
    </p>{:else}<p class="font-semibold">
      Select titles to see the odds of drawing them together.
    </p>{/if}
  <p>Fresh shuffle, before any mulligan.</p>
</div>
<div class="min-h-32 overflow-y-auto overscroll-contain">
  <dl class="mb-2 flex flex-wrap justify-between gap-x-4 gap-y-1 tabular-nums">
    <div class="flex gap-2">
      <dt>At least one card costing 4+</dt>
      <dd class="font-semibold">{percentage(chance(expensive))}</dd>
    </div>
    <div class="flex gap-2">
      <dt>No card with 2+ printed icons</dt>
      <dd class="font-semibold">{percentage(1 - chance(multi))}</dd>
    </div>
  </dl>
  <div
    class="sticky top-0 z-10 flex justify-between border-b bg-card py-2 text-xs font-semibold text-muted-foreground"
  >
    <span>{titles.filter(([, copies]) => copies === 1).length} single-copy titles</span>
    <span>At least one</span>
  </div>
  <div
    class="grid divide-y [&>label]:px-1 [&>label]:hover:bg-muted [&>label]:has-checked:bg-secondary [&>label>span]:min-w-0 [&>label>span]:flex-1"
  >
    {#each titles as [name, copies] (name)}
      {const odds = $derived(percentage(chance(copies)))}
      <Checkbox
        label={`${name} ×${copies} ${odds}`}
        checked={selected.has(name)}
        class="scroll-mt-12"
        onchange={() => setSelected(toggle(selected, name))}
      >
        {#snippet content()}
          <span class="flex items-center gap-2">
            <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{name}</span>
            <span class="text-muted-foreground">×{copies}</span>
            <span class="w-16 text-right tabular-nums">{odds}</span>
          </span>
        {/snippet}
      </Checkbox>
    {/each}
  </div>
</div>
