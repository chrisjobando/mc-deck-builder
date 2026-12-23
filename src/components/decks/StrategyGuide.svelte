<script lang="ts">
  import { ArrowRight } from '@lucide/svelte';

  import OpeningHand from '@/components/builder/OpeningHand.svelte';
  import CardReference from '@/components/decks/CardReference.svelte';
  import HandOdds from '@/components/decks/HandOdds.svelte';
  import StrategyText from '@/components/decks/StrategyText.svelte';
  import SwapStatus from '@/components/decks/SwapStatus.svelte';
  import { hasStrategy, PLAN_STAGES } from '@/lib/deckStrategy';

  import type { Guide, GuideDeck } from '@/lib/deckStrategy';
  let { deck, guide }: { deck: GuideDeck; guide: Guide } = $props();
  const strategy = $derived(guide.strategy);
  const plan = $derived(PLAN_STAGES.filter(([stage]) => strategy[stage].trim()));
  const priorityNames = $derived(
    strategy.priorities.flatMap((id) => {
      const card = deck.cardLookup.get(id);
      return card && deck.pile?.includes(card) ? [card.name] : [];
    })
  );
</script>

{#if !hasStrategy(guide)}<p class="text-muted-foreground">
    Add a section to preview your strategy.
  </p>
{:else}
  <article
    class="divide-y [overflow-wrap:anywhere] [&>section]:space-y-3 [&>section]:py-5 [&>section:first-child]:pt-0 [&>section:last-child]:pb-0 [&_h2]:text-xl [&_h2]:font-semibold"
  >
    {#if guide.description?.trim() || strategy.archetypes.length > 0}<section>
        <h2>Overview</h2>
        {#if strategy.archetypes.length > 0}<div class="flex flex-wrap gap-2">
            {#each strategy.archetypes as tag (tag)}<span class="mc-badge">{tag}</span>{/each}
          </div>{/if}<StrategyText {deck} text={guide.description ?? ''} />
      </section>{/if}
    {#if strategy.mulligan.trim() || strategy.priorities.length > 0}<section>
        <h2>Mulligan guide</h2>
        {#if strategy.priorities.length > 0}<div class="flex flex-wrap gap-x-4 gap-y-2">
            {#each strategy.priorities as id (id)}<CardReference {deck} {id} />{/each}
          </div>
          <HandOdds {deck} ids={strategy.priorities} mode="any" />{/if}<StrategyText
          {deck}
          text={strategy.mulligan}
        />
        <div class="max-w-xs">
          <OpeningHand pile={deck.pile} priorities={priorityNames} size={deck.handSize} />
        </div>
      </section>{/if}
    {#if plan.length > 0}<section>
        <h2>Game plan</h2>
        {#each plan as [stage, title] (stage)}<div>
            <h3 class="mb-1 font-semibold">{title}</h3>
            <StrategyText {deck} text={strategy[stage]} />
          </div>{/each}
      </section>{/if}
    {#if strategy.combos.length > 0}<section>
        <h2>Key combos</h2>
        {#each strategy.combos as { cards, note }, index (index)}<div class="space-y-2">
            <div class="flex flex-wrap items-baseline gap-2">
              {#each cards as id, index (id)}<span>
                  {#if index > 0}<span class="mr-2 text-muted-foreground">
                      +
                    </span>{/if}<CardReference {deck} {id} />
                </span>{/each}
            </div>
            <HandOdds {deck} ids={cards} mode="all" /><StrategyText {deck} text={note} />
          </div>{/each}
      </section>{/if}
    {#if strategy.substitutions.length > 0}<section>
        <h2>Substitutions</h2>
        <p class="text-sm text-muted-foreground">
          Each suggestion replaces one copy, independently of the others.
        </p>
        {#each strategy.substitutions as { from, to, note }, index (index)}<div class="space-y-2">
            <div class="flex flex-wrap items-center gap-2">
              <CardReference {deck} id={from} /><ArrowRight
                aria-label="replace with"
                class="size-4"
              /><CardReference {deck} id={to} replacement />
            </div>
            <SwapStatus {deck} {from} {to} /><StrategyText {deck} text={note} />
          </div>{/each}
      </section>{/if}
    {#if strategy.multiplayer.trim()}<section>
        <h2>Multiplayer</h2>
        <StrategyText {deck} text={strategy.multiplayer} />
      </section>{/if}
  </article>
{/if}
