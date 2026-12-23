<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { SvelteMap } from 'svelte/reactivity';

  import type { Snippet } from 'svelte';

  type Bounds = Map<HTMLElement, DOMRect>;
  let {
    as = 'div',
    children,
    class: className,
    label,
    results,
  }: {
    as?: 'div' | 'ul';
    children: Snippet;
    class?: string;
    label?: string;
    results: readonly unknown[];
  } = $props();
  let list: HTMLElement | undefined = $state();
  let previous: readonly unknown[] | undefined;
  let stop: (() => void) | undefined;
  let revision = 0;
  $effect(() => () => {
    revision++;
    stop?.();
  });
  $effect.pre(() => {
    const next = results;
    if (previous === next) return;
    const prior = previous;
    previous = next;
    if (
      !prior ||
      !Element.prototype.animate ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const before = untrack(() => visibleBounds(list));
    const update = ++revision;
    void tick().then(() => {
      if (update === revision) animate(before);
    });
  });

  function animate(before: Bounds) {
    stop?.();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches) return;
    const after = visibleBounds(list);
    const animations: Animation[] = [];
    const exits = document.createElement(as);
    exits.inert = true;
    exits.setAttribute('aria-hidden', 'true');
    exits.className = 'pointer-events-none fixed inset-0 z-1 overflow-clip';
    for (const [element, rect] of before) {
      if (element.isConnected) continue;
      const copy = element.cloneNode(true);
      if (!(copy instanceof HTMLElement)) continue;
      if (as === 'ul') copy.style.containerType = 'inline-size';
      Object.assign(copy.style, {
        position: 'absolute',
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
      });
      exits.append(copy);
    }
    if (exits.childElementCount) {
      document.body.append(exits);
      animations.push(
        exits.animate({ opacity: [1, 0] }, { duration: 90, easing: 'ease-out', fill: 'forwards' })
      );
    }
    for (const [element, rect] of after) {
      const from = before.get(element);
      if (from && from.left === rect.left && from.top === rect.top) continue;
      const dx = from ? from.left - rect.left : 0;
      const dy = from ? from.top - rect.top : 0;
      const distance = Math.hypot(dx, dy);
      const scale = distance > 48 ? 48 / distance : 1;
      animations.push(
        element.animate(
          {
            ...(from && { translate: [`${dx * scale}px ${dy * scale}px`, '0 0'] }),
            ...((!from || scale < 1) && { opacity: [0, 1] }),
          },
          { duration: 150, easing: 'cubic-bezier(.2,.7,.2,1)' }
        )
      );
    }
    if (!animations.length) return;
    const controller = new AbortController();
    const { signal } = controller;
    const cleanup = () => {
      if (signal.aborted) return;
      controller.abort();
      stop = undefined;
      exits.remove();
      for (const animation of animations) animation.cancel();
    };
    stop = cleanup;
    reduced.addEventListener('change', cleanup, { signal });
    window.addEventListener('pointerdown', cleanup, { capture: true, signal });
    window.addEventListener('keydown', cleanup, { capture: true, signal });
    window.addEventListener('resize', cleanup, { signal });
    window.addEventListener('scroll', cleanup, { capture: true, signal });
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(cleanup);
  }
  function visibleBounds(element: HTMLElement | undefined) {
    const bounds: Bounds = new SvelteMap();
    if (!element) return bounds;
    for (const child of element.children) {
      if (!(child instanceof HTMLElement)) continue;
      const rect = child.getBoundingClientRect();
      if (rect.top >= window.innerHeight) break;
      if (rect.bottom > 0 && rect.width && rect.height) bounds.set(child, rect);
    }
    return bounds;
  }
</script>

{#if results.length}
  <svelte:element this={as} aria-label={label} class={className} bind:this={list}>
    {@render children()}
  </svelte:element>
{/if}
