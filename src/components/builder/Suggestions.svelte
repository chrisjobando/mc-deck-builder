<script lang="ts">
  import SuggestionDialog from '@/components/builder/SuggestionDialog.svelte';

  import type { BuilderCard } from '@/lib/builder-data';
  import type { RecommendationData } from '@/lib/recommendationContext';
  import type { PlanningSeat } from '@/lib/teamOptimizer';
  import type { DeckJson } from '@/lib/types';

  type SuggestionsProps = {
    data?: RecommendationData;
    disabled: boolean;
    me: string;
    modules: string[];
    onChange: (cards: DeckJson) => void;
    onReserve?: (ids: string[]) => Promise<void>;
    pool: BuilderCard[];
    products: Record<string, number> | null;
    seats: PlanningSeat[];
    viewerId: string;
    villain: string | null;
  };
  let props: SuggestionsProps = $props();
</script>

{#key `${props.viewerId}:${props.me}`}<SuggestionDialog {...props}></SuggestionDialog>{/key}
