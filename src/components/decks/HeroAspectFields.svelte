<script lang="ts">
  import { Button } from '@chrisjobando/obando-ui/svelte';

  import AspectMark from '@/components/cards/AspectMark.svelte';
  import { getMaxAspects } from '@/lib/deckRules';

  import type { HeroListItem } from '@/components/heroes/HeroCardTile.svelte';
  import type { Aspect } from '@/lib/types';
  let {
    aspects,
    available,
    heroId,
    heroes,
    locked = false,
    onChange,
    unavailable,
  }: {
    aspects: Aspect[];
    available: Aspect[];
    heroes: Pick<HeroListItem, 'id' | 'isMultiAspect' | 'name' | 'packName'>[];
    heroId: string;
    locked?: boolean;
    onChange: (id: string, aspects: Aspect[]) => void;
    unavailable?: (id: string) => string | undefined;
  } = $props();
  const hero = $derived(heroes.find(({ id }) => id === heroId));
  const limit = $derived(getMaxAspects(hero ?? null));
</script>

<div class="min-w-0 space-y-3">
  <label class="ob-field">
    <span>Hero</span><select
      class="ob-control"
      disabled={locked}
      onchange={(event) => onChange(event.currentTarget.value, [])}
      required
      value={heroId}
    >
      <option value="">
        Choose a hero
      </option>{#each heroes as { id, name, packName } (id)}{const taken = $derived(
          unavailable?.(id)
        )}<option disabled={!!taken} value={id}>
          {name}{packName ? ` · ${packName}` : ''}{taken ? ` · Taken by ${taken}` : ''}
        </option>{/each}
    </select>
  </label>
  {#if hero}<fieldset class="min-w-0">
      <legend class="mb-2 font-semibold">
        {limit === 1 ? 'Choose an aspect' : `Choose ${limit} aspects`}
      </legend>
      <div class="flex flex-wrap gap-2">
        {#each [...new Set([...available, ...aspects])] as aspect (aspect)}{const active = $derived(
            aspects.includes(aspect)
          )}<Button
            aria-pressed={active}
            disabled={!active && limit > 1 && aspects.length >= limit}
            onclick={() =>
              onChange(
                heroId,
                active
                  ? aspects.filter((item) => item !== aspect)
                  : limit === 1
                    ? [aspect]
                    : [...aspects, aspect]
              )}
            type="button"
            variant="secondary"
          >
            <AspectMark {aspect} compact />{aspect}
          </Button>{/each}
      </div>
    </fieldset>{/if}
</div>
