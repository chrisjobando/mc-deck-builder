<script lang="ts">
  import { tick, untrack } from 'svelte';

  import { playCardFlight } from '@/components/cards/cardFlight';
  import { bookTurn, flipTurn } from '@/components/cards/identityMotion';
  import { cn } from '@/lib/utils';

  import type { Face } from '@/components/cards/identityMotion';

  let { alt, class: className, src }: { alt: string; class?: string; src: string } = $props();
  let face = $state<Face>(untrack(() => ({ src, landscape: false })));
  let failed = $state<string>();
  let image: HTMLImageElement | undefined = $state();
  let finish: (() => void) | undefined;
  let revision = 0;
  $effect(() => () => {
    revision++;
    finish?.();
  });

  async function show(next: HTMLImageElement) {
    const url = next.getAttribute('src');
    if (url !== src) return;
    if (!next.naturalWidth) {
      failed = src;
      return;
    }
    const landscape = next.naturalWidth > next.naturalHeight;
    if (src === face.src && landscape === face.landscape) return;
    const from =
      image?.naturalWidth && src !== face.src
        ? { ...face, box: image.getBoundingClientRect() }
        : undefined;
    const turn = ++revision;
    finish?.();
    face = { src, landscape };
    await tick();
    const current = image;
    if (
      turn !== revision ||
      !from ||
      !current?.animate ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const to = { ...face, box: current.getBoundingClientRect() };
    if (!from.box.width || !to.box.width) return;
    const motion = from.landscape !== to.landscape ? bookTurn(from, to) : flipTurn(from, to);
    finish = playCardFlight(motion.layer, motion.frames, motion.duration, () =>
      current.style.removeProperty('visibility')
    );
    if (finish) current.style.visibility = 'hidden';
  }
  function inspect(art: HTMLImageElement) {
    if (art.complete && src === face.src) void show(art);
  }
</script>

{#snippet replacement()}
  {#if src !== face.src && failed !== src}
    {#key src}
      <img
        alt=""
        hidden
        onerror={() => (failed = src)}
        onload={(event) => show(event.currentTarget as HTMLImageElement)}
        {src}
      />
    {/key}
  {/if}
{/snippet}

{#if failed === src || failed === face.src}
  <span
    class={cn(
      'grid aspect-[5/7] w-full place-items-center rounded-lg bg-muted p-4 text-center text-sm text-muted-foreground',
      className
    )}
  >
    {alt ? `${alt} · ` : ''}{failed === src ? 'Artwork unavailable' : 'Loading artwork…'}
    {@render replacement()}
  </span>
{:else}
  <span class={cn('mc-tilt block w-fit max-w-full', className)}>
    {#key face.src}
      <img
        {alt}
        bind:this={image}
        class={cn(
          face.landscape ? 'aspect-[7/5]' : 'aspect-[5/7]',
          'max-h-[inherit] rounded-[inherit] object-contain'
        )}
        loading="lazy"
        onerror={() => (failed = face.src)}
        onload={(event) => {
          if (src === face.src) void show(event.currentTarget as HTMLImageElement);
        }}
        {@attach inspect}
        src={face.src}
      />
    {/key}
    {@render replacement()}
  </span>
{/if}
