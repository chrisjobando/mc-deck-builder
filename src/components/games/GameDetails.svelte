<script lang="ts">
  import { Button } from '@chrisjobando/obando-ui/svelte';
  import { Dialog } from '@chrisjobando/obando-ui/svelte';
  import { Trash2 } from '@lucide/svelte';

  import AspectChip from '@/components/cards/AspectChip.svelte';
  import { createGameDeletion } from '@/components/games/gameDeletion';
  import GameLogger from '@/components/games/GameLogger.svelte';
  import { rememberResult } from '@/components/games/preferences';
  import { gameActions } from '@/components/games/requests';
  import LobbyError from '@/components/sessions/LobbyError.svelte';
  import { dialogInteractions } from '@/components/ui/dialogInteractions';
  import { gameRematch } from '@/lib/games';

  import type { GameCard, GameHistory, GameItem, GameRecord } from '@/lib/games';

  import { resolve } from '$app/paths';
  let {
    actions,
    campaign,
    game,
    viewer,
  }: {
    actions: typeof gameActions;
    campaign: GameHistory['campaign'];
    game: GameItem;
    viewer: string;
  } = $props();

  let snapshot: { cards: GameCard[]; hero: string } | undefined = $state(undefined);
  let error: Error | null = $state(null);
  let busy = $state(false);
  let deleting = $state(false);
  const deletion = createGameDeletion((pending) => {
    deleting = pending;
  });
  let owned = $derived(game.players.filter((p) => p.deckId));
  async function run(player?: GameRecord['players'][number]) {
    if (busy) return;
    busy = true;
    error = null;
    try {
      if (!player) {
        if (!(await deletion.run(() => actions.remove(game.id)))) return;
        const url = new URL(location.href);
        url.searchParams.delete('deck');
        url.searchParams.delete('session');
        rememberResult(viewer, {
          campaignId: url.searchParams.get('campaign') ?? undefined,
          kind: 'removed',
        });
        location.assign(url.pathname + url.search);
      } else {
        snapshot = {
          cards: await actions.cards(game.id, player.heroCardId),
          hero: player.heroName,
        };
        busy = false;
      }
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      error = cause;
      busy = false;
    }
  }

  let dialog1 = $state(false);
</script>

<div class="space-y-3 pb-4 text-sm [overflow-wrap:anywhere]">
  {#if game.campaignId}<p>
      Campaign:
      <a class="underline" href={resolve(`/games?campaign=${encodeURIComponent(game.campaignId)}`)}>
        {game.campaignName}
      </a>
    </p>{/if}
  {#if game.sessionName}<p>Session: {game.sessionName}</p>{/if}
  {#if game.moduleNames.length > 0}<p>Encounter sets: {game.moduleNames.join(', ')}</p>{/if}
  {#each game.players as p (p.heroCardId)}<div class="flex flex-wrap items-center gap-2">
      <strong>
        {p.heroName}
        {#if p.mine && game.players.length > 1}
          (you){:else}{/if}
      </strong>
      {#each p.aspects as a (a)}<AspectChip aspect={a} size="xs" />{/each}
      {#if p.deckName}<span>{p.deckName}</span>{/if}
    </div>{/each}
  {#if game.notes}<p class="whitespace-pre-wrap border-l-2 border-ring pl-3">{game.notes}</p>{/if}
  {#if snapshot}<div class="space-y-2">
      <h3 class="font-semibold">
        {snapshot.hero} as played · {snapshot.cards.reduce((sum, c) => sum + c.quantity, 0)}
        cards
      </h3>
      <ul class="grid gap-x-5 sm:grid-cols-2">
        {#each snapshot.cards as c (c.cardId)}<li class="border-b py-1">
            {c.quantity}× {c.name}
            {#if c.signature}<span class="ml-2 text-xs text-muted-foreground">Signature</span>{/if}
          </li>{/each}
      </ul>
    </div>{/if}
  {#if error}<LobbyError {error} />{/if}
  <div class="flex flex-wrap items-center gap-x-4">
    <GameLogger
      {actions}
      campaign={campaign?.next === game.villainSetCode ? campaign : null}
      rematch={gameRematch(game)}
      {viewer}
    >
      {#snippet children(openLogger)}
        <button onclick={openLogger} class="mc-action" disabled={busy} type="button">
          Log rematch
        </button>
      {/snippet}
    </GameLogger>
    {#each owned as player (player.heroCardId)}<button
        class="mc-action"
        disabled={busy}
        onclick={() => void run(player)}
        type="button"
      >
        {#if owned.length > 1}{`View ${player.heroName} as played`}{:else}View deck as played{/if}
      </button>{/each}
    {#if game.canRemove}<button
        class="mc-action ml-auto text-destructive"
        disabled={busy}
        onclick={() => {
          dialog1 = true;
        }}
        type="button"
      >
        <Trash2 aria-hidden="true" class="size-4" />
        Delete game
      </button><Dialog bind:open={dialog1} closeIcon title="Delete this game?">
        <p {@attach dialogInteractions}>
          This removes the result and saved card lists
          {#if game.sessionName && game.players.length > 1}
            for everyone in the session{:else}{/if}. Your decks won’t change.
        </p>
        <div class="flex justify-end gap-3">
          <Button
            variant="secondary"
            onclick={() => {
              dialog1 = false;
            }}
          >
            Cancel
          </Button>
          <Button
            disabled={busy}
            onclick={() => {
              dialog1 = false;
              void run();
            }}
          >
            Delete game
          </Button>
        </div>
      </Dialog>{/if}
  </div>
  {#if deleting}
    <p
      role="status"
      aria-live="polite"
      aria-atomic="true"
      class="mt-4 border-l-2 border-ring pl-3 text-sm font-medium"
    >
      Deleting game… Waiting for acknowledgment. Your played game remains here until the request
      succeeds.
    </p>
  {/if}
</div>
