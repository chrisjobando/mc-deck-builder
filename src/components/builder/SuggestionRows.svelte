<script lang="ts">
  import { Button } from '@chrisjobando/obando-ui/svelte';

  import CardName from '@/components/builder/CardName.svelte';
  import AspectChip from '@/components/cards/AspectChip.svelte';
  import { displayAspect, formatCost, formatType } from '@/lib/cardFormatting';

  import type { SuggestionPlan } from '@/components/builder/suggestionPlan';

  let {
    blocked,
    dismiss,
    options,
    preview,
  }: {
    blocked: boolean;
    dismiss: (id: string) => void;
    options: ReturnType<SuggestionPlan['options']>;
    preview: (id: string) => void;
  } = $props();
</script>

<ol class="divide-y">
  {#each options as { card, reason } (card.id)}<li
      class="flex flex-wrap items-center gap-x-3 gap-y-1 py-3"
    >
      <div class="min-w-0 flex-[1_1_15rem] space-y-1">
        <div class="flex flex-wrap items-center gap-1.5">
          <CardName {card}></CardName>
          <AspectChip aspect={displayAspect(card)} size="xs"></AspectChip>
          <span class="text-xs">
            {formatType(card.type)}
            {#if card.cost !== null}{` · Cost ${formatCost(card.cost)}`}{/if}
          </span>
        </div>
        <p class="text-muted-foreground">{reason}</p>
      </div>
      <div class="ml-auto flex items-center gap-3">
        <button
          aria-label={`Dismiss ${card.name}`}
          class="mc-action"
          disabled={blocked}
          onclick={() => dismiss(card.id)}
          type="button"
        >
          Dismiss
        </button>
        <Button
          aria-label={`Preview ${card.name}`}
          disabled={blocked}
          onclick={() => preview(card.id)}
          variant="secondary"
        >
          Preview
        </Button>
      </div>
    </li>{/each}
</ol>
