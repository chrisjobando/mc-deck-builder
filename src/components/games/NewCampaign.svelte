<script lang="ts">
  import { Button, Dialog } from '@chrisjobando/obando-ui/svelte';
  import { Plus } from '@lucide/svelte';

  import { EMPTY_CAMPAIGN } from '@/components/games/campaignDefaults';
  import CampaignFields from '@/components/games/CampaignFields.svelte';
  import { guardDialog } from '@/components/sessions/dialogGuard';
  import LobbyError from '@/components/sessions/LobbyError.svelte';
  import { draftAction } from '@/components/sessions/requests';
  import { dialogInteractions } from '@/components/ui/dialogInteractions';
  import { campaignPlan } from '@/lib/campaigns';

  import type { gameActions } from '@/components/games/requests';
  import type { EncounterSet } from '@/lib/lobby';

  import { goto, refreshAll } from '$app/navigation';
  import { resolve } from '$app/paths';

  let {
    actions,
    sets,
    variant = 'primary',
  }: {
    actions: typeof gameActions;
    sets: EncounterSet[];
    variant?: 'primary' | 'secondary';
  } = $props();

  let busy = $state(false);
  let code = $state('');

  async function create(event: SubmitEvent) {
    event.preventDefault();
    if (busy || code || invalid) return;
    busy = true;
    error = null;
    try {
      code = await actions.createCampaignSession(draft);
      await draftAction(code, { status: 'drafting' });
      if (dialog?.open) await goto(resolve('/sessions/[code]', { code }));
    } catch (cause) {
      error =
        cause instanceof Error
          ? cause
          : new Error(code ? 'Could not open the draft.' : 'Could not start the campaign.');
    } finally {
      busy = false;
    }
  }

  let dialog = $state<HTMLDialogElement>();
  let draft = $state(EMPTY_CAMPAIGN);
  let error = $state<Error | null>(null);
  const invalid = $derived(typeof campaignPlan(draft, sets) === 'string');
  const { oncancel, setOpen } = guardDialog(
    () => busy,
    (value) => (open = value)
  );

  async function onclose() {
    draft = EMPTY_CAMPAIGN;
    error = null;
    if (code) {
      // The campaign and room already exist. Keep the room link until the list is current.
      try {
        await refreshAll();
      } catch (cause) {
        error = new Error('Your campaign is saved, but the list could not refresh.', { cause });
        return;
      }
      code = '';
    }
  }

  let open = $state(false);
</script>

{#snippet roomLink()}
  <a class="ob-button" href={resolve('/sessions/[code]', { code })}>Open session {code}</a>
{/snippet}

{#if code && !open}
  {#if error}<LobbyError {error} />{/if}
  {@render roomLink()}
{:else}
  <Button aria-haspopup="dialog" onclick={() => setOpen(true)} {variant}>
    {#if variant === 'primary'}<Plus aria-hidden="true" class="size-4" />{/if}
    New campaign
  </Button>
{/if}
<Dialog
  bind:element={dialog}
  bind:open={() => open, setOpen}
  {oncancel}
  {onclose}
  title="New campaign"
>
  {#if open && code}
    <div class="min-w-0 space-y-4" {@attach dialogInteractions}>
      {#if busy}
        <p role="status">Opening the first draft…</p>
      {:else}
        {#if error}<LobbyError {error} />{/if}
        <p>
          Your campaign and first session are saved. Open the session and choose
          <strong>Start draft</strong> if the draft hasn’t started.
        </p>
        {@render roomLink()}
      {/if}
    </div>
  {:else if open}
    <form class="min-w-0 space-y-4" onsubmit={create} {@attach dialogInteractions}>
      <p class="text-sm text-muted-foreground">
        You’ll draft heroes for the first scenario next. You can add other players there. Only you
        can see campaign progress.
      </p>
      <fieldset class="min-w-0 space-y-4" disabled={busy}>
        <CampaignFields {draft} onChange={(value) => (draft = value)} {sets} />
      </fieldset>
      {#if error}<LobbyError {error} />{/if}
      <div class="flex justify-end">
        <Button {busy} disabled={invalid} type="submit">
          {busy ? 'Starting…' : 'Start campaign'}
        </Button>
      </div>
    </form>
  {/if}
</Dialog>
