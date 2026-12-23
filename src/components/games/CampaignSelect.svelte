<script lang="ts">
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

<label class="ob-field min-w-0">
  <span>Campaign</span>
  <select class="ob-control" onchange={(e) => onChange(e.currentTarget.value)} {value}>
    <option value="">Standalone game</option>
    {#if allowNew}<option value="new">New campaign</option>{/if}
    {#each campaigns.filter((c) => c.next) as c (c.id)}<option value={c.id}>
        {c.name} · {sets.find((s) => s.setCode === c.next)?.setName}
      </option>{/each}
  </select>
</label>
