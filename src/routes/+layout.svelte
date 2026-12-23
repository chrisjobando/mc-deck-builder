<script lang="ts">
  import '@/styles/global.css';

  import { parallax } from '@chrisjobando/obando-ui/parallax';
  import { onMount } from 'svelte';

  import AppHeader from '@/components/app/AppHeader.svelte';
  import { enableCardTilt } from '@/lib/cardTilt';

  import { version } from '../../package.json';

  import type { LayoutProps } from './$types';

  import { page } from '$app/state';

  let { children, data }: LayoutProps = $props();
  const accountPage = $derived(page.route.id === '/account/[action]');

  let dots: HTMLDivElement;

  onMount(() => {
    const stopParallax = parallax(dots);
    const stopTilt = enableCardTilt();
    return () => {
      stopParallax.destroy();
      stopTilt();
    };
  });
</script>

<svelte:head>
  <title>MC Deckbuilder</title>
  <meta content="Build and share decks for Marvel Champions: The Card Game." name="description" />
</svelte:head>

<div aria-hidden="true" bind:this={dots} class="ob-dots opacity-50"></div>
{#if accountPage}
  {@render children()}
{:else}
  <AppHeader user={data.user} currentPath={data.currentPath} />
  <main class="mx-auto w-full max-w-7xl px-4 py-6">
    {@render children()}
  </main>
  <footer
    class="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 pb-6 text-sm text-muted-foreground"
  >
    <div class="flex flex-wrap gap-x-6 gap-y-2">
      <a class="mc-action" href="/privacy">Privacy policy</a>
      <a class="mc-action" href="/terms">Terms of use</a>
    </div>
    <a class="mc-action" href="https://github.com/chrisjobando/mc-deck-builder/releases">
      MC Deckbuilder v{version}
    </a>
  </footer>
{/if}
