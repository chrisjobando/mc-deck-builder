<script lang="ts">
  import { Dialog } from '@chrisjobando/obando-ui/svelte';
  import { Layers } from '@lucide/svelte';

  import Analysis from '@/components/builder/Analysis.svelte';
  import BuilderOverlayStyles from '@/components/builder/BuilderOverlayStyles.svelte';
  import { dialogInteractions } from '@/components/ui/dialogInteractions';

  import type { BuilderCard } from '@/lib/builder-data';

  let {
    pile,
    priorities = [],
    size,
  }: {
    pile: BuilderCard[] | null;
    priorities?: string[];
    size: number | null;
  } = $props();

  let open = $state(false);
</script>

<BuilderOverlayStyles />
{#if !pile || !size || pile.length < size}<p class="text-sm text-muted-foreground">
    {!size
      ? 'The alter-ego hand size is unavailable.'
      : !pile
        ? 'Resolve deck size or card errors to draw a hand.'
        : `Add cards to draw a full hand of ${size}.`}
  </p>{:else}<button
    type="button"
    class="ob-button w-full gap-2"
    data-variant="secondary"
    onclick={() => (open = true)}
  >
    <Layers aria-hidden="true" class="size-4 shrink-0"></Layers>
    <span>Opening hand & draw odds</span>
  </button><Dialog title="Deck analysis" bind:open>
    {#if open}
      <div
        class="flex max-h-[90dvh] flex-col gap-3 p-3 sm:max-w-3xl sm:p-5"
        data-builder-overlay="analysis"
        {@attach dialogInteractions}
      >
        <Analysis {pile} {priorities} {size}></Analysis>
      </div>
    {/if}
  </Dialog>{/if}
