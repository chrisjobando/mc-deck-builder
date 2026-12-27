<script module lang="ts">
  import { createRawSnippet } from 'svelte';

  import { printedResources } from '@/lib/cardFormatting';

  import type { RadioOption } from '@chrisjobando/obando-ui/svelte';

  import type { CardTileCard, PrintedResources } from '@/components/cards/types';

  export type { CardTileCard };

  function copyOption(copy: PrintedResources, position: number): RadioOption {
    const resources = printedResources(copy);
    const labels = resources.map(({ text }) => text).join(', ');
    const pips = resources.map(({ glyphs }) => glyphs).join('');

    return {
      value: String(position),
      label: `Copy ${position + 1}: ${labels || 'No printed resources'}`,
      // Only the numeric position and fixed glyphs enter the decorative markup.
      content: createRawSnippet(() => ({
        render: () =>
          `<span aria-hidden="true" class="grid min-h-11 min-w-4 content-center gap-0.5 text-center leading-none tabular-nums">
            ${position + 1}<span class="marvel-glyph text-base">${pips}</span>
          </span>`,
      })),
    };
  }

  function portal(node: HTMLElement) {
    (node.closest('dialog') ?? document.body).append(node);
    return () => node.remove();
  }
</script>

<script lang="ts">
  import { Button, Dialog, RadioGroup } from '@chrisjobando/obando-ui/svelte';
  import { Plus } from '@lucide/svelte';
  import { onMount } from 'svelte';
  import { fromAction } from 'svelte/attachments';

  import AspectChip from '@/components/cards/AspectChip.svelte';
  import CardDetails from '@/components/cards/CardDetails.svelte';
  import CardImage from '@/components/cards/CardImage.svelte';
  import {
    cardPreviewPosition,
    createCardPreviewLifecycle,
  } from '@/components/cards/cardPreviewLifecycle';
  import CardStats from '@/components/cards/CardStats.svelte';
  import ResourcePips from '@/components/cards/ResourcePips.svelte';
  import TypeChip from '@/components/cards/TypeChip.svelte';
  import { useCardPickup } from '@/components/cards/useCardPickup.svelte.ts';
  import { displayAspect, formatCardText, formatTraits } from '@/lib/cardFormatting';
  import { cn } from '@/lib/utils';

  import type { Snippet } from 'svelte';

  let {
    action,
    card,
    children,
    class: className,
    copies,
    count,
    countLabel = 'deck',
    disabled,
    inline,
    onAdd,
    ownedPackNames,
    packs,
    selectedPacks,
    showCaption,
    showSetQuantity,
  }: {
    action?: Snippet;
    card: CardTileCard;
    children?: Snippet;
    class?: string;
    copies?: readonly (CardTileCard & PrintedResources)[];
    count?: number;
    countLabel?: 'deck' | 'sideboard' | 'extra set';
    disabled?: boolean;
    inline?: boolean;
    onAdd?: (card: CardTileCard) => void;
    ownedPackNames?: ReadonlySet<string>;
    packs?: readonly { name: string; quantity: number }[];
    selectedPacks?: ReadonlySet<string>;
    showCaption?: boolean;
    showSetQuantity?: boolean;
  } = $props();
  const copyName = $props.id();
  const previewId = `${copyName}-preview`;
  let open = $state(false);
  let preview = $state(false);
  let index = $state(0);
  let canHover = $state(false);
  let trigger: HTMLButtonElement | undefined = $state();
  let previewBox: HTMLDivElement | undefined = $state();
  let triggerHovered = false;
  let previewHovered = false;
  let triggerFocused = false;
  let previewFocused = false;
  let position = $state({ left: 0, top: 0 });
  const lifecycle = createCardPreviewLifecycle({
    canShow: () => canHover && !open && !trigger?.closest('[aria-hidden="true"]'),
    engaged: previewEngaged,
    isVisible: () => preview,
    setVisible: (value) => (preview = value),
  });
  const pickup = useCardPickup({ trigger: () => trigger, open: () => open });
  const inDeck = $derived(count && count > 0 ? count : 0);
  const stackSize = $derived(copies?.length ?? card.quantity);
  const included = $derived(
    selectedPacks?.size ? packs?.filter(({ name }) => selectedPacks.has(name)) : packs
  );
  const acrossPacks = $derived(!!included && included.length > 1);
  const quantity = $derived(
    acrossPacks ? included!.reduce((sum, pack) => sum + pack.quantity, 0) : stackSize
  );
  const ownership = $derived.by(() => {
    if (!ownedPackNames?.size || !packs?.length) return null;
    const total = packs.reduce((sum, pack) => sum + pack.quantity, 0);
    const owned = packs.reduce(
      (sum, pack) => sum + (ownedPackNames.has(pack.name) ? pack.quantity : 0),
      0
    );
    return `${owned} of ${total} owned`;
  });
  const active = $derived(copies?.[index]);
  const stacked = $derived(copies && stackSize > 1 && !acrossPacks);
  const countDescription = $derived(
    inDeck
      ? `, ${inDeck} in ${countLabel}`
      : acrossPacks
        ? `, ${quantity} copies across ${included!.length} packs`
        : stacked
          ? `, ${quantity} copies`
          : ''
  );

  onMount(() => {
    const query = window.matchMedia('(hover: hover) and (pointer: fine)');
    const update = () => {
      canHover = query.matches;
      if (!canHover) hidePreview();
    };
    update();
    query.addEventListener('change', update);
    return () => {
      query.removeEventListener('change', update);
      lifecycle.destroy();
    };
  });
  $effect(() => {
    if (!preview || !trigger || !previewBox) return;
    const next = cardPreviewPosition(
      trigger.getBoundingClientRect(),
      previewBox.getBoundingClientRect(),
      { width: innerWidth, height: innerHeight },
      !!children
    );
    if (next === null) return hidePreview();
    position = next;
  });
  function previewEngaged() {
    return triggerHovered || previewHovered || triggerFocused || previewFocused;
  }
  function showPreview() {
    lifecycle.show();
  }
  function hidePreview() {
    previewHovered = false;
    previewFocused = false;
    lifecycle.hide();
  }
  function leavePreview() {
    lifecycle.leave();
  }
  function enterTrigger(event: PointerEvent) {
    if (event.pointerType === 'touch') return;
    triggerHovered = true;
    showPreview();
  }
  function leaveTrigger(event: PointerEvent) {
    if (event.pointerType === 'touch') return;
    triggerHovered = false;
    leavePreview();
  }
  function focusTrigger() {
    triggerFocused = true;
    previewFocused = false;
    showPreview();
  }
  function blurTrigger(event: FocusEvent) {
    triggerFocused = false;
    previewFocused =
      event.relatedTarget instanceof Node && !!previewBox?.contains(event.relatedTarget);
    if (previewFocused) {
      lifecycle.cancelClose();
    } else {
      leavePreview();
    }
  }
  function enterPreview(event: PointerEvent) {
    if (event.pointerType === 'touch') return;
    previewHovered = true;
    lifecycle.cancelClose();
  }
  function exitPreview(event: PointerEvent) {
    if (event.pointerType === 'touch') return;
    previewHovered = false;
    leavePreview();
  }
  function focusPreview() {
    previewFocused = true;
    lifecycle.cancelClose();
  }
  function blurPreview(event: FocusEvent) {
    previewFocused =
      event.relatedTarget instanceof Node && !!previewBox?.contains(event.relatedTarget);
    triggerFocused =
      event.relatedTarget instanceof Node && !!trigger?.contains(event.relatedTarget);
    leavePreview();
  }
  function details() {
    index = 0;
    hidePreview();
    open = true;
  }
  function stackStyle(position: number) {
    const depth = open && position > index ? position - 1 : position;
    return `--depth:${depth};--offset:${depth * Math.min(4, 12 / Math.max(1, stackSize - 1))}px`;
  }
</script>

<svelte:window
  onscroll={hidePreview}
  onresize={hidePreview}
  onkeydown={(event) => {
    if (event.key === 'Escape') hidePreview();
  }}
/>

<svelte:element this={inline ? 'span' : 'div'} class="relative min-w-0">
  <button
    aria-haspopup="dialog"
    aria-describedby={preview && !open ? previewId : undefined}
    aria-label={children
      ? undefined
      : `${card.name} — open details${countDescription}${ownership ? `, ${ownership}` : ''}`}
    class={cn(
      'group relative block w-full rounded-lg text-left focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ring',
      disabled && 'opacity-60',
      className
    )}
    bind:this={trigger}
    onclick={details}
    onpointerenter={enterTrigger}
    onpointerleave={leaveTrigger}
    onfocus={focusTrigger}
    onblur={blurTrigger}
    type="button"
  >
    {#if children}
      {@render children()}
    {:else}
      {#if copies}
        <div class="mc-card-stack" data-lifted={open}>
          {#each copies as copy, position (`${copy.id}-${position}`)}
            <div
              aria-hidden="true"
              class="mc-stack-copy"
              data-current={index === position}
              style={stackStyle(position)}
            >
              <CardImage card={copy} class="w-full" compact />
            </div>
          {/each}
        </div>
      {:else}
        <CardImage {card} class="w-full" compact selected={inDeck > 0} />
      {/if}
      {#if !showCaption && (inDeck > 0 || showSetQuantity)}
        <span class="mc-count absolute right-2 bottom-2">×{inDeck || quantity}</span>
      {/if}
      {#if showCaption}
        <span class="mt-2 flex items-baseline gap-2 text-sm font-semibold">
          <span class="min-w-0 flex-1 leading-snug break-words group-hover:text-ring">
            {card.name}
          </span>
          {#if showSetQuantity || inDeck > 0}
            <span
              class={cn(
                'mc-count px-1.5',
                !inDeck && 'border-border bg-card text-muted-foreground'
              )}
            >
              ×{inDeck || quantity}
            </span>
          {/if}
        </span>
      {/if}
    {/if}
    {#if ownership}<span class="block text-xs font-medium text-muted-foreground tabular-nums">
        {ownership}
      </span>{/if}
  </button>
  {#if onAdd && !disabled}
    <Button
      aria-label={`Add ${card.name} to deck`}
      class="mc-icon absolute top-1.5 right-1.5"
      onclick={() => onAdd?.(card)}
    >
      <Plus class="size-4" />
    </Button>
  {/if}
  {@render action?.()}
</svelte:element>

{#if preview && !open}
  <div
    bind:this={previewBox}
    {@attach portal}
    role="tooltip"
    id={previewId}
    onpointerenter={enterPreview}
    onpointerleave={exitPreview}
    onfocusin={focusPreview}
    onfocusout={blurPreview}
    class="pointer-events-auto fixed z-50 max-h-[calc(100dvh-16px)] w-80 max-w-[calc(100vw-1rem)] space-y-2 overflow-y-auto overscroll-contain rounded-lg border bg-card p-4 text-card-foreground shadow-lg [overflow-wrap:anywhere]"
    style:left={`${position.left}px`}
    style:top={`${position.top}px`}
  >
    <div class="flex flex-wrap items-center gap-1.5">
      <AspectChip aspect={displayAspect(card)} size="xs" /><TypeChip size="xs" type={card.type} />
      {#if card.isUnique}<span class="mc-badge" data-size="xs">Unique</span>{/if}
      {#if inDeck}<span class="mc-count">×{inDeck} in {countLabel}</span>{/if}
    </div>
    <div class="text-sm font-semibold">{card.name}</div>
    <CardStats {card} />
    {#if formatTraits(card.traits).length}<div class="text-sm text-muted-foreground italic">
        {formatTraits(card.traits).join(' · ')}
      </div>{/if}
    {#if card.text}
      <!-- eslint-disable-next-line svelte/no-at-html-tags -- Card rules markup uses the shared formatter. -->
      <div class="text-sm leading-relaxed text-foreground">{@html formatCardText(card.text)}</div>
    {/if}
  </div>
{/if}

<Dialog bind:open title={card.name}>
  {#if open}
    <div class="mc-card-dialog min-w-0 space-y-4" {@attach fromAction(pickup.destination)}>
      <CardDetails card={active ?? card} count={inDeck} {countLabel}>
        {#if stacked && copies}
          <div class="min-w-0 space-y-2">
            <RadioGroup
              label="Inspect copies"
              name={copyName}
              class="grid grid-cols-1 [--ob-space-3:4px] [&>legend]:sr-only"
              segmented={copies.length <= 4}
              bind:value={() => String(index), (value: string) => (index = Number(value))}
              options={copies.map(copyOption)}
            />
            <div
              aria-live="polite"
              class="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm"
            >
              <span class="text-muted-foreground tabular-nums">
                Copy {index + 1} of {copies.length}
              </span>
              <ResourcePips card={copies[index]} showLabels />
            </div>
          </div>
        {/if}
        {#if acrossPacks && active}<div class="flex flex-wrap justify-center gap-2 text-sm">
            <ResourcePips card={active} showLabels />
          </div>{/if}
      </CardDetails>
      {#if packs?.length}
        <section aria-label="Available in" class="min-w-0 space-y-3 border-t pt-4">
          <h3 class="flex flex-wrap items-center gap-2 text-base font-semibold">
            Available in
            <span class="mc-count">
              {#if selectedPacks?.size}{quantity} {quantity === 1 ? 'copy' : 'copies'} in selection
              {:else}{acrossPacks ? `${quantity} copies · ` : ''}{packs.length}
                {packs.length === 1 ? 'pack' : 'packs'}{/if}
            </span>
            {#if ownership}<span class="text-sm text-muted-foreground">{ownership}</span>{/if}
          </h3>
          <ol class="grid gap-x-5 divide-y divide-border/60 text-sm sm:grid-cols-2">
            {#each packs as { name, quantity } (name)}
              <li
                class={cn(
                  'flex items-baseline justify-between gap-2 py-2',
                  selectedPacks?.has(name) && 'font-semibold text-ring'
                )}
              >
                <span>
                  {#if selectedPacks?.has(name)}<span class="sr-only">Selected: </span>{/if}{name}
                  {#if ownedPackNames?.has(name)}<span class="text-xs text-(--ob-success)">
                      · Owned
                    </span>{/if}
                </span>
                <span class="shrink-0 font-semibold tabular-nums">×{quantity}</span>
              </li>
            {/each}
          </ol>
        </section>
      {/if}
      {#if onAdd}<div class="flex justify-end">
          <Button
            {disabled}
            onclick={() => {
              onAdd?.(card);
              open = false;
            }}
          >
            <Plus class="size-4" />Add to deck
          </Button>
        </div>{/if}
    </div>
  {/if}
</Dialog>
