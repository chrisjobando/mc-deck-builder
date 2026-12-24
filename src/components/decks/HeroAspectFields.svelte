<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Button, Select } from '@chrisjobando/obando-ui/svelte';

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
  const options = $derived([
    { value: '', label: 'Choose a hero' },
    ...heroes.map(({ id, name, packName }) => {
      const taken = unavailable?.(id);
      return {
        value: id,
        label: `${name}${packName ? ` · ${packName}` : ''}${taken ? ` · Taken by ${taken}` : ''}`,
        disabled: !!taken,
      };
    }),
  ]);
</script>

<div class="min-w-0 space-y-3">
  <Select
    {@attach selectionMotion}
    label="Hero"
    {options}
    disabled={locked}
    required
    bind:value={() => heroId, (id: string) => onChange(id, [])}
  />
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
