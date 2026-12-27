<script lang="ts">
  import { ChevronRight } from '@lucide/svelte';
  import { onMount } from 'svelte';

  import NewCampaign from '@/components/games/NewCampaign.svelte';
  import { archiveCampaign, archivedCampaigns } from '@/components/games/preferences';

  import type { gameActions } from '@/components/games/requests';
  import type { CampaignSummary, GameOptions } from '@/lib/games';

  import { resolve } from '$app/paths';
  let {
    actions,
    campaigns,
    sets,
    viewer,
  }: {
    actions: typeof gameActions;
    campaigns: CampaignSummary[];
    sets: GameOptions['sets'];
    viewer: string;
  } = $props();
  let archived = $state.raw(new Set<string>());
  const count = $derived(campaigns.filter((c) => archived.has(c.id)).length);
  let notice = $state('');
  let showArchived = $state(false);
  const toggleId = $props.id();

  onMount(() => {
    try {
      archived = archivedCampaigns(viewer);
    } catch {
      notice = 'Could not read the archive in this browser.';
    }
  });

  function updateArchive(campaign: CampaignSummary) {
    try {
      const archive = !archived.has(campaign.id);
      archived = archiveCampaign(viewer, campaign.id, archive);
      notice = `${campaign.name} ${archive ? 'archived' : 'restored'} in this browser.`;
      if (archive && !showArchived) document.getElementById(toggleId)?.focus();
    } catch {
      notice = 'Could not save the archive in this browser. Check storage settings.';
    }
  }
</script>

<section class="space-y-4">
  <header class="flex flex-wrap items-center justify-between gap-3">
    <h1 class="text-3xl font-bold tracking-tight sm:text-4xl">My campaigns</h1>
    <NewCampaign {actions} {sets} />
  </header>
  {#if !campaigns.length}<p class="ob-notice">
      Follow a box campaign or choose your own scenarios. A win unlocks the next scenario.
    </p>{:else}
    <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
      <p class="text-muted-foreground">
        Archiving hides a campaign in this browser only. Its games stay in History.
      </p>
      <button
        aria-pressed={showArchived}
        class="mc-action"
        id={toggleId}
        onclick={() => (showArchived = !showArchived)}
        type="button"
      >
        {#if showArchived}Hide archived{:else}Show archived{/if} ({count})
      </button>
    </div>
    <p class="text-sm [overflow-wrap:anywhere]" role="status">
      {notice}
    </p>
    {#if !showArchived && count === campaigns.length}<p class="ob-notice">
        All campaigns are archived.
      </p>{:else}<div class="divide-y rounded-2xl border bg-card px-4">
        {#each campaigns
          .filter((c) => showArchived || !archived.has(c.id))
          .toSorted((a, b) => Number(!a.next) - Number(!b.next)) as c (c.id)}
          {const { wins, losses } = $derived(c)}
          <div class="flex flex-wrap items-center justify-between gap-x-4 py-2">
            <a
              class="flex min-w-0 grow basis-72 items-center gap-3 py-2 hover:underline"
              href={resolve(`/games?campaign=${encodeURIComponent(c.id)}`)}
            >
              <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <strong class="block">{c.name}</strong>
                <span class="text-sm text-muted-foreground">
                  {#if c.next}{`${wins}/${c.scenarios.length} won · Next: ${sets.find((s) => s.setCode === c.next)?.setName ?? c.next}`}{:else}Complete{/if}
                </span>
              </span>
              <span class="text-sm tabular-nums">
                {wins}W · {losses}L
              </span>
              <ChevronRight aria-hidden="true" class="size-4" />
            </a>
            <button class="mc-action" onclick={() => updateArchive(c)} type="button">
              {#if archived.has(c.id)}Restore{:else}Archive{/if}
              <span class="sr-only"> {c.name}</span>
            </button>
          </div>{/each}
      </div>{/if}
  {/if}
</section>
