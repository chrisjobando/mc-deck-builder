<script lang="ts">
  import { ALL_PACKS } from '@/lib/packs';

  import type { Snippet } from 'svelte';

  import type { GameHistory } from '@/lib/games';
  import type { SessionSummary } from '@/lib/lobby';

  import { resolve } from '$app/paths';
  let {
    activeSession,
    campaign,
    children,
    confirmed,
  }: {
    activeSession: Pick<SessionSummary, 'inviteCode' | 'status'> | null;
    campaign: NonNullable<GameHistory['campaign']>;
    children: Snippet;
    confirmed?: string;
  } = $props();
  let { scenarios, next, id, name, packCode } = $derived(campaign);
  let box = $derived(ALL_PACKS.find((pack) => pack.code === packCode)?.name);
  const sessionAction = {
    building: 'Continue building',
    completed: 'Log attempt',
    draft: 'Open lobby',
    drafting: 'Resume draft',
  };
</script>

<section class="space-y-3">
  <header class="min-w-0 space-y-1 [overflow-wrap:anywhere]">
    <h1 class="text-3xl font-bold tracking-tight sm:text-4xl">{name}</h1>
    <p class="text-sm text-muted-foreground">
      {#if box && box !== name}{`${box} · `}{/if}
      {next
        ? `Scenario ${scenarios.indexOf(next) + 1} of ${scenarios.length}`
        : 'Campaign complete'}
    </p>
  </header>
  <ol class="divide-y rounded-2xl border bg-card px-4 text-sm">
    {#each campaign.steps as { id: code, label, wins, losses }, index (code)}
      {const attempts = $derived(wins + losses)}
      {const active = $derived(next === code)}
      <li
        aria-current={active ? 'step' : undefined}
        class={`flex flex-wrap items-center gap-x-3 gap-y-1 py-3 motion-safe:transition-colors ${confirmed === code && wins ? 'bg-accent' : ''}`}
      >
        <span class="text-muted-foreground">{index + 1}.</span>
        <span class="min-w-0 grow basis-32 font-semibold [overflow-wrap:anywhere]">
          {label}
        </span>
        {#if attempts > 0}<span class="tabular-nums">
            {attempts}
            {#if attempts === 1}attempt{:else}attempts{/if} · {wins}W · {losses}L
          </span>{/if}
        {#if active}
          <div class="mt-2 flex w-full flex-wrap items-center gap-2">
            {#if activeSession?.status === 'completed'}
              <a class="ob-button" href={resolve(`/games?session=${activeSession.inviteCode}`)}>
                <span>{sessionAction.completed}</span>
              </a>
              <a
                class="mc-action"
                href={resolve('/sessions/[code]', { code: activeSession.inviteCode })}
              >
                View session
              </a>
            {:else if activeSession}
              <a
                class="ob-button"
                href={resolve('/sessions/[code]', { code: activeSession.inviteCode })}
              >
                <span>{sessionAction[activeSession.status]}</span>
              </a>
              {@render children()}
            {:else}
              <a class="ob-button" href={resolve(`/games?newSession=${encodeURIComponent(id)}`)}>
                <span>{losses ? 'Retry scenario' : 'Next scenario'}</span>
              </a>
              {@render children()}
            {/if}
          </div>
          <p class="w-full text-muted-foreground">
            You can change your hero or deck between games.
          </p>
        {:else}
          <span class="text-muted-foreground">{wins ? 'Won' : 'Upcoming'}</span>
        {/if}
      </li>{/each}
  </ol>
</section>
