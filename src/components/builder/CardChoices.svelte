<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Button } from '@chrisjobando/obando-ui/svelte';
  import { X } from '@lucide/svelte';

  import type { BuilderCard } from '@/lib/builder-data';
  import type { GuideDeck } from '@/lib/deckStrategy';

  let {
    cards,
    deck,
    label,
    onChange,
    selected,
  }: {
    cards: BuilderCard[];
    deck: GuideDeck;
    label: string;
    onChange: (ids: string[]) => void;
    selected: string[];
  } = $props();
  let names = $derived(new Set(selected.map((id) => deck.cardLookup.get(id)?.name)));
</script>

<div class="space-y-2">
  <label class="ob-field">
    <span class="text-sm font-semibold">{label}</span>
    <!-- This adds an item, not a persistent selection. Reset even while the picker has focus. -->
    <select
      {@attach selectionMotion}
      class="ob-control"
      disabled={!cards.length || selected.length >= 50}
      onchange={({ currentTarget }) => {
        onChange([...selected, currentTarget.value]);
        currentTarget.value = '';
      }}
      value=""
    >
      <option disabled value="">
        {cards.length ? 'Choose a card…' : 'No cards to choose from'}
      </option>
      {#each cards as card (card.id)}
        <option disabled={names.has(card.name)} value={card.id}>{card.name}</option>
      {/each}
    </select>
  </label>
  {#if !!selected.length}<div class="flex flex-wrap gap-2">
      {#each selected as id (id)}<Button
          aria-label={`Remove ${deck.cardLookup.get(id)?.name ?? id}`}
          class="gap-2 px-3 text-sm"
          variant="secondary"
          onclick={() => onChange(selected.filter((other) => other !== id))}
        >
          {deck.cardLookup.get(id)?.name ?? id}
          <X aria-hidden="true" class="size-4"></X>
        </Button>{/each}
    </div>{/if}
</div>
