<script lang="ts">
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
    <select
      class="ob-control"
      disabled={!cards.length || selected.length >= 50}
      onchange={(event) => {
        const select = event.currentTarget;
        onChange([...selected, select.value]);
        select.value = '';
      }}
      value=""
    >
      <option disabled value="">
        {cards.length ? 'Choose a card…' : 'No cards to choose from'}
      </option>
      {#each cards as card (card.id)}<option disabled={names.has(card.name)} value={card.id}>
          {card.name}
        </option>{/each}
    </select>
  </label>
  {#if !!selected.length}<div class="flex flex-wrap gap-2">
      {#each selected as id (id)}<button
          aria-label={`Remove ${deck.cardLookup.get(id)?.name ?? id}`}
          class="ob-button gap-2 px-3 text-sm"
          data-variant="secondary"
          onclick={() => onChange(selected.filter((other) => other !== id))}
          type="button"
        >
          {deck.cardLookup.get(id)?.name ?? id}
          <X aria-hidden="true" class="size-4"></X>
        </button>{/each}
    </div>{/if}
</div>
