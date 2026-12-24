<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Button, RadioGroup, Select, TextField } from '@chrisjobando/obando-ui/svelte';
  import { ArrowLeft, ArrowRight } from '@lucide/svelte';
  import { untrack } from 'svelte';

  import { EMPTY_CAMPAIGN } from '@/components/games/campaignDefaults';
  import CampaignFields from '@/components/games/CampaignFields.svelte';
  import CampaignSelect from '@/components/games/CampaignSelect.svelte';
  import { createScenario } from '@/components/sessions/createScenario.svelte.ts';
  import LobbyError from '@/components/sessions/LobbyError.svelte';
  import { saveLobby } from '@/components/sessions/requests';
  import ScenarioFields from '@/components/sessions/ScenarioFields.svelte';
  import { dialogInteractions } from '@/components/ui/dialogInteractions';
  import { campaignPlan } from '@/lib/campaigns';
  import { isMode } from '@/lib/lobby';
  import { recommendedModules } from '@/lib/scenario';
  import { COLLECTION_MODES } from '@/lib/sessionConstants';

  import type { Campaign } from '@/lib/campaigns';
  import type { CollectionMode } from '@/lib/db';
  import type { EncounterSet } from '@/lib/lobby';
  import type { LobbySnapshot } from '@/lib/sessions';

  let {
    busy = $bindable(false),
    campaign,
    campaigns = [],
    initial,
    onSave = saveLobby,
    sets,
    userId,
  }: {
    busy?: boolean;
    campaign?: Campaign;
    campaigns?: Campaign[];
    initial?: LobbySnapshot;
    onSave?: typeof saveLobby;
    sets: EncounterSet[];
    userId: string;
  } = $props();
  let scenario = $state(false);
  let name = $state(untrack(() => initial?.name ?? ''));
  let mode: CollectionMode = $state(untrack(() => initial?.collectionMode ?? 'combined'));
  let owner = $state(untrack(() => initial?.collectionOwnerId ?? userId));
  let campaignId = $state(untrack(() => campaign?.id ?? ''));
  const collectionLabels = { combined, duplicates, single };
  const collectionOptions = Object.keys(COLLECTION_MODES)
    .filter(isMode)
    .map((value) => {
      const { detail, label } = COLLECTION_MODES[value];
      return { content: collectionLabels[value], label: `${label} ${detail}`, value };
    });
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
  let error: Error | null = $state(null);
  let title: HTMLHeadingElement;
  function showScenario(next: boolean) {
    error = null;
    scenario = next;
    requestAnimationFrame(() => {
      title?.focus();
      title?.scrollIntoView({ block: 'nearest' });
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

{#snippet collectionChoice(key: CollectionMode)}
  <strong class="block">{COLLECTION_MODES[key].label}</strong>
  <span class="block text-sm font-normal text-muted-foreground">
    {COLLECTION_MODES[key].detail}
  </span>
{/snippet}

{#snippet combined()}{@render collectionChoice('combined')}{/snippet}
{#snippet duplicates()}{@render collectionChoice('duplicates')}{/snippet}
{#snippet single()}{@render collectionChoice('single')}{/snippet}

<form class="min-w-0 space-y-4" onsubmit={submit} {@attach dialogInteractions}>
  <div class="space-y-1">
    <h2 class="outline-none" bind:this={title} tabindex="-1">
      {scenario ? 'Scenario' : initial ? 'Edit setup' : 'New session'}
    </h2>
    <p>
      {#if scenario}
        {#if campaignId || initial?.scenarioLocked}
          Step 2 of 2 · Confirm the campaign setup.
        {:else}
          Step 2 of 2 · Choose a villain now or decide in the lobby.
        {/if}
      {:else if initial}
        Step 1 of 2 · Changes apply to everyone in the lobby.
      {:else}
        Step 1 of 2 · Invite up to three teammates after setup.
      {/if}
    </p>
  </div>
  <fieldset class="min-w-0 space-y-4" disabled={scenario || busy} hidden={scenario}>
    <legend class="sr-only">Session settings</legend>
    <TextField
      label="Session name"
      maxlength={80}
      name="name"
      placeholder="Friday game night"
      required
      bind:value={name}
    />
    {#if !initial}
      <CampaignSelect
        allowNew
        {campaigns}
        onChange={(id) => {
          campaignId = id;
          draft = EMPTY_CAMPAIGN;
          setup.choose(campaigns.find((c) => c.id === id)?.next ?? '');
        }}
        {sets}
        value={campaignId}
      />
    {/if}
    {#if creating}
      <CampaignFields
        {draft}
        onChange={(value) => {
          draft = value;
          const plan = campaignPlan(value, sets);
          setup.choose(typeof plan === 'string' ? '' : plan.scenarios[0]);
        }}
        {sets}
      />
    {/if}
    <RadioGroup
      class="space-y-1 [&_label]:min-h-12 [&_label]:w-full [&_label]:gap-3"
      label="Shared collection"
      name="collectionMode"
      options={collectionOptions}
      bind:value={mode}
    />
    {#if mode === 'single'}
      {#if initial}
        <Select
          {@attach selectionMotion}
          label="Collection owner"
          options={initial.participants
            .filter((p) => !p.managed)
            .map((p) => ({
              label: `${p.userName || 'Player'}${p.userId === userId ? ' (you)' : ''}`,
              value: p.userId,
            }))}
          bind:value={owner}
        />
      {:else}
        <p class="text-sm text-muted-foreground">
          Starts with your collection. You can choose another player after they join.
        </p>
      {/if}
    {/if}
  </fieldset>
  {#if scenario}
    <fieldset class="min-w-0 space-y-4" disabled={busy}>
      <legend class="sr-only">Scenario settings</legend>
      <ScenarioFields {setup} />
    </fieldset>
  {/if}
  {#if error}<LobbyError {error} />{/if}
  <div class="flex items-center justify-end gap-3 border-t pt-4">
    {#if scenario}
      <Button
        class="mr-auto"
        disabled={busy}
        onclick={() => showScenario(false)}
        variant="secondary"
      >
        <ArrowLeft aria-hidden="true" class="size-4" /> Back
      </Button>
    {/if}
    <Button {busy} disabled={!name.trim() || !ready} type="submit">
      {#if !scenario}
        Next: Scenario <ArrowRight aria-hidden="true" class="size-4" />
      {:else}
        {busy ? 'Saving…' : initial ? 'Save settings' : 'Create session'}
      {/if}
    </Button>
  </div>
</form>
