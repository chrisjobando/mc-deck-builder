<script lang="ts">
  import { Button } from '@chrisjobando/obando-ui/svelte';
  import { untrack } from 'svelte';

  import { builderImports } from '@/components/decks/deckActions';
  import HeroAspectFields from '@/components/decks/HeroAspectFields.svelte';
  import { getAvailableAspects, getMaxAspects } from '@/lib/deckRules';
  import { claimedBy } from '@/lib/heroDraft';
  import { sameAspects } from '@/lib/sessionBuild';

  import type { Draft } from '@/components/builder/useDeckBuilder';
  import type { PickChange, PickSetup } from '@/lib/changePick';
  import type { Aspect } from '@/lib/db';
  import type { ImportChoices } from '@/lib/deckImport';
  import type { LobbySnapshot } from '@/lib/sessions';

  type Change = {
    cardLookup: ReadonlyMap<string, { name: string }>;
    draft: Draft;
    heroName: string;
    onSwitch: (pick: PickChange, setup?: PickSetup) => void;
  };
  type Props = {
    actions?: typeof builderImports;
    aspects: Aspect[];
    change?: Change;
    currentId?: string;
    dirty: boolean;
    disabled: boolean;
    heroId: string;
    onImported: (id: string) => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    ownedPacks: ReadonlySet<string>;
    team?: { seatId?: string; session: LobbySnapshot; userId: string };
    version?: string;
  };
  let {
    change,
    disabled,
    heroId,
    heroes,
    onReview,
    ownedPacks,
    team,
  }: Pick<Props, 'disabled' | 'heroId' | 'ownedPacks' | 'team'> & {
    change: Change;
    heroes: ImportChoices['heroes'];
    onReview: (next: PickChange) => void;
  } = $props();
  let { draft } = $derived(change);
  let id = $state(untrack(() => heroId));
  let selected = $state(untrack(() => draft.aspects));
  let hero = $derived(heroes.find((h) => h.id === id));
  let unchanged = $derived(heroId === id && sameAspects(draft.aspects, selected));
  function unavailable(next: string) {
    const player = team && claimedBy(team.session.participants, team.userId, next);
    return player ? player.userName || 'a teammate' : undefined;
  }
</script>

<fieldset class="min-w-0 space-y-4" {disabled}>
  <HeroAspectFields
    aspects={selected}
    available={getAvailableAspects(ownedPacks)}
    {heroes}
    heroId={id}
    onChange={(next, values) => {
      const target = heroes.find((h) => h.id === next);
      selected = next !== id && target ? selected.slice(0, getMaxAspects(target)) : values;
      id = next;
    }}
    {unavailable}
  ></HeroAspectFields>
  {#if team && team.session.participants.length > 1}<p class="text-sm text-muted-foreground">
      Your current hero stays reserved until you confirm.
    </p>{/if}
  <Button
    disabled={unchanged || !hero || !!unavailable(id) || selected.length !== getMaxAspects(hero)}
    onclick={() => {
      if (!hero) return;
      const name = draft.name.trim();
      onReview({
        name: !name || name === `${change.heroName} deck` ? `${hero.name} deck` : name,
        heroCardId: id,
        aspects: selected,
        cards: draft.cards,
        sideboard: draft.sideboard,
      });
    }}
  >
    Apply changes
  </Button>
</fieldset>
