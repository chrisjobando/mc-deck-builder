<script lang="ts">
  import { ArrowRight, Layers, Library } from '@lucide/svelte';

  import HeroCardTile from '@/components/heroes/HeroCardTile.svelte';
  import { signInWithReturn } from '@/lib/clientFetch';

  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  const { signedIn, core, featured, heroCount, cardCount, recent } = $derived(data);
</script>

<svelte:head><title>MC Deckbuilder — build decks for Marvel Champions</title></svelte:head>
<section
  class={[
    'ob-surface mc-panel my-3 grid items-center gap-6 p-6 sm:p-10 lg:p-12',
    featured.length === 3 && 'md:grid-cols-[1.25fr_1fr]',
  ]}
>
  <div class="min-w-0 space-y-5">
    <p class="text-sm font-semibold text-ring">Marvel Champions: The Card Game</p>
    <h1
      class="max-w-[15ch] text-balance text-4xl font-bold leading-[1.04] tracking-tight sm:text-5xl lg:text-6xl"
    >
      Build a deck around your hero
    </h1>
    <p class="max-w-md text-muted-foreground sm:text-lg">
      Start with your hero’s signature cards or a starter deck. Pick your aspects and see which
      cards from your collection fit.
    </p>
    <div class="ob-cluster pt-1">
      <a class="ob-button" href={signedIn ? '/build' : signInWithReturn('/build')}>
        <Layers class="size-4" /><span>
          {#if signedIn}Build a deck{:else}Sign in to build{/if}
        </span>
      </a>
      <a class="ob-button" data-variant="secondary" href="/browse">
        <Library class="size-4" /><span>Browse cards</span>
      </a>
      {#if signedIn}<a class="mc-action" href="/decks">
          My decks <ArrowRight class="size-4" />
        </a>{/if}
    </div>
    {#if recent}<a
        class="mc-action max-w-full"
        href={`/build?deck=${encodeURIComponent(recent.id)}`}
      >
        <span class="min-w-0 truncate">Resume: {recent.name}</span><ArrowRight
          aria-hidden
          class="size-4 shrink-0"
        />
      </a>{/if}
    <p class="text-sm text-muted-foreground tabular-nums">
      {heroCount} heroes · {cardCount.toLocaleString('en-US')} player cards
    </p>
  </div>
  {#if featured.length === 3}<div
      aria-hidden="true"
      class="relative mx-auto hidden aspect-[1.4] w-full max-w-[27rem] md:block"
    >
      {#each featured as hero, i (hero.id)}<img
          alt=""
          class={[
            'absolute left-1/2 top-1/2 w-[46%] rounded-[6%] shadow-lg ring-1 ring-input',
            i === 0 && '-translate-x-[100%] -translate-y-[39%] -rotate-12',
            i === 1 && '-translate-x-1/2 -translate-y-[54%] z-10',
            i === 2 && 'translate-x-0 -translate-y-[39%] rotate-12',
          ]}
          src={hero.imageUrl ?? undefined}
        />{/each}
    </div>{/if}
</section>
{#if core.length > 0}<section class="mt-10 space-y-4">
    <header class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-2xl font-semibold tracking-tight">Core Set heroes</h2>
      <a class="mc-action" href="/heroes">All {heroCount} heroes <ArrowRight class="size-4" /></a>
    </header>
    <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      {#each core as hero (hero.id)}<HeroCardTile {hero} />{/each}
    </div>
  </section>{:else}<p class="ob-notice mt-6 bg-card" role="status">
    Core Set heroes are not available yet.
  </p>{/if}
