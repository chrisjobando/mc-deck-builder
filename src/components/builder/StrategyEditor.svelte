<script lang="ts">
  import { Button, Dialog } from '@chrisjobando/obando-ui/svelte';
  import { BookOpen } from '@lucide/svelte';
  import { untrack } from 'svelte';

  import BuilderOverlayStyles from '@/components/builder/BuilderOverlayStyles.svelte';
  import Editor from '@/components/builder/Editor.svelte';
  import { dialogInteractions } from '@/components/ui/dialogInteractions';
  import { hasStrategy } from '@/lib/deckStrategy';

  import type { Guide, GuideDeck } from '@/lib/deckStrategy';

  type EditorProps = { deck: GuideDeck; guide: Guide; onChange: (guide: Guide) => void };

  let {
    disabled,
    initialOpen,
    ...props
  }: EditorProps & { disabled: boolean; initialOpen?: boolean } = $props();

  let open = $state(untrack(() => initialOpen ?? false));
</script>

<svelte:document
  onkeydown={(event) => {
    if (
      open &&
      event.key === 'Escape' &&
      event.target instanceof HTMLTextAreaElement &&
      event.target.hasAttribute('aria-controls') &&
      event.target.closest('[data-builder-overlay="strategy"]')
    )
      event.preventDefault();
  }}
/>
<BuilderOverlayStyles />
<Button
  aria-label={hasStrategy(props.guide) ? 'Edit strategy' : 'Add strategy'}
  class="gap-2 px-3 max-sm:px-2"
  {disabled}
  variant="secondary"
  onclick={() => (open = true)}
>
  <BookOpen aria-hidden="true" class="size-4"></BookOpen>
  <span class="sm:hidden">Strategy</span>
  <span class="max-sm:hidden">
    {hasStrategy(props.guide) ? 'Edit strategy' : 'Add strategy'}
  </span>
</Button><Dialog title="Deck strategy" bind:open>
  {#if open}
    <div
      class="flex h-[90dvh] max-h-[50rem] flex-col gap-3 overflow-hidden p-4 sm:max-w-2xl sm:p-6"
      data-builder-overlay="strategy"
      {@attach dialogInteractions}
    >
      <Editor {...props} onClose={() => (open = false)} />
    </div>
  {/if}
</Dialog>
