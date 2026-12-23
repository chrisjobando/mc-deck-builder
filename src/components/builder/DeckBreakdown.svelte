<script lang="ts">
  import { getDeckStats } from '@/components/builder/deckAnalysis';
  import DeckStatistics from '@/components/builder/DeckStatistics.svelte';

  import type { BuilderCard } from '@/lib/builder-data';
  import type { DeckJson } from '@/lib/types';

  type Props = {
    cards: DeckJson;
    handSize: number | null;
    kit: BuilderCard[];
    lookup: ReadonlyMap<string, BuilderCard>;
    pile?: BuilderCard[] | null;
  };

  let { cards, handSize, kit, lookup, pile }: Props = $props();
  let stats = $derived(getDeckStats(cards, lookup, kit, pile));
</script>

<DeckStatistics {handSize} {stats}></DeckStatistics>
