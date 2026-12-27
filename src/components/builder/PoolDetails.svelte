<script lang="ts">
  import { Button, Dialog, Drawer } from '@chrisjobando/obando-ui/svelte';
  import { ArrowRightLeft, X } from '@lucide/svelte';
  import { fromAction } from 'svelte/attachments';

  import BuilderOverlayStyles from '@/components/builder/BuilderOverlayStyles.svelte';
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
    builder: Pick<ReturnType<typeof useDeckBuilder>, 'saving' | 'target'>;
    canMove: (card: BuilderCard, from: Target) => boolean;
    copyLimit: (card: BuilderCard, target: Target, transfer?: boolean) => number;
    counts: Record<Target, number>;
    onChange: (id: string, delta: 1 | -1, target: Target) => void;
    onClose: () => void;
    onMove: (card: BuilderCard, from: Target) => void;
    pickup: (node: HTMLElement) => { destroy(): void } | undefined;
    selection: PoolSelection;
    sideCount: number;
  };
  let {
    builder,
    counts,
    canMove,
    copyLimit,
    onChange,
    onMove,
    onClose,
    pickup,
    selection,
    sideCount,
  }: Props = $props();
  let { saving, target } = $derived(builder);
  let { card, drawer, trigger } = $derived(selection);
  let other: Target = $derived(target === 'cards' ? 'sideboard' : 'cards');
  let label = $derived(target === 'cards' ? 'Deck' : 'Sideboard');
  let destination = $derived(other === 'cards' ? 'deck' : 'sideboard');
  let full = $derived(sideCount >= MAX_SIDEBOARD);
  let max = $derived(copyLimit(card, target));

  let open = $state(true);
  function closed() {
    trigger.focus({ preventScroll: true });
    onClose();
  }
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
      disabled={saving || !canMove(card, target)}
      onclick={() => onMove(card, target)}
      type="button"
    >
      <ArrowRightLeft aria-hidden="true" class="size-4"></ArrowRightLeft>
      Move one to {destination} ({counts[other]})
    </button>
    {#if full}<p class="w-full text-sm text-muted-foreground">
        Sideboard full ({MAX_SIDEBOARD}/{MAX_SIDEBOARD})
      </p>{/if}
    <p class="w-full text-sm text-muted-foreground">
      {Math.max(0, max - counts[target])} more can be added to the {label.toLowerCase()}.
    </p>
  </div>{/snippet}
{#if drawer}
  <Drawer title={card.name} bind:open onclose={closed}>
    <div
      class="mx-auto max-w-xl"
      data-pool-details
      data-builder-overlay="card-drawer"
      {@attach drawerInteractions}
    >
      <header>
        <h2>{card.name}</h2>
        <Button
          aria-label="Close card details"
          class="mc-icon"
          variant="secondary"
          onclick={() => (open = false)}
        >
          <X class="size-4"></X>
        </Button>
      </header>
      <div class="grid gap-3 overflow-y-auto overscroll-contain p-4">
        <CardDetails {card}></CardDetails>
      </div>
      <div class="shrink-0 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {@render controls()}
      </div>
    </div>
  </Drawer>
{:else}
  <Dialog title={card.name} bind:open onclose={closed}>
    <div
      class="sm:max-w-2xl"
      data-pool-details
      data-builder-overlay="card"
      {@attach fromAction(pickup)}
    >
      <h2>{card.name}</h2>
      <CardDetails {card}></CardDetails>
      {@render controls()}
    </div>
  </Dialog>{/if}
