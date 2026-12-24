<script lang="ts">
  import { Dialog } from '@chrisjobando/obando-ui/svelte';
  import { Check, ChevronRight } from '@lucide/svelte';

  import { dialogInteractions } from '@/components/ui/dialogInteractions';

  import type { DeckOwnership } from '@/lib/deckLibrary';

  import { resolve } from '$app/paths';
  let { name, ownership }: { name: string; ownership: DeckOwnership } = $props();
  let open = $state(false);
  const count = $derived(
    ownership?.missing?.reduce((sum, card) => sum + card.quantity - card.owned, 0) ?? 0
  );
  const label = $derived(
    [
      ownership?.missingHero && 'hero kit',
      count > 0 && `${count} ${count === 1 ? 'copy' : 'copies'}`,
    ]
      .filter(Boolean)
      .join(' + ')
  );
</script>

{#if ownership}
  {#if ownership.unavailable}<p class="text-sm text-muted-foreground">
      Collection check unavailable
    </p>
  {:else if !count && !ownership.missingHero}<p class="flex items-center gap-1 text-sm font-medium">
      <Check aria-hidden="true" class="size-4" /> All cards owned
    </p>
  {:else}
    <button class="mc-action relative text-sm" onclick={() => (open = true)} type="button">
      Missing {label}<span class="sr-only"> for {name}</span><ChevronRight
        aria-hidden="true"
        class="size-4 shrink-0"
      />
    </button>
    <Dialog bind:open title="Missing from your collection">
      <div class="space-y-3" {@attach dialogInteractions}>
        <p class="[overflow-wrap:anywhere]">
          {name} · Includes the hero kit, main deck and sideboard. Reprints count together.
        </p>
        <ul class="max-h-[60dvh] divide-y overflow-y-auto overscroll-contain text-sm">
          {#if ownership.missingHero}<li class="py-3">
              <strong>{ownership.missingHero.name} hero kit</strong>
              <p class="text-muted-foreground">{ownership.missingHero.pack}</p>
            </li>{/if}
          {#each ownership.missing as card (card.id)}<li class="space-y-1 py-3">
              <div class="flex flex-wrap justify-between gap-x-3">
                <strong>{card.name}</strong><span class="tabular-nums">
                  {card.owned} of {card.quantity} owned
                </span>
              </div>
              <p class="text-muted-foreground">
                {card.products
                  .map((pack) => `${pack.name} ×${pack.copies}${pack.owned ? ' (owned)' : ''}`)
                  .join(' · ') || 'Pack information unavailable'}
              </p>
            </li>{/each}
        </ul>
        <a class="mc-action self-start" href={resolve('/collection')}>Manage collection</a>
      </div>
    </Dialog>
  {/if}
{/if}
