<script lang="ts">
  import { Preview } from '@chrisjobando/obando-ui/svelte';
  import { onMount } from 'svelte';

  import { isPreviewMode, previewSize } from '@/lib/preview';

  import type { PreviewMode } from '@chrisjobando/obando-ui/svelte';

  import type { PageProps } from './$types';

  import { goto } from '$app/navigation';

  const MODE_KEY = 'mc-preview-mode';
  let { data }: PageProps = $props();
  let availableHeight = $state(0);
  let availableWidth = $state(0);
  let mode = $state<PreviewMode>('desktop');
  let source = $state<string>();

  function followFrame(frame: HTMLIFrameElement) {
    let navigation: Navigation | undefined;

    function sync() {
      const target = frame.contentDocument?.location;
      if (target?.origin === location.origin && target.href !== location.href) {
        // The frame owns history. Mirror its address without reloading it or adding a second entry.
        void goto(target.href, { replace: true, shallow: true });
      }
    }

    function loaded() {
      navigation?.removeEventListener('currententrychange', sync);
      navigation = frame.contentDocument?.defaultView?.navigation;
      navigation?.addEventListener('currententrychange', sync);
      sync();
    }

    frame.addEventListener('load', loaded);
    return () => {
      frame.removeEventListener('load', loaded);
      navigation?.removeEventListener('currententrychange', sync);
    };
  }

  function setMode(value: PreviewMode) {
    mode = value;
    try {
      sessionStorage.setItem(MODE_KEY, value);
    } catch (error) {
      console.warn('Could not save the preview mode for this tab.', error);
    }
  }

  const size = $derived(previewSize(mode, availableWidth, availableHeight));

  onMount(() => {
    source = location.href;
    try {
      const stored = sessionStorage.getItem(MODE_KEY);
      if (isPreviewMode(stored)) mode = stored;
    } catch (error) {
      console.warn('Could not restore the preview mode for this tab.', error);
    }
  });
</script>

<svelte:head>
  <title>Local preview · MC Deckbuilder</title>
</svelte:head>

{#if !import.meta.env.MC_VERCEL_BUILD}
  <div class="grid h-dvh grid-cols-1 grid-rows-[auto_minmax(0,1fr)]">
    <header class="min-w-0">
      <Preview bind:mode={() => mode, setMode} {...size} />
      {#if import.meta.env.DEV && data.demo}
        <div data-preview-tools></div>
      {/if}
    </header>
    <main
      class="relative min-h-0 min-w-0 overflow-clip bg-muted"
      bind:clientWidth={availableWidth}
      bind:clientHeight={availableHeight}
    >
      <iframe
        title="MC Deckbuilder preview"
        data-preview-frame
        name={import.meta.env.DEV && data.demo ? 'mc-demo-app' : undefined}
        src={source}
        {@attach followFrame}
        class={[
          'absolute top-1/2 left-1/2 block max-w-none origin-center border-0 bg-background',
          mode !== 'desktop' && 'rounded-xl shadow-lg ring-1 ring-input',
        ]}
        style:width={`${size.width}px`}
        style:height={`${size.height}px`}
        style:transform={`translate(-50%, -50%) scale(${size.scale})`}
      ></iframe>
    </main>
  </div>
{/if}
