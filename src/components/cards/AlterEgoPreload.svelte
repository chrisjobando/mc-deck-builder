<script lang="ts">
  import { isHeroSide } from '@/components/cards/heroIdentity';

  import type { Identity } from '@/components/cards/heroIdentity';

  let { identities }: { identities: Identity[] } = $props();
</script>

{#each identities as { id, identityType, imageUrl } (id)}
  {#if !isHeroSide(identityType) && imageUrl}
    <img alt="" decoding="async" fetchpriority="low" hidden src={imageUrl} />
  {/if}
{/each}
