<script lang="ts">
  import { Button, Dialog } from '@chrisjobando/obando-ui/svelte';
  import { ChevronRight, Plus } from '@lucide/svelte';
  import { untrack } from 'svelte';
  import { fromAction } from 'svelte/attachments';

  import { EMPTY_CAMPAIGN } from '@/components/games/campaignDefaults';
  import CampaignFields from '@/components/games/CampaignFields.svelte';
  import { archiveCampaign, archivedCampaigns } from '@/components/games/preferences';
  import { guardDialog } from '@/components/sessions/dialogGuard';
  import LobbyError from '@/components/sessions/LobbyError.svelte';
  import { campaignPlan } from '@/lib/campaigns';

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
  let archived = $state(new Set<string>());
  let showArchived = $state(false);
  let notice = $state('');
  let draft = $state(EMPTY_CAMPAIGN);
  let busy = $state(false);
  let open = $state(false);
  let error: Error | null = $state(null);
  let toggle = $state<{ current: HTMLButtonElement | null }>({ current: null });
  let count = $derived(campaigns.filter((c) => archived.has(c.id)).length);
  $effect(() => {
    [viewer];
    return untrack(() => {
      try {
        archived = archivedCampaigns(viewer);
      } catch {
        notice = 'Could not read the archive in this browser.';
      }
    });
  });
  function updateArchive(campaign: CampaignSummary) {
    try {
      const archive = !archived.has(campaign.id);
      archived = archiveCampaign(viewer, campaign.id, archive);
      notice = `${campaign.name} ${archive ? 'archived' : 'restored'} in this browser.`;
      if (archive && !showArchived) toggle.current?.focus();
    } catch {
      notice = 'Could not save the archive in this browser. Check storage settings.';
    }
  }
  async function create(event: SubmitEvent & { currentTarget: EventTarget & HTMLFormElement }) {
    event.preventDefault();
    if (busy) return;
    busy = true;
    error = null;
    try {
      const id = await actions.createCampaign(draft);
      location.assign(`/games?campaign=${encodeURIComponent(id)}`);
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      busy = false;
      error = cause;
    }
  }

  $effect(() => {
    const next = open;
    untrack(() =>
      ((value) => {
        if (busy) return;
        open = value;
        error = null;
        draft = EMPTY_CAMPAIGN;
      })(next)
    );
  });
</script>

<section class="space-y-4">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <h2 class="text-xl font-semibold">My campaigns</h2>
    <Button
      onclick={() => {
        open = true;
      }}
    >
      <Plus aria-hidden="true" class="size-4" />
      New campaign
    </Button><Dialog
      bind:open={
        () => open,
        (value) => {
          if (!busy) open = value;
        }
      }
      title="New campaign"
    >
      <p>Win to advance, or retry after a loss. Only you can see campaign progress.</p>
      <form
        class="min-w-0 space-y-4"
        onsubmit={create}
        {@attach fromAction(guardDialog, () => busy)}
      >
        <fieldset class="min-w-0 space-y-4" disabled={busy}>
          <CampaignFields
            {draft}
            onChange={(value) => {
              draft = value;
            }}
            {sets}
          />
        </fieldset>
        {#if error}<LobbyError {error} />{/if}
        <div class="flex justify-end">
          <Button disabled={busy || typeof campaignPlan(draft, sets) === 'string'} type="submit">
            {#if busy}Starting…{:else}Start campaign{/if}
          </Button>
        </div>
      </form>
    </Dialog>
  </div>
  {#if !campaigns.length}<p class="ob-notice">
      Choose a box to track each scenario, retry losses and keep your game notes together.
    </p>{:else}
    <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
      <p class="text-muted-foreground">
        Archiving hides a campaign here in this browser only. Games stay in your history.
      </p>
      <button
        aria-pressed={showArchived}
        class="mc-action"
        onclick={() => (showArchived = !showArchived)}
        bind:this={toggle.current}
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
