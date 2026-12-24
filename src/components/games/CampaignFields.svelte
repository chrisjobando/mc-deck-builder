<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Button, Select, TextField } from '@chrisjobando/obando-ui/svelte';

  import { campaignBoxes } from '@/lib/campaigns';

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
  let boxes = $derived(campaignBoxes(sets));
  let box = $derived(boxes.find((b) => b.code === draft.packCode));
  let { route } = $derived(draft);
  let title = $derived((code: string) => sets.find((s) => s.setCode === code)?.setName);
</script>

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
{#if box}
  <TextField
    label="Campaign name (optional)"
    maxlength={80}
    placeholder={box.name}
    bind:value={() => draft.name, (name: string) => onChange({ ...draft, name })}
  />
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
