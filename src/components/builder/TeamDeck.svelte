<script lang="ts">
  import { ChevronDown } from '@lucide/svelte';
  import { untrack } from 'svelte';

  import type { SuggestionPlan } from '@/components/builder/suggestionPlan';

  let {
    blocked,
    onReserve,
    plan,
    seat,
  }: {
    blocked: boolean;
    onReserve: (id: string) => void;
    plan: SuggestionPlan;
    seat: SuggestionPlan['mine'];
  } = $props();
  let active = $derived(seat.id === plan.mine.id);
  let open = $state(untrack(() => active));
  let signature = $derived(seat.signatures.reduce((sum, card) => sum + card.quantity, 0));
  let total = $derived(seat.cards.reduce((sum, entry) => sum + entry.quantity, signature));
  let stamp = $derived(JSON.stringify([seat.cards, seat.reserved]));
  let previous = $state(untrack(() => stamp));
  let changed = $derived(previous !== stamp);
  $effect(() => {
    if (!changed) return;
    const latest = stamp;
    const timer = window.setTimeout(() => (previous = latest), 1000);
    return () => window.clearTimeout(timer);
  });
</script>

<details class="mc-disclosure border-b" bind:open>
  <summary
    class="data-[changed=true]:bg-muted motion-safe:transition-colors"
    data-changed={changed}
  >
    <span class="min-w-0 flex-1">
      {seat.name}
      {#if active}
        · Editing{/if} · {seat.aspects.join(' / ')}
      {#if changed}
        · Updated{/if}
    </span>
    <span>{total} cards</span>
    <ChevronDown aria-hidden="true" class="size-4"></ChevronDown>
  </summary>
  {#if open}
    {#if !seat.cards.length}<p>No chosen cards yet.</p>{/if}
    {#each plan.byName(seat) as { cardId, quantity } (cardId)}
      {const protectedCard = $derived(seat.reserved.includes(cardId))}
      <div
        class="flex items-center justify-between gap-2 py-1 data-[protected=true]:bg-muted motion-safe:transition-colors"
        data-protected={protectedCard}
      >
        <span>
          {quantity}× {plan.name(cardId)}
        </span>
        {#if active}<button
            aria-disabled={blocked}
            aria-label={`${protectedCard ? 'Unprotect' : 'Protect'} ${plan.name(cardId)}`}
            class="mc-action aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
            onclick={() => {
              if (!blocked) onReserve(cardId);
            }}
            type="button"
          >
            {protectedCard ? 'Unprotect' : 'Protect'}
          </button>{:else}{#if protectedCard}<span>Protected</span>{/if}{/if}
      </div>{/each}
    {#if !!signature}<p class="py-2 text-muted-foreground">
        Signature cards:&#32;
        {seat.signatures.map((card) => `${card.quantity}× ${card.name}`).join(', ')}.
      </p>{/if}
  {/if}
</details>
