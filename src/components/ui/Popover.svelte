<script lang="ts">
  import { tick } from 'svelte';

  import { cn } from '@/lib/utils';

  import type { Snippet } from 'svelte';

  let {
    align = 'end',
    label,
    open = $bindable(false),
    trigger,
    triggerClass,
    children,
    class: className,
  }: {
    align?: 'end' | 'start';
    children: Snippet;
    class?: string;
    label: string;
    open?: boolean;
    trigger: Snippet;
    triggerClass?: string;
  } = $props();
  const id = $props.id();
  let button: HTMLButtonElement;
  let panel: HTMLDivElement;
  let position = $state({ left: 0, top: 0 });
  function place() {
    const box = button.getBoundingClientRect();
    if (!box.width || box.bottom <= 0 || box.top >= innerHeight) {
      open = false;
      return;
    }
    const width = panel.offsetWidth;
    const left = align === 'start' ? box.left : box.right - width;
    position = {
      left: Math.max(8, Math.min(left, innerWidth - width - 8)),
      top: Math.max(8, Math.min(box.bottom + 8, innerHeight - panel.offsetHeight - 8)),
    };
  }
  $effect(() => {
    if (!open) {
      panel.hidePopover();
      return;
    }
    panel.showPopover();
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place);
    };
  });
  async function toggle() {
    open = !open;
    if (open) {
      await tick();
      panel.querySelector<HTMLElement>('a,button,input,select,textarea,[tabindex="0"]')?.focus();
    }
  }
</script>

<button
  bind:this={button}
  aria-label={label}
  aria-haspopup="dialog"
  aria-expanded={open}
  aria-controls={id}
  class={cn('ob-button', triggerClass)}
  data-variant="secondary"
  onclick={toggle}
  type="button"
>
  {@render trigger()}
</button>
<div
  bind:this={panel}
  {id}
  popover="auto"
  aria-label={label}
  role="dialog"
  tabindex="-1"
  class={cn('mc-menu m-0 w-72', className)}
  style:left={`${position.left}px`}
  style:top={`${position.top}px`}
  ontoggle={(event) => {
    open = event.newState === 'open';
  }}
  onkeydown={(event) => {
    if (event.key === 'Escape') {
      open = false;
      button.focus();
    }
  }}
>
  {@render children()}
</div>
