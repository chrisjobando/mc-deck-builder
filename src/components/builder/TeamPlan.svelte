<script lang="ts">
  import { ChevronDown } from '@lucide/svelte';

  import Swaps from '@/components/builder/Swaps.svelte';
  import TeamDeck from '@/components/builder/TeamDeck.svelte';

  import type { SuggestionPlan } from '@/components/builder/suggestionPlan';

  type TeamFilter = 'all' | 'discussion' | 'mine';

  let {
    blocked,
    filter,
    onFilter,
    onReserve,
    plan,
    scenario,
  }: {
    blocked: boolean;
    filter: TeamFilter;
    onFilter: (filter: TeamFilter) => void;
    onReserve: (id: string) => void;
    plan: SuggestionPlan;
    scenario?: string;
  } = $props();
  let { conflicts, discussion, mine, own, proposed, seats, swaps } = $derived(plan);
  let showDecks = $state(false);
  function setShowDecks(
    value: typeof showDecks | ((current: typeof showDecks) => typeof showDecks)
  ) {
    showDecks =
      typeof value === 'function'
        ? (value as (current: typeof showDecks) => typeof showDecks)(showDecks)
        : value;
  }
  let issues = $derived(filter === 'all' ? conflicts : discussion);
  let ordered = $derived([mine, ...seats.filter((seat) => seat !== mine)]);
</script>

<details
  class="mc-disclosure border-y"
  ontoggle={(event) => setShowDecks(event.currentTarget.open)}
>
  <summary>
    <span class="flex-1">Team decks &amp; protection</span>
    <ChevronDown aria-hidden="true" class="size-4"></ChevronDown>
  </summary>
  <p class="text-muted-foreground">Protect essentials in your deck to keep them out of swaps.</p>
  {#if showDecks}{#each ordered as seat (seat.id)}<TeamDeck {blocked} {onReserve} {plan} {seat}
      ></TeamDeck>{/each}{/if}
</details>
<div
  aria-label="Team plan filter"
  class="mc-segments grid grid-cols-[1fr_1.5fr_0.8fr] [&>button]:min-h-11 [&>button]:px-1"
  role="group"
>
  <button aria-pressed={filter === 'mine'} onclick={() => onFilter('mine')} type="button">
    My actions ({own.length})
  </button>
  <button
    aria-pressed={filter === 'discussion'}
    onclick={() => onFilter('discussion')}
    type="button"
  >
    Needs discussion ({discussion.length})
  </button>
  <button aria-pressed={filter === 'all'} onclick={() => onFilter('all')} type="button">
    All ({conflicts.length})
  </button>
</div>
{#if !conflicts.length}<p>
    No copy or unique conflicts in the main decks.
  </p>{:else}{#if filter === 'mine'}{#if own.length}<section>
        <h4 class="font-semibold">Your proposed swaps · one copy each</h4>
        <Swaps {plan} swaps={own}></Swaps>
      </section>{:else}<p>
        No swaps proposed for your deck. Check the team’s remaining conflicts.
      </p>{/if}{:else}
    {#if issues.length}<ul class="space-y-2">
        {#each issues as { cardId, message, resolved }, i (`${cardId}:${i}`)}<li>
            {message} <strong>{resolved ? 'Swap proposed' : 'Needs discussion'}</strong>
          </li>{/each}
      </ul>{:else}<p>Every conflict has a proposed fix. Each player still needs to confirm.</p>{/if}
    {#if filter === 'all' && !!swaps.length}<section>
        <h4 class="font-semibold">Proposed swaps · one copy each</h4>
        {#each ordered as { id, name } (id)}
          {const group = $derived(swaps.filter(({ seatId }) => seatId === id))}
          {#if !!group.length}{#key id}<div class="mt-3">
                <strong>
                  {name}
                  {#if id === mine.id}
                    · Editing{/if}
                </strong>
                <Swaps {plan} swaps={group}></Swaps>
              </div>{/key}{/if}{/each}
      </section>{/if}
  {/if}{/if}
{#if !!own.length && !proposed}<p role="status">
    Your swaps aren’t available yet. Check the other decks and your deck rules first.
  </p>{/if}
{#if scenario}<p>Scenario: {scenario}</p>{/if}
{#if !!plan.insights.length}<ul class="list-disc space-y-1 pl-4 text-muted-foreground">
    {#each plan.insights as text (text)}<li>{text}</li>{/each}
  </ul>{/if}
