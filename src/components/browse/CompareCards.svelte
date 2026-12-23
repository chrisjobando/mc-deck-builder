<script lang="ts">
  import { Dialog } from '@chrisjobando/obando-ui/svelte';
  import { X } from '@lucide/svelte';

  import CardDetails from '@/components/cards/CardDetails.svelte';
  import ResourcePips from '@/components/cards/ResourcePips.svelte';
  import { dialogLayout } from '@/components/decks/dialogLayout';

  import type { BrowseCard } from '@/lib/builder-data';
  let { cards, onChange }: { cards: BrowseCard[]; onChange: (cards: BrowseCard[]) => void } =
    $props();
  let open = $state(false);
</script>

<div class="ob-surface mc-panel sticky top-20 z-10 flex flex-wrap items-center gap-2 p-3">
  <div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-3" role="status">
    {#if !cards.length}<span class="text-sm">Choose two cards</span>{/if}
    {#each cards as card (card.id)}<button
        aria-label={`Remove ${card.name} from comparison`}
        class="mc-action min-w-0 max-w-full"
        onclick={() => onChange(cards.filter((chosen) => chosen.id !== card.id))}
        type="button"
      >
        <span class="truncate">{card.name}</span><X aria-hidden="true" class="size-4 shrink-0" />
      </button>{/each}
  </div>
  <button
    class="ob-button"
    disabled={cards.length !== 2}
    onclick={() => (open = true)}
    type="button"
  >
    Compare ({cards.length}/2)
  </button>
</div>
<Dialog bind:open title="Compare cards">
  <div class="grid grid-cols-2 gap-3 sm:gap-6" {@attach dialogLayout({ wide: true })}>
    {#each cards as card (card.id)}<section class="min-w-0 space-y-3 [overflow-wrap:anywhere]">
        <h3 class="font-semibold">{card.name}</h3>
        <CardDetails {card} stacked>
          <div class="flex flex-wrap gap-2 text-sm"><ResourcePips {card} showLabels /></div>
        </CardDetails>
        <p class="text-xs text-muted-foreground">{card.packs.join(' · ')}</p>
      </section>{/each}
  </div>
</Dialog>
