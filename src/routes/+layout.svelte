<script lang="ts">
  import '@/styles/global.css';

  import { refinedHybrid } from '@chrisjobando/obando-ui/refined';
  import { onMount } from 'svelte';

  import AppHeader from '@/components/app/AppHeader.svelte';
  import PreviewControls, { setLobbyRegistration } from '@/components/app/PreviewControls.svelte';
  import { enableCardTilt } from '@/lib/cardTilt';

  import { version } from '../../package.json';

  import type { PreviewLobby } from '@/components/app/PreviewControls.svelte';

  import type { LayoutProps } from './$types';

  import { page } from '$app/state';

  let { children, data }: LayoutProps = $props();
  let lobby = $state.raw<PreviewLobby>();

  if (import.meta.env.DEV) {
    setLobbyRegistration((current) => {
      lobby = current;
      return () => {
        if (lobby === current) lobby = undefined;
      };
    });
  }

  onMount(() => {
    const effects = refinedHybrid(document.body);
    const stopTilt = enableCardTilt();
    return () => {
      effects.destroy();
      stopTilt();
    };
  });
</script>

<svelte:head>
  <title>MC Deckbuilder</title>
  <meta content="Build and share decks for Marvel Champions: The Card Game." name="description" />
</svelte:head>

{#if page.route.id === '/preview' && page.status === 200}
  {@render children()}
{:else}
  <div class="flex min-h-dvh flex-col">
    {#if import.meta.env.DEV && data.preview}
      <PreviewControls {lobby} preview={data.preview} />
    {/if}
    {#if page.route.id === '/account/[action]'}
      {@render children()}
    {:else}
      <AppHeader user={data.user} currentPath={data.currentPath} />
      <main class="mx-auto w-full max-w-7xl grow px-4 py-6">
        {@render children()}
      </main>
      <footer
        class="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 pb-6 text-sm text-muted-foreground"
      >
        <div class="flex flex-wrap gap-x-6 gap-y-2">
          <a class="mc-action" href="/privacy">Privacy policy</a>
          <a class="mc-action" href="/terms">Terms of use</a>
        </div>
        <a
          class="mc-action"
          href="https://github.com/chrisjobando/mc-deck-builder/releases"
          target="_top"
        >
          MC Deckbuilder v{version}
        </a>
      </footer>
    {/if}
  </div>
{/if}
