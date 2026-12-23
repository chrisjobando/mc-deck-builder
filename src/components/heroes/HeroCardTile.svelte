<script module lang="ts">
  export type HeroListItem = {
    aliases: string[];
    id: string;
    imageUrl: string | null;
    isMultiAspect: boolean;
    name: string;
    packName: string | null;
    slug: string;
  };
</script>

<script lang="ts">
  import { Layers } from '@lucide/svelte';

  import { cn } from '@/lib/utils';

  let {
    class: className,
    hero,
    href,
  }: { class?: string; hero: HeroListItem; href?: string } = $props();
  let failed = $state<string>();
  const image = $derived(hero.imageUrl !== failed ? hero.imageUrl : null);
  function inspect(art: HTMLImageElement) {
    if (art.complete && !art.naturalWidth) failed = image ?? undefined;
  }
</script>

<a
  class={cn('group flex min-w-0 flex-col gap-2 rounded-lg', className)}
  href={href ?? `/heroes/${hero.slug}`}
>
  <div class={cn('aspect-[5/7] rounded-lg', image && 'mc-tilt')}>
    <div class="mc-art relative size-full overflow-hidden">
      {#if image}
        {#key image}<img
            alt=""
            class="size-full object-contain"
            loading="lazy"
            onerror={() => (failed = image ?? undefined)}
            {@attach inspect}
            src={image}
          />{/key}
      {:else}<div class="grid size-full place-items-center text-sm text-muted-foreground">
          {hero.name}
        </div>{/if}
      {#if hero.isMultiAspect}<span class="mc-count absolute right-2 bottom-2">
          <Layers class="size-3" />Multi
        </span>{/if}
    </div>
  </div>
  <div class="min-w-0">
    <div class="font-heading text-lg font-semibold leading-tight group-hover:text-ring">
      {hero.name}
    </div>
    {#if hero.packName}<div class="text-sm text-muted-foreground">{hero.packName}</div>{/if}
  </div>
</a>
