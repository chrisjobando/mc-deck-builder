<script lang="ts">
  import CardRowName from '@/components/cards/CardRowName.svelte';
  import CardStats from '@/components/cards/CardStats.svelte';
  import QuantityControl from '@/components/cards/QuantityControl.svelte';
  import ResourcePips from '@/components/cards/ResourcePips.svelte';
  import { displayAspect, formatCost, formatType } from '@/lib/cardFormatting';
  import { cn } from '@/lib/utils';

  import type { Peek } from '@/components/builder/CardPeek';
  import type { Target } from '@/components/builder/useDeckBuilder';
  import type { BuilderCard } from '@/lib/builder-data';
  import type { TeamCard } from '@/lib/sessionBuild';

  type Props = {
    card: BuilderCard;
    count: number;
    disabled: boolean;
    full: boolean;
    inDeck: boolean;
    inMain: number;
    limit: number;
    max: number;
    onChange: (id: string, delta: 1 | -1, target: Target) => void;
    onOpen: (card: BuilderCard, trigger: HTMLButtonElement) => void;
    onPeek: (peek: Peek | null) => void;
    owned: number | null;
    ownedOnly: boolean;
    shared?: TeamCard;
    target: Target;
  };
  let {
    card,
    count,
    disabled,
    full,
    inDeck,
    inMain,
    limit,
    max,
    onChange,
    onOpen,
    onPeek,
    owned,
    ownedOnly,
    shared,
    target,
  }: Props = $props();
  let aspect = $derived(displayAspect(card));
  let color = $derived(`var(--color-aspect-${aspect.toLowerCase()})`);
  let type = $derived(formatType(card.type));
</script>

<li
  class={cn(
    'flex items-center gap-2 border-l-4 border-l-transparent pr-2 hover:bg-muted focus-within:bg-muted pointer-coarse:py-1',
    count > 0 && 'bg-secondary/50'
  )}
  onfocusout={(event) => {
    if (
      !(event.relatedTarget instanceof Node) ||
      !event.currentTarget.contains(event.relatedTarget)
    )
      onPeek(null);
  }}
  onfocusin={(event) => {
    if (event.target instanceof Element && event.target.matches(':focus-visible'))
      onPeek({ card, row: event.currentTarget });
  }}
  onpointercancel={() => onPeek(null)}
  onpointerenter={(event) => {
    if (event.pointerType !== 'touch') onPeek({ card, row: event.currentTarget });
  }}
  onpointerleave={() => onPeek(null)}
  style={Object.entries({ borderLeftColor: inDeck ? color : undefined })
    .filter(([, value]) => value != null)
    .map(
      ([key, value]) =>
        `${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}:${typeof value === 'number' ? `${value}px` : value}`
    )
    .join(';')}
>
  <button
    aria-haspopup="dialog"
    class="flex min-h-10 min-w-0 flex-1 items-center gap-2 py-1 pl-2 text-left text-sm focus-visible:-outline-offset-2"
    onclick={(event) => onOpen(card, event.currentTarget)}
    type="button"
  >
    <span
      class="grid size-6 shrink-0 place-items-center rounded-md border bg-background text-xs font-bold tabular-nums empty:invisible"
    >
      {#if card.cost !== null}
        <span class="sr-only">Cost </span>
        {formatCost(card.cost)}
      {/if}
    </span>
    <span
      class="flex min-w-0 flex-1 flex-col gap-1 self-stretch @xl:flex-row @xl:items-center @xl:gap-2"
    >
      <span
        class="mc-pool-name relative isolate flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1 self-stretch font-semibold leading-tight"
        data-pool-card={card.id}
      >
        <CardRowName {card}></CardRowName>
        <CardStats {card} compact></CardStats>
      </span>
      <span class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span class="w-auto @xl:w-16" title={type}>
          {card.type === 'player_side_scheme' ? 'PSS' : type}
        </span>
        <span class="flex items-center gap-0.5 text-sm leading-none text-foreground @xl:w-10">
          <ResourcePips {card}></ResourcePips>
        </span>
        <span class="text-[0.6875rem] font-medium uppercase tabular-nums @xl:w-9">
          Max {max}
        </span>
        {#if ownedOnly}<span
            class="text-xs tabular-nums"
            title={`Additional copies allowed in the ${target === 'cards' ? 'deck' : 'sideboard'}`}
          >
            Can add {Math.max(0, limit - count)}
          </span>{/if}
        {#if shared}<span
            class="max-w-32 text-xs font-medium tabular-nums [overflow-wrap:anywhere]"
          >
            {Math.max(0, shared.remaining - inMain)} of {shared.copies} left
            {#if shared.uniqueWith.length > 0}<span class="block text-foreground">
                Unique · {shared.uniqueWith.join(', ')}
              </span>{/if}
          </span>{:else}{#if owned !== null}<span
              class="mc-badge justify-center tabular-nums @xl:w-16"
              data-size="xs"
            >
              {owned} owned
            </span>{/if}{/if}
      </span>
    </span>
  </button>
  <QuantityControl
    {count}
    {disabled}
    disableInc={full || count >= limit}
    layout="pool"
    name={card.name}
    onDec={() => onChange(card.id, -1, target)}
    onInc={() => onChange(card.id, 1, target)}
  ></QuantityControl>
</li>
