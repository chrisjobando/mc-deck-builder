<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import {
    Button,
    RadioGroup,
    ReorderableList,
    Select,
    TextField,
  } from '@chrisjobando/obando-ui/svelte';
  import { Plus, X } from '@lucide/svelte';
  import { tick } from 'svelte';

  import VillainPicker from '@/components/sessions/VillainPicker.svelte';
  import { campaignBoxes, CUSTOM_CAMPAIGN } from '@/lib/campaigns';

  import type { CampaignDraft } from '@/lib/campaigns';
  import type { EncounterSet } from '@/lib/lobby';

  let {
    draft,
    onChange,
    sets,
  }: {
    draft: CampaignDraft;
    onChange: (draft: CampaignDraft) => void;
    sets: EncounterSet[];
  } = $props();
  const id = $props.id();
  let adding = $state(false);
  let alternate: Pick<CampaignDraft, 'packCode' | 'route'> | undefined;
  const boxes = $derived(campaignBoxes(sets));
  const box = $derived(boxes.find((b) => b.code === draft.packCode));
  const custom = $derived(draft.packCode === CUSTOM_CAMPAIGN);
  const { route } = $derived(draft);
  const remaining = $derived(
    sets.filter((s) => s.setType === 'villain' && !route.includes(s.setCode))
  );
  const scenarios = $derived(route.map((code) => ({ id: code, label: title(code) })));

  function addScenario(code: string) {
    if (!remaining.some((s) => s.setCode === code)) return;
    const last = remaining.length === 1;
    adding = false;
    onChange({ ...draft, route: [...route, code] });
    void focusScenario(last ? code : undefined);
  }

  function changeType(type: string | undefined) {
    if (custom === (type === CUSTOM_CAMPAIGN)) return;
    const next = alternate ?? { packCode: custom ? '' : CUSTOM_CAMPAIGN, route: [] };
    alternate = { packCode: draft.packCode, route };
    adding = false;
    onChange({ ...draft, ...next });
  }

  async function focusScenario(code?: string) {
    await tick();
    const target =
      (code && document.getElementById(`${id}-remove-${code}`)) ||
      document.getElementById(id)?.querySelector<HTMLInputElement>('input[type="search"]') ||
      document.getElementById(`${id}-add`);
    target?.focus();
  }

  function removeScenario(index: number) {
    const next = route.filter((_, i) => i !== index);
    onChange({ ...draft, route: next });
    void focusScenario(next[index] ?? next.at(-1));
  }

  function title(code: string) {
    return sets.find((s) => s.setCode === code)?.setName ?? code;
  }
</script>

<RadioGroup
  label="Campaign type"
  name="campaignType"
  options={[
    { value: 'box', label: 'Box campaign' },
    { value: CUSTOM_CAMPAIGN, label: 'Create your own' },
  ]}
  bind:value={() => (custom ? CUSTOM_CAMPAIGN : 'box'), changeType}
/>
{#if !custom}
  {#if boxes.length}
    <Select
      {@attach selectionMotion}
      label="Campaign box"
      required
      options={[
        { value: '', label: 'Choose a box' },
        ...boxes.map(({ code, name }) => ({ value: code, label: name })),
      ]}
      bind:value={
        () => draft.packCode, (packCode: string) => onChange({ ...draft, packCode, route: [] })
      }
    />
  {:else}
    <p class="text-sm text-muted-foreground" role="status">
      No complete boxes are available. Create your own campaign from individual scenarios.
    </p>
  {/if}
{/if}
{#if box || custom}
  <TextField
    label="Campaign name (optional)"
    maxlength={80}
    placeholder={box?.name ?? 'Custom campaign'}
    bind:value={() => draft.name, (name: string) => onChange({ ...draft, name })}
  />
{/if}
{#if custom}
  <fieldset class="min-w-0 space-y-2" {id}>
    <legend class="mb-1 font-semibold">Scenario order</legend>
    {#if route.length}
      <ReorderableList
        label="Scenario order"
        bind:items={
          () => scenarios,
          (items: typeof scenarios) => onChange({ ...draft, route: items.map((item) => item.id) })
        }
      >
        {#snippet itemContent(item, i)}
          <div class="flex items-center justify-between">
            <span class="min-w-0 py-1">{i + 1}. {item.label}</span>
            <button
              aria-label={`Remove ${item.label}`}
              class="mc-action w-11 shrink-0 justify-center"
              id={`${id}-remove-${item.id}`}
              onclick={() => removeScenario(i)}
              type="button"
            >
              <X aria-hidden="true" class="size-4" />
            </button>
          </div>
        {/snippet}
      </ReorderableList>
    {:else if remaining.length}
      <p class="text-sm text-muted-foreground">
        Choose the first villain. You can mix scenarios from any box or pack.
      </p>
    {/if}
    {#if !remaining.length}
      <p class="text-sm text-muted-foreground" role="status">
        {route.length ? 'All scenarios added.' : 'No scenarios are available.'}
      </p>
    {:else}
      {#if route.length}
        <button
          aria-expanded={adding}
          class="mc-action"
          id={`${id}-add`}
          onclick={() => {
            adding = !adding;
            if (adding) void focusScenario();
          }}
          type="button"
        >
          {#if adding}Cancel{:else}<Plus aria-hidden="true" class="size-4" /> Add scenario{/if}
        </button>
      {/if}
      {#if adding || !route.length}
        <VillainPicker onChange={addScenario} sets={remaining} value="" />
      {/if}
    {/if}
  </fieldset>
{:else if box}
  {#if box.code === 'fne'}<fieldset class="min-w-0 space-y-2">
      <legend class="font-semibold">Villain order</legend>
      <p class="text-sm text-muted-foreground">Pick villains in play order. Kingpin comes last.</p>
      <div class="flex flex-wrap gap-2">
        {#each box.order.filter((code) => code !== 'kingpin') as code (code)}
          {const index = $derived(route.indexOf(code))}
          <Button
            aria-pressed={index >= 0}
            variant={index < 0 ? 'secondary' : 'primary'}
            onclick={() =>
              onChange({
                ...draft,
                route: index < 0 ? [...route, code] : route.filter((c) => c !== code),
              })}
          >
            {#if index >= 0}{`${index + 1}. `}{/if}
            {title(code)}
          </Button>{/each}
      </div>
      {#if !!route.length}<p aria-live="polite" class="text-sm">
          {[...route, 'kingpin'].map(title).join(' → ')}
        </p>{/if}
    </fieldset>{:else}<p class="text-sm text-muted-foreground">
      {box.order.map(title).join(' → ')}
    </p>{/if}
{/if}
