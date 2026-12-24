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
  let { lobby, preview }: { lobby?: PreviewLobby; preview: NonNullable<App.Locals['preview']> } =
    $props();
  let activeRequest = $state.raw<AbortController>();
  const busy = $derived(!!activeRequest);
  const {
    canJoin = false,
    remaining = 0,
    status,
  } = $derived.by(() => {
    if (preview.player === 'guest')
      return { status: 'Choose a player to see their decks and sessions.' };
    if (!lobby) return { status: 'Open a session you host to add players or simulate picks.' };
    if (lobby.error) return { status: 'Refresh the lobby to use the team controls.' };

    const { session } = lobby;
    if (session.hostId !== preview.player)
      return { status: 'Only the host can add players or simulate picks.' };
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
    { label: 'Guest · public screens', value: 'guest' },
    ...preview.profiles.map(({ id, name }) => ({ label: name, value: id })),
  ]);

  function pick() {
    void run('pick');
  }

  // Keep autoplay only while the same lobby still has eligible seats.
  const pickLobby = $derived(remaining ? lobby : undefined);
  let pickMode = $derived<'auto' | 'manual' | undefined>(pickLobby && 'manual');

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
  class="border-b bg-card text-sm"
  data-preview-controls
>
  <div class="mx-auto grid max-w-7xl gap-2 px-4 py-3">
    <div class="flex flex-wrap items-center justify-between gap-x-4">
      <div>
        <h2 class="font-semibold" id="local-preview-heading">Local app preview</h2>
        <p class="text-xs text-muted-foreground">Isolated sample data · resets when server stops</p>
      </div>
      <div class="flex flex-wrap gap-x-5">
        <a class="mc-action" href="/decks">My decks</a>
        <a class="mc-action" href="/sessions">Multiplayer</a>
      </div>
    </div>
    <div class="flex flex-wrap items-end gap-2 sm:gap-3">
      <form
        action="/_preview/player"
        class="min-w-0 flex-1 basis-56"
        data-sveltekit-reload
        method="post"
        onchange={({ currentTarget }) => {
          stop();
          currentTarget.requestSubmit();
          // Keep the active player selected if the browser's unsaved-work prompt is cancelled.
          currentTarget.reset();
        }}
      >
        <input
          name="returnTo"
          type="hidden"
          value={page.url.pathname + page.url.search + page.url.hash}
        />
        <Select
          {@attach selectionMotion}
          id="preview-player"
          label="Browse as"
          name="player"
          {options}
          aria-describedby="preview-player-hint"
          defaultValue={preview.player}
          value={preview.player}
          disabled={!mounted || busy}
        />
        <span class="sr-only" id="preview-player-hint">Changing players reloads this preview.</span>
      </form>
      <Button
        class="grow sm:grow-0"
        disabled={busy || pickMode === 'auto' || !canJoin}
        onclick={() => void run('join')}
        variant="secondary"
      >
        Add sample players
      </Button>
      <Button
        class="grow sm:grow-0"
        disabled={busy || pickMode !== 'manual'}
        onclick={pick}
        variant="secondary"
      >
        Simulate next pick
      </Button>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-x-4">
      <Switch
        id="preview-autoplay"
        label="Autoplay other players"
        checked={pickMode === 'auto'}
        disabled={!pickMode || (busy && pickMode === 'manual')}
        onchange={({ currentTarget }) => (pickMode = currentTarget.checked ? 'auto' : 'manual')}
      />
      <p class="text-muted-foreground [overflow-wrap:anywhere]" data-preview-status role="status">
        {#if busy}
          Updating the team…
        {:else}
          {#if message}<span data-preview-message>{message}</span>{/if}
          {status}
        {/if}
      </p>
    </div>
    {#if error}
      <p class="ob-notice" data-kind="error" data-preview-error role="alert">{error}</p>
    {/if}
  </div>
</aside>
