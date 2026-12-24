<script lang="ts">
  import { CircleCheck } from '@lucide/svelte';

  import AnimatedValue from '@/components/ui/AnimatedValue.svelte';
  import { MAX_DECK_SIZE, MIN_DECK_SIZE } from '@/lib/deckRules';

  import type { ValidationResult } from '@/lib/deckRules';

  let { validation }: { validation: ValidationResult } = $props();
</script>

<span
  aria-atomic="true"
  aria-live="polite"
  class="flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap tabular-nums"
  data-deck-total
  title={`${MIN_DECK_SIZE}–${MAX_DECK_SIZE} cards`}
>
  <span><AnimatedValue value={validation.totalCards} /> / {MAX_DECK_SIZE}</span>
  <span class="sr-only"> cards, minimum {MIN_DECK_SIZE}</span>
  {#if validation.valid}<span title="Legal deck">
      <CircleCheck aria-hidden="true" class="size-4 text-(--ob-success)"></CircleCheck>
      <span class="sr-only">Legal deck</span>
    </span>{/if}
</span>
