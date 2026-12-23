<script lang="ts">
  import { Dialog, Drawer } from '@chrisjobando/obando-ui/svelte';
  import { ArrowRightLeft, X } from '@lucide/svelte';
  import { fromAction } from 'svelte/attachments';

  import BuilderOverlayStyles from '@/components/builder/BuilderOverlayStyles.svelte';
  import { canMoveCopy } from '@/components/builder/useDeckBuilder';
  import CardDetails from '@/components/cards/CardDetails.svelte';
  import QuantityControl from '@/components/cards/QuantityControl.svelte';
  import { drawerInteractions } from '@/components/ui/dialogInteractions';
  import { MAX_SIDEBOARD } from '@/lib/deckRules';

  import type { Target } from '@/components/builder/useDeckBuilder';
  import type { useDeckBuilder } from '@/components/builder/useDeckBuilder.svelte.ts';
  import type { BuilderCard } from '@/lib/builder-data';

  type PoolSelection = {
    card: BuilderCard;
    drawer: boolean;
    trigger: HTMLButtonElement;
  };
  type Props = {
    builder: Pick<ReturnType<typeof useDeckBuilder>, 'dispatch' | 'draft' | 'saving' | 'target'>;
    counts: Record<Target, number>;
    max: number;
    onChange: (id: string, delta: 1 | -1, target: Target) => void;
    onClose: () => void;
    pickup: (node: HTMLElement) => { destroy(): void } | undefined;
    selection: PoolSelection;
    sideCount: number;
  };
  let { builder, counts, max, onChange, onClose, pickup, selection, sideCount }: Props = $props();
  let { dispatch, draft, saving, target } = $derived(builder);
  let { card, drawer, trigger } = $derived(selection);
  let other: Target = $derived(target === 'cards' ? 'sideboard' : 'cards');
  let label = $derived(target === 'cards' ? 'Deck' : 'Sideboard');
  let destination = $derived(other === 'cards' ? 'deck' : 'sideboard');
  let full = $derived(sideCount >= MAX_SIDEBOARD);

  let overlay1 = $state(true);

  $effect(() => {
    if ((drawer && !overlay1) || (!drawer && !overlay3)) {
      trigger.focus({ preventScroll: true });
      onClose();
    }
  });

  let overlay3 = $state(true);
</script>

<BuilderOverlayStyles />
{#snippet controls()}<div
    class="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t pt-3"
  >
    <div class="flex items-center gap-3">
      <strong class="text-sm">{label}</strong>
      <QuantityControl
        count={counts[target]}
        disabled={saving}
        disableInc={counts[target] >= max || (target === 'sideboard' && full)}
        name={card.name}
        onDec={() => onChange(card.id, -1, target)}
        onInc={() => onChange(card.id, 1, target)}
      ></QuantityControl>
    </div>
    <button
      class="mc-action disabled:opacity-60"
      disabled={saving || !canMoveCopy(draft, card.id, target, max)}
      onclick={() => dispatch({ type: 'move', cardId: card.id, from: target, max })}
      type="button"
    >
      <ArrowRightLeft aria-hidden="true" class="size-4"></ArrowRightLeft>
      Move one to {destination} ({counts[other]})
    </button>
    {#if full}<p class="w-full text-sm text-muted-foreground">
        Sideboard full ({MAX_SIDEBOARD}/{MAX_SIDEBOARD})
      </p>{/if}
  </div>{/snippet}
{#if drawer}<Drawer
    title={card.name}
    bind:open={
      () => overlay1,
      (next: boolean) => {
        overlay1 = next;
      }
    }
  >
    {#if overlay1}
      <div
        aria-describedby={undefined}
        class="mx-auto max-w-xl"
        data-pool-details
        data-builder-overlay="card-drawer"
        {@attach drawerInteractions}
      >
        <header>
          <h2>{card.name}</h2>
          <button
            type="button"
            aria-label="Close card details"
            class="ob-button mc-icon"
            data-variant="secondary"
            onclick={() => {
              overlay1 = false;
            }}
          >
            <X class="size-4"></X>
          </button>
        </header>
        <div class="grid gap-3 overflow-y-auto overscroll-contain p-4">
          <CardDetails {card}></CardDetails>
        </div>
        <div class="shrink-0 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {@render controls()}
        </div>
      </div>
    {/if}
  </Drawer>{:else}<Dialog
    title={card.name}
    bind:open={
      () => overlay3,
      (next: boolean) => {
        overlay3 = next;
      }
    }
  >
    {#if overlay3}
      <div
        aria-describedby={undefined}
        class="sm:max-w-2xl"
        data-pool-details
        data-builder-overlay="card"
        {@attach fromAction(pickup)}
      >
        <h2>{card.name}</h2>
        <CardDetails {card}></CardDetails>
        {@render controls()}
      </div>
    {/if}
  </Dialog>{/if}
