<script lang="ts">
  import { ALL_PACKS } from '@/lib/packs';

  import type { Snippet } from 'svelte';

  import type { GameHistory } from '@/lib/games';

  import { resolve } from '$app/paths';
  let {
    campaign,
    children,
    confirmed,
  }: {
    campaign: NonNullable<GameHistory['campaign']>;
    children: Snippet;
    confirmed?: string;
  } = $props();
  let { scenarios, next, id, name, packCode } = $derived(campaign);
  let box = $derived(ALL_PACKS.find((pack) => pack.code === packCode)?.name);
</script>

<section class="space-y-3">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div class="min-w-0 [overflow-wrap:anywhere]">
      <h2 class="text-xl font-semibold">{name}</h2>
      <p class="text-sm text-muted-foreground">
        {#if box && box !== name}{`${box} · `}{/if}
        {#if next}{`Scenario ${scenarios.indexOf(next) + 1} of ${scenarios.length}`}{:else}Campaign
          complete{/if}
      </p>
    </div>
  </div>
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
        <span class={active ? 'mc-badge' : 'text-muted-foreground'}>
          {#if wins}Won{:else}{#if active}{#if losses}Retry{:else}Next{/if}{:else}Upcoming{/if}{/if}
        </span>
        {#if active}<div class="mt-2 flex w-full flex-wrap items-center gap-x-4 gap-y-1">
            {@render children?.()}
            <a class="mc-action" href={resolve(`/sessions?campaign=${encodeURIComponent(id)}`)}>
              New multiplayer session
            </a>
          </div>{/if}
      </li>{/each}
  </ol>
</section>
