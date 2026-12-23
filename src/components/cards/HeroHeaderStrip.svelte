<script lang="ts">
  import { Dialog } from '@chrisjobando/obando-ui/svelte';
  import { ArrowLeftRight } from '@lucide/svelte';
  import { untrack } from 'svelte';
  import { fromAction } from 'svelte/attachments';

  import AlterEgoPreload from '@/components/cards/AlterEgoPreload.svelte';
  import {
    formatIdentityType,
    isHeroSide,
    modeLabel,
    statsFor,
  } from '@/components/cards/heroIdentity';
  import IdentityArt from '@/components/cards/IdentityArt.svelte';
  import StatPill from '@/components/cards/StatPill.svelte';
  import { useCardPickup } from '@/components/cards/useCardPickup.svelte.ts';
  import { formatCardText, formatTraits } from '@/lib/cardFormatting';
  import { displayHeroName, heroForms } from '@/lib/heroForms';
  import { cn } from '@/lib/utils';

  import type { Identity } from '@/components/cards/heroIdentity';
  import type { HeroCard } from '@/lib/db';

  let {
    class: className,
    detailsOnly,
    hero,
    identities,
  }: {
    class?: string;
    detailsOnly?: boolean;
    hero: Pick<HeroCard, 'health' | 'id' | 'name' | 'packName'>;
    identities: Identity[];
  } = $props();
  const heroes = $derived(heroForms(identities));
  const alterForms = $derived(
    identities
      .filter((identity) => !isHeroSide(identity.identityType))
      .sort((a, b) => a.id.localeCompare(b.id))
  );
  let side = $state<'alter' | 'hero'>(untrack(() => (heroes.length ? 'hero' : 'alter')));
  let index = $state(0);
  let open = $state(false);
  let trigger: HTMLButtonElement | undefined = $state();
  const pickup = useCardPickup({ trigger: () => trigger, open: () => open });
  const forms = $derived(side === 'hero' ? heroes : alterForms);
  const otherForms = $derived(side === 'hero' ? alterForms : heroes);
  const active = $derived(forms[Math.min(index, forms.length - 1)]);
  const activeName = $derived(active ? displayHeroName(active) : '');
  const stats = $derived(active ? statsFor(active, hero.health) : []);
  const traits = $derived(active ? formatTraits(active.traits) : []);
  const formattedText = $derived(active?.text ? formatCardText(active.text) : '');

  function flip() {
    if (!otherForms.length) return;
    side = side === 'hero' ? 'alter' : 'hero';
    index = heroes.length === alterForms.length ? index : 0;
  }
</script>

{#snippet information(compact: boolean)}
  {#if stats.length}
    <div class="flex flex-wrap gap-1.5">
      {#each stats as { label, value } (label)}<StatPill {label} {value} />{/each}
    </div>
  {/if}
  {#if traits.length}<div class="italic text-sm text-muted-foreground">
      {traits.join(' · ')}
    </div>{/if}
  {#if formattedText}
    <div
      class={compact
        ? 'text-sm leading-relaxed text-foreground'
        : 'max-w-prose leading-relaxed text-foreground'}
    >
      <!-- eslint-disable-next-line svelte/no-at-html-tags -- Identity rules markup uses formatCardText. -->
      {@html formattedText}
    </div>
  {/if}
{/snippet}

{#if active}
  <section
    class={cn(
      'ob-stack',
      detailsOnly
        ? 'lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-center lg:gap-x-6'
        : 'ob-surface mc-panel md:grid-cols-[minmax(12rem,20rem)_1fr] md:items-center md:gap-x-8',
      className
    )}
  >
    {#if !detailsOnly}
      <header class="space-y-2 md:col-start-2 md:self-end">
        <AlterEgoPreload {identities} />
        <h1 class="text-3xl font-bold tracking-tight sm:text-4xl">{hero.name}</h1>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          {#if hero.packName}<span>{hero.packName}</span>{/if}
        </div>
      </header>
    {/if}
    <div class={cn('ob-cluster', detailsOnly ? 'lg:col-start-2 lg:self-end' : 'md:col-start-2')}>
      <button
        class="ob-button gap-2"
        data-variant="secondary"
        disabled={!otherForms.length}
        onclick={flip}
        type="button"
      >
        <ArrowLeftRight class="size-4" />{side === 'hero' ? 'Flip to alter-ego' : 'Flip to hero'}
      </button>
      {#if forms.length > 1}
        <div aria-label="Identity form" class="mc-segments" role="group">
          {#each forms as form, i (form.id)}
            <button aria-pressed={i === index} onclick={() => (index = i)} type="button">
              {modeLabel(hero.name, i, forms)}
            </button>
          {/each}
        </div>
      {/if}
    </div>
    {#if detailsOnly}
      {#if active.imageUrl}
        <IdentityArt
          alt={activeName}
          class="mx-auto max-h-[42dvh] max-w-full rounded-lg lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:max-h-[60dvh]"
          src={active.imageUrl}
        />
      {/if}
      <div aria-live="polite" class="space-y-3 lg:col-start-2 lg:self-start">
        <h3 class="text-xl font-semibold">{activeName}</h3>
        {@render information(true)}
      </div>
    {:else}
      <button
        aria-haspopup="dialog"
        aria-label={`${activeName} — open details`}
        class="mx-auto grid w-full max-w-72 place-items-center rounded-xl md:col-start-1 md:row-span-3 md:row-start-1"
        bind:this={trigger}
        onclick={() => (open = true)}
        type="button"
      >
        {#if active.imageUrl}
          <IdentityArt
            alt=""
            class="max-h-72 max-w-full rounded-xl sm:max-h-80"
            src={active.imageUrl}
          />
        {:else}
          <span class="ob-button" data-variant="secondary">View {activeName}</span>
        {/if}
      </button>
      <div aria-live="polite" class="min-w-0 space-y-3 md:col-start-2 md:self-start">
        <h2 class="text-xl font-semibold">
          {activeName}
          <span class="text-sm font-normal text-muted-foreground">
            · {formatIdentityType(active.identityType)}
          </span>
        </h2>
        {@render information(false)}
      </div>
      <Dialog bind:open title={activeName}>
        {#if open}
          <div
            class="mc-identity-dialog min-w-0 space-y-4"
            {@attach fromAction(pickup.destination)}
          >
            <p class="text-sm text-muted-foreground">
              {formatIdentityType(active.identityType)} · {hero.name}
            </p>
            <div class="grid gap-4 sm:grid-cols-[1fr_1.4fr]">
              {#if active.imageUrl}
                <IdentityArt
                  alt={activeName}
                  class="w-full rounded-lg [&>img]:w-full"
                  src={active.imageUrl}
                />
              {:else}
                <div
                  class="grid aspect-[5/7] w-full place-items-center rounded-lg bg-muted text-sm text-muted-foreground"
                >
                  {activeName}
                </div>
              {/if}

              <div class="space-y-3">{@render information(true)}</div>
            </div>
          </div>
        {/if}
      </Dialog>
    {/if}
  </section>
{/if}

<style>
  :global(.ob-dialog:has(> .mc-identity-dialog)) {
    width: min(42rem, calc(100vw - 2rem));
    max-width: calc(100vw - 2rem);
  }
</style>
