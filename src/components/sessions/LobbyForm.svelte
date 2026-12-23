<script lang="ts">
  import { Button } from '@chrisjobando/obando-ui/svelte';
  import { ArrowLeft, ArrowRight } from '@lucide/svelte';
  import { untrack } from 'svelte';
  import { fromAction } from 'svelte/attachments';

  import { EMPTY_CAMPAIGN } from '@/components/games/campaignDefaults';
  import CampaignFields from '@/components/games/CampaignFields.svelte';
  import CampaignSelect from '@/components/games/CampaignSelect.svelte';
  import { createScenario } from '@/components/sessions/createScenario.svelte.ts';
  import { guardDialog } from '@/components/sessions/dialogGuard';
  import LobbyError from '@/components/sessions/LobbyError.svelte';
  import { saveLobby } from '@/components/sessions/requests';
  import ScenarioFields from '@/components/sessions/ScenarioFields.svelte';
  import { campaignPlan } from '@/lib/campaigns';
  import { isMode } from '@/lib/lobby';
  import { recommendedModules } from '@/lib/scenario';
  import { COLLECTION_MODES } from '@/lib/sessionConstants';

  import type { Campaign } from '@/lib/campaigns';
  import type { CollectionMode } from '@/lib/db';
  import type { EncounterSet } from '@/lib/lobby';
  import type { LobbySnapshot } from '@/lib/sessions';
  let {
    campaign,
    campaigns = [],
    initial,
    onSave = saveLobby,
    sets,
    userId,
  }: {
    campaign?: Campaign;
    campaigns?: Campaign[];
    initial?: LobbySnapshot;
    onSave?: typeof saveLobby;
    sets: EncounterSet[];
    userId: string;
  } = $props();
  let title = $state<{ current: HTMLHeadingElement | null }>({ current: null });
  let scenario = $state(false);
  let name = $state(untrack(() => initial?.name ?? ''));
  let mode: CollectionMode = $state(untrack(() => initial?.collectionMode ?? 'combined'));
  let owner = $state(untrack(() => initial?.collectionOwnerId ?? userId));
  let campaignId = $state(untrack(() => campaign?.id ?? ''));
  let draft = $state(EMPTY_CAMPAIGN);
  let creating = $derived(campaignId === 'new');
  const setup = untrack(() =>
    createScenario(
      sets,
      initial ??
        (campaign?.next
          ? {
              villainSetCode: campaign.next,
              modularSetCodes: recommendedModules(sets, campaign.next),
            }
          : undefined),
      () => !!campaignId || initial?.scenarioLocked
    )
  );
  let ready = $derived(!creating || typeof campaignPlan(draft, sets) !== 'string');
  let busy = $state(false);
  let error: Error | null = $state(null);
  function showScenario(next: boolean) {
    error = null;
    scenario = next;
    requestAnimationFrame(() => {
      title.current?.focus();
      title.current?.scrollIntoView({ block: 'nearest' });
    });
  }
  async function submit(event: SubmitEvent & { currentTarget: EventTarget & HTMLFormElement }) {
    event.preventDefault();
    if (busy || !name.trim() || !ready) return;
    if (!scenario) {
      showScenario(true);
      return;
    }
    error = null;
    busy = true;
    try {
      const code = await onSave(
        {
          name: name.trim(),
          collectionMode: mode,
          collectionOwnerId: mode === 'single' ? owner : null,
          ...setup.value,
          campaignId: !creating && campaignId ? campaignId : undefined,
          newCampaign: creating ? draft : undefined,
        },
        initial?.inviteCode
      );
      location.assign(`/sessions/${code}`);
    } catch (cause) {
      error = cause instanceof Error ? cause : new Error('Save not confirmed. Check My sessions.');
      busy = false;
    }
  }
</script>

{#snippet form()}<form
    class="min-w-0 space-y-4"
    onsubmit={submit}
    {@attach fromAction(guardDialog, () => busy)}
  >
    <div class="space-y-1">
      <h2 class="outline-none" bind:this={title.current} tabindex="-1">
        {#if scenario}Scenario{:else}{#if initial}Edit setup{:else}New session{/if}{/if}
      </h2>
      <p>
        {#if scenario}{#if campaignId || initial?.scenarioLocked}Step 2 of 2 · Confirm the campaign
            setup.{:else}Step 2 of 2 · Choose a villain now or decide in the lobby.{/if}{:else}{#if initial}Step
            1 of 2 · Changes apply to everyone in the lobby.{:else}Step 1 of 2 · Invite up to three
            teammates after setup.{/if}{/if}
      </p>
    </div>
    <fieldset class="min-w-0 space-y-4" disabled={scenario || busy} hidden={scenario}>
      <legend class="sr-only">Session settings</legend>
      <label class="ob-field">
        <span class="text-sm font-semibold">Session name</span>
        <input
          class="ob-control"
          maxlength={80}
          name="name"
          oninput={(event) => (name = event.currentTarget.value)}
          placeholder="Friday game night"
          required
          value={name}
        />
      </label>
      {#if !initial}<CampaignSelect
          allowNew
          {campaigns}
          onChange={(id) => {
            campaignId = id;
            draft = EMPTY_CAMPAIGN;
            setup.choose(campaigns.find((c) => c.id === id)?.next ?? '');
          }}
          {sets}
          value={campaignId}
        />{/if}
      {#if creating}<CampaignFields
          {draft}
          onChange={(value) => {
            draft = value;
            const plan = campaignPlan(value, sets);
            setup.choose(typeof plan === 'string' ? '' : plan.scenarios[0]);
          }}
          {sets}
        />{/if}
      <fieldset class="space-y-1">
        <legend class="mb-1 font-semibold">Shared collection</legend>
        {#each Object.keys(COLLECTION_MODES).filter(isMode) as key (key)}<label
            class="ob-choice flex min-h-12 w-full gap-3"
          >
            <input
              aria-label={COLLECTION_MODES[key].label}
              checked={mode === key}
              name="collectionMode"
              oninput={() => (mode = key)}
              type="radio"
              value={key}
            />
            <span>
              <strong class="block">{COLLECTION_MODES[key].label}</strong>
              <span class="block text-sm font-normal text-muted-foreground">
                {COLLECTION_MODES[key].detail}
              </span>
            </span>
          </label>{/each}
      </fieldset>
      {#if mode === 'single'}{#if initial}<label class="ob-field">
            <span class="text-sm font-semibold">Collection owner</span>
            <select
              class="ob-control"
              onchange={(event) => (owner = event.currentTarget.value)}
              value={owner}
            >
              {#each initial.participants.filter((p) => !p.managed) as p (p.id)}<option
                  value={p.userId}
                >
                  {p.userName || 'Player'}
                  {#if p.userId === userId}
                    (you){:else}{/if}
                </option>{/each}
            </select>
          </label>{:else}<p class="text-sm text-muted-foreground">
            Starts with your collection. You can choose another player after they join.
          </p>{/if}{/if}
    </fieldset>
    {#if scenario}<fieldset class="min-w-0 space-y-4" disabled={busy}>
        <legend class="sr-only">Scenario settings</legend>
        <ScenarioFields {setup} />
      </fieldset>{/if}
    {#if error}<LobbyError {error} />{/if}
    <div class="flex items-center justify-end gap-3 border-t pt-4">
      {#if scenario}<Button
          class="mr-auto"
          disabled={busy}
          onclick={() => showScenario(false)}
          variant="secondary"
        >
          <ArrowLeft aria-hidden="true" class="size-4" /> Back
        </Button>{/if}
      <Button disabled={!name.trim() || busy || !ready} type="submit">
        {#if !scenario}
          Next: Scenario <ArrowRight aria-hidden="true" class="size-4" />
        {:else}{#if busy}Saving…{:else}{#if initial}Save settings{:else}Create session{/if}{/if}{/if}
      </Button>
    </div>
  </form>{/snippet}

{@render form()}
