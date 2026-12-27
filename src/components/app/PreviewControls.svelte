<script module lang="ts">
  import { createContext } from 'svelte';

  import type { useLobby } from '@/components/sessions/useLobby.svelte.ts';

  export type PreviewLobby = ReturnType<typeof useLobby>;
  export const [getLobbyRegistration, setLobbyRegistration, hasLobbyRegistration] =
    createContext<(lobby: PreviewLobby) => () => void>();
</script>

<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Button, Select, Switch } from '@chrisjobando/obando-ui/svelte';
  import { onMount } from 'svelte';

  import { MAX_PLAYERS } from '@/lib/sessionConstants';

  import { beforeNavigate } from '$app/navigation';
  import { page } from '$app/state';

  const FAILED = 'Could not confirm the update. Refresh the lobby and try again.';
  let {
    frameName,
    lobby,
    preview,
  }: {
    frameName?: string;
    lobby?: PreviewLobby;
    preview: NonNullable<App.Locals['preview']>;
  } = $props();
  let activeRequest = $state.raw<AbortController>();
  const busy = $derived(!!activeRequest);
  const {
    canJoin = false,
    remaining = 0,
    status,
  } = $derived.by(() => {
    if (preview.player === 'guest')
      return { status: 'Choose a player to see their decks and sessions.' };
    if (!lobby) return { status: 'Open a session you host.' };
    if (lobby.error) return { status: 'Refresh the lobby to use team controls.' };

    const { session } = lobby;
    if (session.hostId !== preview.player)
      return { status: 'Only the host can use team controls.' };
    if (session.status !== 'draft' && session.status !== 'drafting')
      return { status: 'Drafting has ended.' };

    const canJoin = session.participants.length < MAX_PLAYERS;
    if (session.status === 'draft')
      return { canJoin, status: 'Start the draft to simulate picks.' };

    const remaining = session.participants.filter(
      (seat) =>
        seat.userId !== preview.player &&
        !seat.managed &&
        !seat.isLocked &&
        !seat.heroCardId &&
        !seat.deckId &&
        preview.profiles.some((profile) => profile.id === seat.userId)
    ).length;
    return {
      canJoin,
      remaining,
      status: remaining ? `Other picks remaining: ${remaining}` : 'No other picks to simulate.',
    };
  });
  let error = $state('');
  let message = $state('');
  let mounted = $state(false);

  const options = $derived([
    { label: 'Guest', value: 'guest' },
    ...preview.profiles.map(({ id, name }) => ({ label: name, value: id })),
  ]);

  function pick() {
    void run('pick');
  }

  // Keep autoplay only while the same lobby still has eligible seats.
  const pickLobby = $derived(remaining ? lobby : undefined);
  let pickMode = $derived<'auto' | 'manual' | undefined>(pickLobby && 'manual');
  let selectedPlayer = $derived(preview.player);

  async function run(action: 'join' | 'pick') {
    const current = action === 'pick' ? pickLobby : canJoin && lobby;
    if (!current || busy) return;

    const before = remaining;
    const controller = new AbortController();
    activeRequest = controller;
    error = '';
    message = '';
    try {
      const response = await fetch('/_preview/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, code: current.session.inviteCode, player: preview.player }),
        signal: controller.signal,
      });
      const result: { error?: string; message?: string } = await response.json();
      await current.refresh();
      if (controller.signal.aborted || current !== lobby) return;

      if (!response.ok) error = result.error || FAILED;
      else if (!result.message || current.error || (action === 'pick' && remaining >= before))
        error = FAILED;
      else message = result.message;
    } catch {
      if (!controller.signal.aborted && current === lobby) error = FAILED;
    } finally {
      activeRequest = undefined;
      if (error) stop();
    }
  }

  function schedulePick() {
    if (pickMode !== 'auto' || busy) return;
    const timer = setTimeout(pick, 750);
    return () => clearTimeout(timer);
  }

  function stop() {
    if (pickMode === 'auto') pickMode = 'manual';
    activeRequest?.abort();
  }

  beforeNavigate(() => {
    stop();
    error = '';
    message = '';
  });
  onMount(() => {
    mounted = true;
    return () => activeRequest?.abort();
  });
  $effect(schedulePick);
</script>

<aside
  aria-labelledby="local-preview-heading"
  class="grid grid-cols-1 items-center gap-x-4 gap-y-1 border-b border-border bg-card px-2 py-1 text-sm min-[24rem]:px-3 sm:grid-cols-2 sm:px-4 lg:grid-cols-[auto_auto_minmax(0,1fr)]"
  data-preview-controls
>
  <div class="flex min-w-0 items-center gap-3 lg:gap-4">
    <div class="shrink-0">
      <span class="block font-medium" id="local-preview-heading">Demo tools</span>
      <span class="block text-xs text-muted-foreground">Synthetic data</span>
    </div>
    <form
      action="/_preview/player"
      class="min-w-0 flex-1 lg:w-52 lg:flex-none [&_.ob-field]:grid-cols-[auto_1fr] [&_.ob-field]:items-center"
      data-sveltekit-reload
      method="post"
      target={frameName}
    >
      <input
        name="returnTo"
        type="hidden"
        value={page.url.pathname + page.url.search + page.url.hash}
      />
      <Select
        {@attach selectionMotion}
        class="sm:text-sm"
        id="preview-player"
        label="Browse as"
        name="player"
        {options}
        aria-describedby="preview-player-hint"
        bind:value={selectedPlayer}
        disabled={!mounted || busy}
        onchange={({ currentTarget }) => {
          stop();
          currentTarget.form?.requestSubmit();
          // Until the frame reloads, an unsaved-work prompt can still cancel the switch.
          selectedPlayer = preview.player;
        }}
      />
      <span class="sr-only" id="preview-player-hint">Changing players reloads this preview.</span>
    </form>
  </div>
  <div class="grid grid-cols-2 gap-2">
    <Button
      class="px-1.5 md:px-3"
      disabled={busy || pickMode === 'auto' || !canJoin}
      onclick={() => void run('join')}
      variant="secondary"
    >
      Add sample players
    </Button>
    <Button
      class="px-1.5 md:px-3"
      disabled={busy || pickMode !== 'manual'}
      onclick={pick}
      variant="secondary"
    >
      Simulate next pick
    </Button>
  </div>
  <div
    class="grid grid-cols-2 items-center gap-2 sm:col-span-2 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-4 lg:col-span-1"
  >
    <Switch
      id="preview-autoplay"
      label="Autoplay other players"
      checked={pickMode === 'auto'}
      disabled={!pickMode || (busy && pickMode === 'manual')}
      onchange={({ currentTarget }) => (pickMode = currentTarget.checked ? 'auto' : 'manual')}
    />
    <div class="text-end text-xs text-muted-foreground [overflow-wrap:anywhere]">
      <p data-preview-status role="status">
        {#if busy}
          Updating the team…
        {:else}
          {#if message}
            <span class="block text-foreground" data-preview-message>{message}</span>
          {/if}
          {status}
        {/if}
      </p>
      {#if error}
        <p class="text-destructive" data-kind="error" data-preview-error role="alert">{error}</p>
      {/if}
    </div>
  </div>
</aside>
