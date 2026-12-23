<script lang="ts">
  import { Button, Dialog } from '@chrisjobando/obando-ui/svelte';
  import { Lightbulb } from '@lucide/svelte';
  import { untrack } from 'svelte';

  import BuilderOverlayStyles from '@/components/builder/BuilderOverlayStyles.svelte';
  import { readInputs } from '@/components/builder/suggestionInputs';
  import { useOptionalRead } from '@/components/builder/useOptionalRead.svelte.ts';
  import { dialogInteractions } from '@/components/ui/dialogInteractions';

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
  let open = $state(false);
  function setOpen(value: typeof open | ((current: typeof open) => typeof open)) {
    open =
      typeof value === 'function' ? (value as (current: typeof open) => typeof open)(open) : value;
  }
  const hover = { current: undefined as number | undefined };
  let team = $derived(!!props.onReserve);
  let title = $derived(team ? 'Team & suggestions' : 'Suggestions');
  let seat = $derived(props.seats.find((s) => s.id === props.me));
  const panel = useOptionalRead(async (signal) => {
    const [{ default: Panel }, data] = await Promise.all([
      import('@/components/builder/SuggestionPanel.svelte'),
      props.data ?? readInputs(props.viewerId, signal, team ? 'team' : 'all'),
    ]);
    return { Panel, data };
  });
  const privatePicks = useOptionalRead((signal) =>
    readInputs(props.viewerId, signal, 'preferences')
  );
  let data = $derived.by(() => {
    const base = props.data ?? panel.value?.data;
    return base && privatePicks.value
      ? { ...base, preferences: privatePicks.value.preferences }
      : base;
  });
  let Panel = $derived(panel.value?.Panel);
  function warm() {
    window.clearTimeout(hover.current);
    if (!props.disabled && !panel.error) panel.start();
  }
  function toggle(next: boolean) {
    if (next) warm();
    setOpen(next);
  }
  const openTeamPlan = () => {
    if (team && new URLSearchParams(window.location.search).get('teamPlan') === '1') {
      panel.start();
      setOpen(true);
    }
  };
  $effect(() => {
    void [];
    return untrack(() => {
      openTeamPlan();
      return () => window.clearTimeout(hover.current);
    });
  });
</script>

<BuilderOverlayStyles />
<Button
  class="gap-2 px-3 max-sm:px-2"
  disabled={props.disabled}
  onfocus={warm}
  onpointerdown={warm}
  onpointerenter={(event) => {
    if (event.pointerType === 'mouse') hover.current = window.setTimeout(warm, 150);
  }}
  onpointerleave={() => window.clearTimeout(hover.current)}
  variant="secondary"
  onclick={() => {
    toggle(true);
  }}
>
  <Lightbulb aria-hidden="true" class="size-4 max-sm:hidden"></Lightbulb>
  {title}
</Button><Dialog
  {title}
  bind:open={
    () => open,
    (next: boolean) => {
      toggle(next);
    }
  }
>
  {#if open}
    <div
      class="flex max-h-[90dvh] flex-col gap-3 p-4 sm:max-w-2xl sm:p-6"
      data-builder-overlay="suggestions"
      {@attach dialogInteractions}
    >
      <div>
        <h2>{title}</h2>
        <p class="[overflow-wrap:anywhere]">
          {props.onReserve
            ? `Editing ${seat?.name ?? 'your deck'}. Changes only apply to this main deck.`
            : 'Preview changes to your main deck before applying them.'}
        </p>
      </div>
      <svelte:boundary>
        {#if panel.error}<div class="space-y-3">
            <p role="alert">{panel.error} Your draft hasn’t changed.</p>
            <Button onclick={panel.start} variant="secondary">Retry</Button>
          </div>{:else}{#if Panel && data}<Panel
              {...props}
              {data}
              personal={team && !props.data ? privatePicks : undefined}
            ></Panel>{:else}<p role="status">Checking your deck…</p>{/if}{/if}
        {#snippet failed()}<p class="ob-notice" data-kind="error" role="alert">
            Suggestions are unavailable. Save your deck and reload to try again.
          </p>{/snippet}
      </svelte:boundary>
    </div>
  {/if}
</Dialog>
