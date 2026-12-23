<script lang="ts">
  import CardTile from '@/components/cards/CardTile.svelte';

  import type { BuilderCard } from '@/lib/builder-data';

  let { card }: { card: BuilderCard } = $props();
</script>

<CardTile {card} class="inline w-auto font-semibold text-ring underline underline-offset-2" inline>
  {card.name}
</CardTile>
