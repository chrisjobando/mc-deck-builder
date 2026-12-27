<script lang="ts">
  import { ComparisonTable } from '@chrisjobando/obando-ui/svelte';

  import CardName from '@/components/builder/CardName.svelte';
  import ResourcePips from '@/components/cards/ResourcePips.svelte';
  import { formatCost, formatType } from '@/lib/cardFormatting';
  import { printedIcons } from '@/lib/openingHand';

  import type { ComparisonField } from '@chrisjobando/obando-ui/svelte';

  import type { SuggestionPlan } from '@/components/builder/suggestionPlan';

  type Item = (typeof items)[number];

  const fields: ComparisonField<Item>[] = [
    { label: 'Card', value: ({ card }) => card.name, cell: cardName },
    { label: 'Type', value: (item) => item.type },
    { label: 'Cost', value: (item) => item.cost },
    { label: 'Resources', value: ({ card }) => printedIcons(card), cell: resources },
    { label: 'Role', value: (item) => item.role },
    { label: 'Collection', value: (item) => item.collection },
  ];
  let { from, plan, to }: { from: string; plan: SuggestionPlan; to: string } = $props();
  const items = $derived(
    [from, to].flatMap((id) => {
      const details = id && plan.compare(id);
      if (!details) return [];
      const { card, roles, supply, uniqueInUse, used } = details;
      let collection =
        supply === null ? 'Collection not tracked' : `${used} in use · ${supply} total supply`;
      if (card.isUnique) collection += uniqueInUse ? ' · Unique title in use' : ' · Unique';
      return [
        {
          id,
          label: id === from ? 'Before' : 'After',
          card,
          type: formatType(card.type),
          cost: formatCost(card.cost) ?? '—',
          role: roles.join(', ') || 'Other',
          collection,
        },
      ];
    })
  );
</script>

{#snippet cardName({ card }: Item)}
  <CardName {card} />
{/snippet}

{#snippet resources({ card }: Item)}
  <p class="flex flex-wrap gap-1"><ResourcePips {card} showLabels /></p>
{/snippet}

{#if items.length === 2}
  <ComparisonTable
    {fields}
    itemLabel={(item) => item.label}
    {items}
    label={`Compare ${items[0].card.name} and ${items[1].card.name}`}
  />
{:else}
  {#each items as item (item.id)}
    <section class="min-w-0 space-y-1">
      <h4 class="font-semibold">{item.label}</h4>
      {@render cardName(item)}
      <p>{item.type} · Cost {item.cost}</p>
      {@render resources(item)}
      <p>Role: {item.role}</p>
      <p class="text-muted-foreground">{item.collection}</p>
    </section>
  {/each}
{/if}
