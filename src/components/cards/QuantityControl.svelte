<script lang="ts">
  import { Button } from '@chrisjobando/obando-ui/svelte';
  import { Minus, Plus } from '@lucide/svelte';

  import AnimatedValue from '@/components/ui/AnimatedValue.svelte';
  import { cn } from '@/lib/utils';

  let {
    count,
    disabled,
    disableInc,
    layout,
    name,
    onDec,
    onInc,
  }: {
    count: number;
    disabled?: boolean;
    disableInc?: boolean;
    layout?: 'deck' | 'pool';
    name: string;
    onDec: () => void;
    onInc: () => void;
  } = $props();
  const deck = $derived(layout === 'deck');
  const size = $derived(
    cn(
      'mc-icon',
      layout && 'size-9 min-h-9 pointer-coarse:size-11',
      deck &&
        'size-8 min-h-8 border-transparent bg-transparent shadow-none enabled:hover:bg-secondary disabled:opacity-35'
    )
  );
</script>

<div
  aria-label={`${name} copies`}
  class={cn(
    'flex shrink-0 items-center justify-between gap-1',
    deck && 'gap-0',
    !layout && 'rounded-lg bg-card'
  )}
  role="group"
>
  <Button
    aria-label={`Remove one copy of ${name}`}
    class={size}
    disabled={disabled || count === 0}
    onclick={onDec}
    variant="secondary"
  >
    <Minus class="size-4" />
  </Button>
  <AnimatedValue
    aria-live="polite"
    class="min-w-5 text-center text-sm font-semibold tabular-nums"
    value={count}
  />
  <Button
    aria-label={`Add one copy of ${name}`}
    class={size}
    disabled={disabled || disableInc}
    onclick={onInc}
    variant={deck ? 'secondary' : 'primary'}
  >
    <Plus class="size-4" />
  </Button>
</div>
