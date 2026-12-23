<script lang="ts">
  import { ArrowLeft, Layers } from '@lucide/svelte';

  import EmptyState from '@/components/app/EmptyState.svelte';
  import CardGrid from '@/components/cards/CardGrid.svelte';
  import HeroHeaderStrip from '@/components/cards/HeroHeaderStrip.svelte';

  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  const { hero, identities, extras, signature, buildHref, buildLabel } = $derived(data);
</script>

<svelte:head><title>{`${hero.name} · MC Deckbuilder`}</title></svelte:head>
{#key data}
  <div class="grid min-w-0 gap-6 sm:gap-8">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <a class="mc-action" href="/heroes">
        <ArrowLeft class="size-4" /> All heroes
      </a>
      <a class="ob-button" href={buildHref}>
        <Layers class="size-4" />
        <span>{buildLabel}</span>
      </a>
    </div>
    <HeroHeaderStrip {hero} {identities} />

    {#if extras.length > 0}<nav aria-label="Hero card sets" class="ob-cluster">
        <a class="ob-button" data-variant="secondary" href="#signature">
          Signature cards <span class="mc-count">{signature.count}</span>
        </a>
        {#each extras as { name, count }, index (name)}<a
            class="ob-button"
            data-variant="secondary"
            href={`#extra-${index}`}
          >
            {name} <span class="mc-count">{count}</span>
          </a>{/each}
      </nav>{/if}
    <section class="space-y-4" id="signature">
      <header class="space-y-1">
        <h2 class="text-xl font-semibold tracking-tight text-foreground">Signature cards</h2>
        <p class="text-sm text-muted-foreground">
          {signature.count} cards included automatically in every {hero.name} deck.
        </p>
      </header>
      {#if signature.cards.length > 0}<CardGrid
          cards={signature.cards}
          showSetQuantity
        />{:else}<EmptyState
          body="No hero-specific cards found for this hero in the synced data."
          title="No signature cards"
        />{/if}
    </section>

    {#each extras as { name, cards, count }, index (name)}<section
        class="space-y-4"
        id={`extra-${index}`}
      >
        <header class="space-y-1">
          <h2 class="flex items-center gap-2 text-xl font-semibold tracking-tight">
            {name} <span class="mc-count">{count}</span>
          </h2>
          <p class="text-sm text-muted-foreground">
            These cards don’t count toward your deck size.
          </p>
        </header>
        <CardGrid {cards} showSetQuantity />
      </section>{/each}
  </div>
{/key}
