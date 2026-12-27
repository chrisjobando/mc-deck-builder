<script lang="ts">
  import { Button, Dialog } from '@chrisjobando/obando-ui/svelte';
  import { untrack } from 'svelte';

  import GameForm from '@/components/games/GameForm.svelte';
  import { rememberResult } from '@/components/games/preferences';
  import { guardDialog } from '@/components/sessions/dialogGuard';
  import LobbyError from '@/components/sessions/LobbyError.svelte';
  import { dialogInteractions } from '@/components/ui/dialogInteractions';

  import type { Snippet } from 'svelte';

  import type { gameActions } from '@/components/games/requests';
  import type { Campaign } from '@/lib/campaigns';
  import type { GameOptions, GameRematch } from '@/lib/games';
  let {
    actions,
    campaign,
    children,
    preset,
    rematch,
    viewer,
  }: {
    actions: typeof gameActions;
    campaign: Campaign | null;
    children: Snippet<[() => void]>;
    preset?: string;
    rematch?: GameRematch;
    viewer: string;
  } = $props();
  const initialSource = untrack(() => preset);
  const { oncancel, setOpen } = guardDialog(
    () => saving,
    (value) => (open = value)
  );
  let source = $state(initialSource ?? 'manual');
  let open = $state(!!initialSource);
  let saving = $state(false);
  let options = $state<GameOptions>();
  let error = $state<Error>();
  let attempt = $state(0);
  $effect(() => {
    [actions, attempt, open];
    return untrack(() => {
      if (!open) return;
      const controller = new AbortController();
      const { signal } = controller;
      actions.options(signal).then(
        (result) => {
          if (!signal.aborted) options = result;
        },
        (cause) => {
          if (!signal.aborted) error = cause;
        }
      );
      return () => controller.abort();
    });
  });
  let unavailable = $derived(
    options &&
      source !== 'manual' &&
      !options.decks.some((deck) => `deck:${deck.id}` === source) &&
      !options.sessions.some((room) => `session:${room.code}` === source)
  );
  let stale = $derived(
    options &&
      campaign &&
      !options.campaigns.some((c) => c.id === campaign.id && c.next === campaign.next)
  );

  function onclose() {
    if (unavailable) source = 'manual';
    options = undefined;
    error = undefined;
  }
</script>

{@render children(() => setOpen(true))}
<Dialog bind:open={() => open, setOpen} {oncancel} {onclose} title="Log game">
  <div class="mc-step-dialog" {@attach dialogInteractions}>
    {#if options && !unavailable && !stale}<GameForm
        busy={saving}
        campaign={campaign ?? undefined}
        initialSource={source}
        onBusy={(value) => {
          saving = value;
        }}
        onLog={async (input) => {
          await actions.log(input);
          rememberResult(viewer, input);
        }}
        {options}
        {rematch}
      />{:else}
      <p role="status">
        {#if stale}Campaign progress changed. Reload to see the next scenario.{:else}{#if unavailable}That
            deck or completed session is unavailable. Only the host can log a session.{:else}{#if error}Game
              options unavailable.{:else}Loading game options…{/if}{/if}{/if}
      </p>
      {#if error}
        <LobbyError {error} />
        <Button
          onclick={() => {
            error = undefined;
            attempt = attempt + 1;
          }}
        >
          Try again
        </Button>
      {/if}
    {/if}
  </div>
</Dialog>
