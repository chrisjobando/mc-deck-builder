<script lang="ts">
  import { cn } from '@/lib/utils';

  let {
    aspect,
    class: className,
    size = 'sm',
  }: {
    aspect: string | null | undefined;
    class?: string;
    size?: 'sm' | 'xs';
  } = $props();
  const name = $derived(aspect ?? 'Basic');
  const slug = $derived(name.toLowerCase());
</script>

<span
  class={cn('mc-badge', className)}
  data-aspect={slug}
  data-size={size}
  style={`--mc-aspect:var(--color-aspect-${slug}, var(--color-aspect-basic))`}
>
  {name}
</span>
