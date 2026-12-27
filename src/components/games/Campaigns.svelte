<script lang="ts">
  import {
    Button,
    Dialog,
    Dropdown,
    LinkCard,
    Notice,
    TextField,
  } from '@chrisjobando/obando-ui/svelte';
  import { Pencil, Trash2 } from '@lucide/svelte';
  import { onMount, tick, untrack } from 'svelte';

  import NewCampaign from '@/components/games/NewCampaign.svelte';
  import { archivedCampaigns, dismissCampaignArchives } from '@/components/games/preferences';
  import { guardDialog } from '@/components/sessions/dialogGuard';
  import LobbyError from '@/components/sessions/LobbyError.svelte';
  import { dialogInteractions } from '@/components/ui/dialogInteractions';
  import { ApiError } from '@/lib/clientFetch';

  import type { gameActions } from '@/components/games/requests';
  import type { CampaignEntry, GameOptions } from '@/lib/games';

  import { resolve } from '$app/paths';

  type Editor = { campaign: CampaignEntry; mode: 'delete' | 'rename'; trigger: Element | null };
  type Target = CampaignEntry | 'sync';

  let {
    actions,
    campaigns,
    sets,
    viewer,
  }: {
    actions: typeof gameActions;
    campaigns: CampaignEntry[];
    sets: GameOptions['sets'];
    viewer: string;
  } = $props();

  let draft = $state('');
  let editor = $state.raw<Editor>();
  let failure = $state.raw<{ error: Error; target: Target }>();
  const id = $props.id();
  let items = $state.raw(untrack(() => campaigns));
  let legacy = $state.raw<ReadonlySet<string>>();
  let notice = $state('');
  // Games is keyed by page data. Even a late import must clear only the key we read.
  const owner = untrack(() => viewer);
  let pending = $state.raw<Target>();
  let showArchived = $state(false);
  let storageWarning = $state('');

  const busy = $derived(!!pending);
  const count = $derived(items.filter((c) => c.archived).length);
  // Recheck after every confirmed change, including an explicit restore in this tab.
  const matches = $derived(items.filter((c) => c.archived === null && legacy?.has(c.id)));
  const name = $derived(draft.trim());
  const { oncancel, setOpen } = guardDialog(
    () => busy,
    (open) => {
      if (!open && editor) {
        const { trigger } = editor;
        editor = undefined;
        failure = undefined;
        void focusAfter(trigger);
      }
    }
  );
  const valid = $derived(name.length > 0 && name.length <= 80);
  const visible = $derived(
    items
      .filter((c) => showArchived || !c.archived)
      .toSorted((a, b) => Number(!a.next) - Number(!b.next))
  );

  onMount(() => {
    if (!items.some((c) => c.archived === null)) return;
    try {
      legacy = archivedCampaigns(owner);
    } catch {
      storageWarning = 'Could not check this browser’s old archives. Account archives still work.';
    }
  });

  function clearLegacy() {
    legacy = undefined;
    try {
      dismissCampaignArchives(owner);
    } catch {
      storageWarning = 'Could not clear this browser’s old archive list. You may be asked again.';
    }
  }

  function dismiss() {
    if (busy) return;
    clearLegacy();
    if (failure?.target === 'sync') failure = undefined;
    void focusAfter();
  }

  function edit(campaign: CampaignEntry, mode: Editor['mode'], close: () => void) {
    if (busy) return;
    close();
    draft = campaign.name;
    failure = undefined;
    editor = { campaign, mode, trigger: document.activeElement };
    void focusAfter();
  }

  async function focusAfter(previous?: Element | null, index?: number) {
    await tick();
    if (editor) {
      document.getElementById(`${id}-${editor.mode === 'rename' ? 'name' : 'cancel'}`)?.focus();
      return;
    }
    // Respect native dialog focus return and anyone who moved on while the request was pending.
    if (document.activeElement !== document.body) return;
    if (previous instanceof HTMLButtonElement && previous.isConnected) {
      previous.focus();
      return;
    }
    const next = index === undefined ? undefined : (visible[index] ?? visible[index - 1]);
    const link = next && document.getElementById(`${id}-campaign-${next.id}`);
    (link ?? document.getElementById(`${id}-toggle`) ?? document.getElementById(id))?.focus();
  }

  function recovery(cause: unknown) {
    if (cause instanceof ApiError) {
      if (cause.status === 404 || cause.status === 409)
        return new Error('The campaign list has changed. Refresh this page before trying again.');
      if (cause.status === 401 || cause.status === 400) return cause;
    }
    return new Error(
      'Could not confirm the change. Check your connection and refresh before retrying.'
    );
  }

  // Import replaces the full list, so never overlap it with an individual write.
  async function save(target: Target, change: () => Promise<string>) {
    if (busy) return;
    const index = target === 'sync' ? undefined : visible.indexOf(target);
    const previous = editor?.trigger ?? document.activeElement;
    pending = target;
    failure = undefined;
    try {
      notice = await change();
      editor = undefined;
    } catch (cause) {
      failure = { error: recovery(cause), target };
    } finally {
      pending = undefined;
    }
    await focusAfter(previous, index);
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!editor || busy) return;
    const { campaign, mode } = editor;
    if (mode === 'rename') {
      if (valid && name !== campaign.name) update(campaign, { name });
      return;
    }
    void save(campaign, async () => {
      await actions.deleteCampaign(campaign);
      items = items.filter((c) => c.id !== campaign.id);
      return `Deleted “${campaign.name}”. Logged games and sessions were kept.`;
    });
  }

  function sync() {
    if (!matches.length) return;
    void save('sync', async () => {
      const result = await actions.importCampaignArchives(matches.map((c) => c.id));
      items = result.campaigns;
      clearLegacy();
      return result.imported === 1 ? 'Synced 1 archive.' : `Synced ${result.imported} archives.`;
    });
  }

  function update(
    campaign: CampaignEntry,
    change: Parameters<typeof gameActions.updateCampaign>[1]
  ) {
    void save(campaign, async () => {
      const saved = await actions.updateCampaign(campaign, change);
      items = items.map((c) => (c.id === saved.id ? { ...c, ...saved } : c));
      return 'name' in change
        ? `Renamed campaign to “${saved.name}”.`
        : `“${saved.name}” ${saved.archived ? 'archived' : 'restored'}.`;
    });
  }
</script>

<section class="space-y-4">
  <header class="flex flex-wrap items-center justify-between gap-3">
    <h1 class="text-3xl font-bold tracking-tight sm:text-4xl" {id} tabindex="-1">My campaigns</h1>
    <NewCampaign {actions} {sets} />
  </header>
  {#if storageWarning}<Notice>{storageWarning}</Notice>{/if}
  {#if matches.length}
    <div class="space-y-2">
      <Notice>
        <p class="[overflow-wrap:anywhere]">
          {#if matches.length === 1}
            You hid “{matches[0].name}” in this browser.
          {:else}
            You hid {matches.length} campaigns in this browser.
          {/if}
          Sync to archive {matches.length === 1 ? 'it' : 'them'} across your devices. Either choice clears
          the old list from this browser.
        </p>
      </Notice>
      <div class="flex flex-wrap gap-2">
        <Button busy={pending === 'sync'} disabled={busy} onclick={sync}>
          {pending === 'sync' ? 'Syncing…' : 'Sync archives'}
        </Button>
        <Button disabled={busy} onclick={dismiss} variant="secondary">Keep visible</Button>
      </div>
    </div>
    {#if failure?.target === 'sync'}<LobbyError error={failure.error} />{/if}
  {/if}
  <p class="text-sm [overflow-wrap:anywhere] empty:sr-only" role="status">{notice}</p>
  {#if !items.length}
    <Notice kind="empty">
      Follow a box campaign or choose your own scenarios. A win unlocks the next scenario.
    </Notice>
  {:else}
    <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
      <p class="text-muted-foreground">
        Archiving hides a campaign across your devices. Its games stay in History.
      </p>
      <button
        aria-pressed={showArchived}
        class="mc-action"
        disabled={busy}
        id="{id}-toggle"
        onclick={() => (showArchived = !showArchived)}
        type="button"
      >
        {#if showArchived}Hide archived{:else}Show archived{/if} ({count})
      </button>
    </div>
    {#if !visible.length}
      <Notice kind="empty">All campaigns are archived.</Notice>
    {:else}
      <ul class="space-y-3">
        {#each visible as c (c.id)}
          {const { wins, losses } = $derived(c)}
          {const archiving = $derived(pending === c && !editor)}
          <li class="flex flex-wrap items-center justify-end gap-x-4">
            <LinkCard
              class="min-w-0 grow basis-72 [overflow-wrap:anywhere]"
              href={resolve(`/games?campaign=${encodeURIComponent(c.id)}`)}
              id="{id}-campaign-{c.id}"
            >
              <strong>{c.name}</strong>
              <span class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span>
                  {#if c.next}{`${wins}/${c.scenarios.length} won · Next: ${sets.find((s) => s.setCode === c.next)?.setName ?? c.next}`}{:else}Complete{/if}
                </span>
                <span class="tabular-nums">{wins}W · {losses}L</span>
              </span>
            </LinkCard>
            <div class="flex items-center gap-3">
              <button
                aria-busy={archiving}
                class="mc-action"
                disabled={busy}
                onclick={() => update(c, { archived: !c.archived })}
                type="button"
              >
                {#if archiving}
                  {c.archived ? 'Restoring…' : 'Archiving…'}
                {:else}
                  {c.archived ? 'Restore' : 'Archive'}
                {/if}
                <span class="sr-only"> {c.name}</span>
              </button>
              <Dropdown disabled={busy} label={`More actions for ${c.name}`} variant="secondary">
                {#snippet trigger()}More{/snippet}
                {#snippet children(close)}
                  <Button
                    aria-haspopup="dialog"
                    aria-label={`Rename ${c.name}`}
                    class="w-full justify-start"
                    disabled={busy}
                    onclick={() => edit(c, 'rename', close)}
                    variant="secondary"
                  >
                    <Pencil aria-hidden="true" class="size-4" /> Rename
                  </Button>
                  <Button
                    aria-haspopup="dialog"
                    aria-label={`Delete ${c.name}`}
                    class="w-full justify-start text-destructive"
                    disabled={busy}
                    onclick={() => edit(c, 'delete', close)}
                    variant="secondary"
                  >
                    <Trash2 aria-hidden="true" class="size-4" /> Delete
                  </Button>
                {/snippet}
              </Dropdown>
            </div>
            {#if !editor && failure?.target === c}
              <div class="w-full"><LobbyError error={failure.error} /></div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</section>

<Dialog
  bind:open={() => !!editor, setOpen}
  closeIcon
  {oncancel}
  title={editor?.mode === 'delete' ? 'Delete this campaign?' : 'Rename campaign'}
>
  {#if editor}
    {const deleting = $derived(editor.mode === 'delete')}
    <form class="min-w-0 space-y-4" onsubmit={submit} {@attach dialogInteractions}>
      {#if deleting}
        <p class="[overflow-wrap:anywhere]" id="{id}-consequences">
          Deleting “{editor.campaign.name}” permanently removes its progress. Logged games and
          sessions stay available but are no longer linked to the campaign. This can’t be undone.
        </p>
      {:else}
        <TextField
          autocomplete="off"
          disabled={busy}
          error={valid ? undefined : 'Enter a name of 1 to 80 characters.'}
          hint="Only you can see this name. Up to 80 characters."
          id="{id}-name"
          label="Campaign name"
          maxlength={80}
          required
          bind:value={draft}
        />
      {/if}
      {#if failure}<LobbyError error={failure.error} />{/if}
      <div class="ob-dialog-actions">
        <Button
          aria-describedby={deleting ? `${id}-consequences` : undefined}
          disabled={busy}
          id="{id}-cancel"
          onclick={() => setOpen(false)}
          variant="secondary"
        >
          Cancel
        </Button>
        {#if deleting}
          <Button
            aria-describedby="{id}-consequences"
            {busy}
            class="border-destructive text-destructive"
            type="submit"
            variant="secondary"
          >
            {busy ? 'Deleting…' : 'Delete campaign'}
          </Button>
        {:else}
          <Button {busy} disabled={!valid || name === editor.campaign.name} type="submit">
            {busy ? 'Saving…' : 'Save name'}
          </Button>
        {/if}
      </div>
    </form>
  {/if}
</Dialog>
