<script lang="ts">
  import { onMount } from 'svelte';

  import type { PreviewView } from '@chrisjobando/obando-ui/preview';

  import type { PageProps } from './$types';

  import { goto } from '$app/navigation';

  const MODE_KEY = 'mc-preview-mode';
  let { data }: PageProps = $props();
  let mode = $state<PreviewView>('desktop');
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

  function setMode(value: PreviewView) {
    mode = value;
    try {
      sessionStorage.setItem(MODE_KEY, value);
    } catch (error) {
      console.warn('Could not save the preview mode for this tab.', error);
    }
  }

  onMount(() => {
    source = location.href;
    try {
      const stored = sessionStorage.getItem(MODE_KEY);
      if (data.isPreviewView(stored)) mode = stored;
    } catch (error) {
      console.warn('Could not restore the preview mode for this tab.', error);
    }
  });
</script>

<svelte:head>
  <title>Local preview · MC Deckbuilder</title>
</svelte:head>

{#snippet demoTools()}
  <!-- The framed app mounts its controls into the shell's tools row. -->
{/snippet}

<data.PreviewShell
  bind:mode={() => mode, setMode}
  tools={import.meta.env.DEV && data.demo ? demoTools : undefined}
>
  <iframe
    title="MC Deckbuilder preview"
    data-preview-frame
    name={import.meta.env.DEV && data.demo ? 'mc-demo-app' : undefined}
    src={source}
    {@attach followFrame}
  ></iframe>
</data.PreviewShell>
