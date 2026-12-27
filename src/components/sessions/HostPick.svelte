<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Select } from '@chrisjobando/obando-ui/svelte';

  import HeroAspectFields from '@/components/decks/HeroAspectFields.svelte';
  import { getAvailableAspects, getMaxAspects } from '@/lib/deckRules';
  import { pickError } from '@/lib/heroDraft';

  import type { GameDeck, GamePick, GamePlayer } from '@/lib/games';
  import type { SessionOptions } from '@/lib/lobby';

  type Choice = GamePick & { deckId?: string };
  let {
    deck,
    issue,
    onChange,
    options,
    value,
  }: {
    deck?: GameDeck;
    issue: string | null;
    onChange: (pick: Choice) => void;
    options: SessionOptions;
    value?: Choice | GamePlayer | null;
  } = $props();

  const aspects = $derived(value?.aspects ?? []);
  const heroes = $derived(new Map(options.heroes.map((hero) => [hero.id, hero])));
  const hero = $derived(heroes.get(value?.heroCardId ?? ''));
  const products = $derived(new Set(options.ownedPacks));
  const available = $derived(getAvailableAspects(products));
  const decks = $derived(
    options.decks.map((item) => {
      const deckHero = heroes.get(item.heroCardId);
      const disabled = !item.version || !!pickError(deckHero ?? null, item.aspects, true, products);
      return {
        disabled,
        label: [item.name, deckHero?.name, item.aspects.join(' / '), disabled && 'Unavailable']
          .filter(Boolean)
          .join(' · '),
        value: item.id,
      };
    })
  );

  function chooseDeck(id: string) {
    if (!id) {
      onChange({ heroCardId: hero?.id ?? '', aspects });
      return;
    }
    const next = options.decks.find((item) => item.id === id);
    if (next) onChange({ heroCardId: next.heroCardId, aspects: next.aspects, deckId: next.id });
  }
</script>

{#if value?.heroCardId && !hero}
  <p class="text-sm" role="status">That hero is unavailable. Choose another hero or deck.</p>
{:else if !deck && (value?.deckId || (options.previous?.deckName && value === options.previous))}
  <p class="text-sm" role="status">
    Your saved deck is unavailable or no longer matches. You’ll start a new deck with the same hero.
  </p>
{:else if options.previous && value === options.previous}
  <p class="text-sm text-muted-foreground" role="status">
    From your last campaign game. You can change your hero or deck here.
  </p>
{/if}
{#if decks.length}
  <Select
    {@attach selectionMotion}
    label="Deck"
    options={[{ value: '', label: 'Start a new deck' }, ...decks]}
    bind:value={() => deck?.id ?? '', chooseDeck}
  />
  {#if deck}
    <p class="text-sm [overflow-wrap:anywhere]" role="status">
      You’ll edit <strong>{deck.name}</strong> directly. Changes autosave to this saved deck.
    </p>
  {/if}
{/if}
<HeroAspectFields
  {aspects}
  {available}
  heroes={options.heroes}
  heroId={hero?.id ?? ''}
  onChange={(heroCardId, aspects) => onChange({ heroCardId, aspects })}
/>
{#if issue && hero && aspects.length}
  <p class="text-sm text-muted-foreground" role="status">
    {#if aspects.length < getMaxAspects(hero)}
      {aspects.length} of {getMaxAspects(hero)} aspects selected.
    {:else}
      {issue}
    {/if}
  </p>
{/if}
