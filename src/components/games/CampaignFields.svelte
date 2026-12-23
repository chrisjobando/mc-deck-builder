<script lang="ts">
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

<label class="ob-field">
  <span>Campaign box</span>
  <select
    class="ob-control"
    onchange={(e) => onChange({ ...draft, packCode: e.currentTarget.value, route: [] })}
    required
    value={draft.packCode}
  >
    <option value="">Choose a box</option>
    {#each boxes as b (b.code)}<option value={b.code}>
        {b.name}
      </option>{/each}
  </select>
</label>
{#if box}
  <label class="ob-field">
    <span>Campaign name (optional)</span>
    <input
      class="ob-control"
      maxlength={80}
      oninput={(e) => onChange({ ...draft, name: e.currentTarget.value })}
      placeholder={box.name}
      value={draft.name}
    />
  </label>
  {#if box.code === 'fne'}<fieldset class="min-w-0 space-y-2">
      <legend class="font-semibold">Villain order</legend>
      <p class="text-sm text-muted-foreground">Pick villains in play order. Kingpin comes last.</p>
      <div class="flex flex-wrap gap-2">
        {#each box.order.filter((code) => code !== 'kingpin') as code (code)}
          {const index = $derived(route.indexOf(code))}
          <button
            aria-pressed={index >= 0}
            class="ob-button"
            data-variant={index < 0 ? 'secondary' : 'primary'}
            onclick={() =>
              onChange({
                ...draft,
                route: index < 0 ? [...route, code] : route.filter((c) => c !== code),
              })}
            type="button"
          >
            {#if index >= 0}{`${index + 1}. `}{/if}
            {title(code)}
          </button>{/each}
      </div>
      {#if !!route.length}<p aria-live="polite" class="text-sm">
          {[...route, 'kingpin'].map(title).join(' → ')}
        </p>{/if}
    </fieldset>{:else}<p class="text-sm text-muted-foreground">
      {box.order.map(title).join(' → ')}
    </p>{/if}
{/if}
