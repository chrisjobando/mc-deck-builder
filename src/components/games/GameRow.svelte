<script lang="ts">
  import { ChevronDown } from '@lucide/svelte';
  import { untrack } from 'svelte';

  import { playerRecord } from '@/lib/games';

  import type { Snippet } from 'svelte';

  import type { GameItem } from '@/lib/games';
  let {
    children,
    game,
    initialOpen,
  }: {
    children: Snippet;
    game: GameItem;
    initialOpen: boolean;
  } = $props();
  const DATE = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
  function formatDate(date: string) {
    return DATE.format(new Date(date));
  }
  let visited = $state(untrack(() => initialOpen));
  let player = $derived(playerRecord(game));
</script>

<details
  class="mc-disclosure scroll-mt-24"
  id={`game-${game.id}`}
  ontoggle={(e) => {
    if (e.currentTarget.open) visited = true;
  }}
  open={initialOpen}
>
  <summary class="gap-3 py-4">
    <span
      class={game.won
        ? 'mc-badge w-14 justify-center text-(--ob-success)'
        : 'mc-badge w-14 justify-center text-destructive'}
    >
      {#if game.won}Win{:else}Loss{/if}
    </span>
    <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">
      <span class="block">
        {player?.heroName} vs {game.villainName}
      </span>
      <span class="block text-sm font-normal text-muted-foreground">
        {#if game.expert}Expert{:else}Standard{/if} ·
        {#if game.players.length === 1}Solo{:else}{`${game.players.length} heroes`}{/if}
        {#if player?.deckName}{` · ${player.deckName}`}{:else}{/if}
      </span>
      <time class="text-xs font-normal sm:hidden" datetime={game.playedOn}>
        {formatDate(game.playedOn)}
      </time>
    </span>
    <time
      class="hidden text-sm font-normal text-muted-foreground sm:block"
      datetime={game.playedOn}
    >
      {formatDate(game.playedOn)}
    </time>
    <ChevronDown aria-hidden="true" class="size-4" />
  </summary>
  {#if visited}{@render children?.()}{/if}
</details>
