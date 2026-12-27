<script lang="ts">
  import { Button, Checkbox, Textarea } from '@chrisjobando/obando-ui/svelte';
  import { ArrowLeft, ArrowRight } from '@lucide/svelte';
  import { untrack } from 'svelte';

  import { createScenario } from '@/components/sessions/createScenario.svelte.ts';
  import LobbyError from '@/components/sessions/LobbyError.svelte';
  import ScenarioFields from '@/components/sessions/ScenarioFields.svelte';
  import { difficultyOptions, EXPERT_SETS, recommendedModules } from '@/lib/scenario';

  import type { Snippet } from 'svelte';

  import type { Campaign } from '@/lib/campaigns';
  import type { GameInput, GameOptions, GameRematch } from '@/lib/games';
  let {
    busy,
    campaign,
    children,
    error,
    next,
    notes,
    onBack,
    onNotes,
    onSubmit,
    options,
    ready,
    rematch,
    session,
  }: {
    busy: boolean;
    campaign?: Campaign;
    children: Snippet;
    error: Error | null;
    next: boolean;
    notes: string;
    onBack: () => void;
    onNotes: (value: string) => void;
    onSubmit: (
      event: SubmitEvent & { currentTarget: EventTarget & HTMLFormElement },
      scenario: Pick<GameInput, 'villainSetCode' | 'modularSetCodes' | 'expert'>
    ) => Promise<void>;
    options: GameOptions;
    ready: boolean;
    rematch?: GameRematch;
    session?: GameOptions['sessions'][number];
  } = $props();

  let initial = $derived(
    rematch ??
      (campaign?.next && !session?.villainSetCode
        ? {
            villainSetCode: campaign.next,
            modularSetCodes: session?.modularSetCodes.length
              ? session.modularSetCodes
              : recommendedModules(options.sets, campaign.next),
          }
        : session)
  );
  const setup = untrack(() => createScenario(options.sets, initial, !!campaign));
  let value = $derived(setup.value);
  let expert = $state(untrack(() => rematch?.expert ?? false));
  let usesExpertSet = $derived(difficultyOptions(options.sets, value.villainSetCode).expert);
</script>

<form
  class="min-w-0"
  onsubmit={(event) =>
    void onSubmit(event, {
      ...value,
      villainSetCode: value.villainSetCode ?? '',
      expert: usesExpertSet ? value.modularSetCodes.some((c) => EXPERT_SETS.has(c)) : expert,
    })}
>
  <div class="mc-step-body">
    <fieldset class="min-w-0 space-y-4" disabled={busy || next} hidden={next} inert={next}>
      {@render children?.()}
    </fieldset>
    <fieldset class="min-w-0 space-y-4" disabled={busy || !next} hidden={!next} inert={!next}>
      <legend class="mb-1 font-semibold">Villain</legend>
      <ScenarioFields {setup} />
      {#if !usesExpertSet}<Checkbox label="Expert mode" bind:checked={expert} />{/if}
      <Textarea
        label={session && session.players.length > 1
          ? `Notes for the group · ${session.code} (optional)`
          : 'Notes (optional)'}
        maxlength={4000}
        name="notes"
        placeholder="What worked? What would you change?"
        rows={3}
        bind:value={() => notes, onNotes}
      />
    </fieldset>
  </div>
  {#if error}<LobbyError {error} />{/if}
  <div class="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t pt-3">
    {#if next}<Button class="mr-auto" disabled={busy} onclick={onBack} variant="secondary">
        <ArrowLeft aria-hidden="true" class="size-4" />
        Back
      </Button>{/if}
    <Button disabled={busy || !ready || (next && !value.villainSetCode)} type="submit">
      {#if busy}Saving…{:else}{#if next}Save game{:else}
          Next: Scenario <ArrowRight aria-hidden="true" class="size-4" />
        {/if}{/if}
    </Button>
  </div>
</form>
