<script module lang="ts">
  export type { PreviewLobby } from '../../../src/components/app/PreviewControls.svelte';
  export {
    getLobbyRegistration,
    hasLobbyRegistration,
    setLobbyRegistration,
  } from '../../../src/components/app/PreviewControls.svelte';
</script>

<script lang="ts">
  import { mount, onMount, unmount } from 'svelte';

  import OriginalPreviewControls from '../../../src/components/app/PreviewControls.svelte';

  import type { PreviewLobby } from '../../../src/components/app/PreviewControls.svelte';

  let { lobby, preview }: { lobby?: PreviewLobby; preview: NonNullable<App.Locals['preview']> } =
    $props();
  let dispose: (() => void) | undefined;

  function hideTools() {
    dispose?.();
    dispose = undefined;
  }

  function showTools() {
    if (dispose) return;
    const frame = window.frameElement;
    if (!frame?.matches('iframe[data-preview-frame]')) return;
    const frameName = frame.getAttribute('name');
    const target = frame.ownerDocument.querySelector('[data-preview-tools]');
    if (!frameName || !target) return;

    // Only the DOM lives in the shell. Keep navigation, lobby identity and events in the app.
    const controls = mount(OriginalPreviewControls, {
      target,
      props: {
        frameName,
        get lobby() {
          return lobby;
        },
        get preview() {
          return preview;
        },
      },
    });
    dispose = () => void unmount(controls);
  }

  onMount(() => {
    showTools();
    return hideTools;
  });
</script>

<svelte:window onpagehide={hideTools} onpageshow={showTools} />
