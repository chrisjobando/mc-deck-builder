<script lang="ts">
  import { Accordion, RadioGroup } from '@chrisjobando/obando-ui/svelte';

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
  const filterName = $props.id();
  let open = $state<string>();
  let issues = $derived(filter === 'all' ? conflicts : discussion);
  let ordered = $derived([mine, ...seats.filter((seat) => seat !== mine)]);
</script>

{#snippet teamDecks()}
  <p class="text-muted-foreground">Protect essentials in your deck to keep them out of swaps.</p>
  {#if open}{#each ordered as seat (seat.id)}<TeamDeck {blocked} {onReserve} {plan} {seat}
      ></TeamDeck>{/each}{/if}
{/snippet}
<Accordion
  items={[{ id: 'team', label: 'Team decks & protection', content: teamDecks }]}
  bind:open
/>
<RadioGroup
  label="Team plan filter"
  name={filterName}
  class="text-center [--ob-space-3:4px] [&>div]:grid [&>legend]:sr-only"
  segmented
  bind:value={() => filter, onFilter}
  options={[
    { value: 'mine', label: `My actions (${own.length})` },
    { value: 'discussion', label: `Needs discussion (${discussion.length})` },
    { value: 'all', label: `All (${conflicts.length})` },
  ]}
/>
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
