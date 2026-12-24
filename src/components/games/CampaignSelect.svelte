<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Select } from '@chrisjobando/obando-ui/svelte';

  import type { Campaign } from '@/lib/campaigns';
  import type { EncounterSet } from '@/lib/lobby';
  let {
    campaigns,
    onChange,
    sets,
    value,
    allowNew,
  }: {
    allowNew?: boolean;
    campaigns: Campaign[];
    onChange: (id: string) => void;
    sets: EncounterSet[];
    value: string;
  } = $props();
</script>

<Select
  {@attach selectionMotion}
  label="Campaign"
  bind:value={() => value, onChange}
  options={[
    { value: '', label: 'Standalone game' },
    ...(allowNew ? [{ value: 'new', label: 'New campaign' }] : []),
    ...campaigns
      .filter((c) => c.next)
      .map((c) => ({
        value: c.id,
        label: `${c.name} · ${sets.find((s) => s.setCode === c.next)?.setName ?? c.next}`,
      })),
  ]}
/>
