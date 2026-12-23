<script lang="ts">
  import { cn } from '@/lib/utils';

  let {
    src,
    alt = '',
    fallback = '',
    class: className,
  }: {
    alt?: string;
    class?: string;
    fallback?: string;
    src?: string | null;
  } = $props();
  let failed = $state<string>();
  let loaded = $state<string>();
  function inspect(image: HTMLImageElement) {
    if (!image.complete) return;
    if (image.naturalWidth) loaded = src ?? undefined;
    else failed = src ?? undefined;
  }
</script>

<span class={cn('relative flex size-8 shrink-0 overflow-hidden rounded-full', className)}>
  {#if src && failed !== src}
    {#key src}
      <img
        {alt}
        class={cn(
          'absolute inset-0 aspect-square size-full object-cover',
          loaded !== src && 'opacity-0'
        )}
        {src}
        onerror={() => (failed = src ?? undefined)}
        onload={() => (loaded = src ?? undefined)}
        {@attach inspect}
      />
    {/key}
  {/if}
  {#if !src || failed === src || loaded !== src}
    <span
      class="flex size-full items-center justify-center rounded-full bg-muted text-sm font-medium"
    >
      {fallback}
    </span>
  {/if}
</span>
