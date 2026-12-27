<script lang="ts">
  import { Button, Dialog, SelectableRow, Switch } from '@chrisjobando/obando-ui/svelte';
  import { Search } from '@lucide/svelte';

  import { draftAction } from '@/components/sessions/requests';
  import { dialogInteractions } from '@/components/ui/dialogInteractions';
  import { claimedBy } from '@/lib/heroDraft';
  import { heroSearchKey } from '@/lib/heroForms';

  import type { DraftHero } from '@/lib/heroDraft';
  import type { LobbySnapshot } from '@/lib/sessions';
  let {
    heroes,
    playerId,
    session,
    disabled,
    onPick,
  }: Pick<Props, 'heroes' | 'session'> & {
    disabled: boolean;
    onPick: (id: string) => void;
    playerId: string;
  } = $props();
  type Props = {
    heroes: DraftHero[];
    onAction?: typeof draftAction;
    refresh: () => Promise<void>;
    session: LobbySnapshot;
    userId: string;
  };
  let query = $state('');
  let ownedOnly = $state(false);
  let open = $state(false);
  let search = $derived(heroSearchKey(query));
  let matches = $derived(
    heroes.filter(
      (hero) =>
        (!ownedOnly || (hero.packCode && session.productCounts[hero.packCode])) &&
        [hero.name, ...hero.aliases].some((name) => heroSearchKey(name).includes(search))
    )
  );
  let current = $derived(session.participants.find((p) => p.userId === playerId)?.heroCardId);
</script>

<Button
  {disabled}
  variant={current ? 'secondary' : 'primary'}
  onclick={() => {
    query = '';
    open = true;
  }}
>
  {#if current}Change hero{:else}Choose hero{/if}
</Button><Dialog bind:open title="Choose your hero">
  <p {@attach dialogInteractions}>
    {#if session.participants.length > 1}
      Everyone can see your pick. Only a confirmed reservation holds the hero.
    {:else}
      Choose a hero here, then select your aspects and confirm the reservation.
    {/if}
  </p>
  <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
    <label class="ob-field relative block min-w-0 flex-1 basis-56">
      <Search
        aria-hidden="true"
        class="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <input
        aria-label="Search heroes"
        class="ob-control pl-10"
        oninput={(e) => (query = e.currentTarget.value)}
        placeholder="Hero or alter-ego"
        type="search"
        value={query}
      />
    </label>
    <Switch label="Shared collection only" bind:checked={ownedOnly} />
  </div>
  <div class="grid min-h-32 gap-2 overflow-y-auto overscroll-contain p-1 sm:grid-cols-2">
    {#each matches as hero (hero.id)}
      {const taken = $derived(claimedBy(session.participants, playerId, hero.id))}
      {const other = $derived(
        taken ?? session.participants.find((p) => p.userId !== playerId && p.heroCardId === hero.id)
      )}
      {const owned = $derived(hero.packCode && session.productCounts[hero.packCode])}
      <SelectableRow
        selected={hero.id === current}
        class="min-h-20 min-w-0 p-2"
        disabled={!!taken || disabled}
        onclick={() => {
          open = false;
          query = '';
          if (current !== hero.id) onPick(hero.id);
        }}
      >
        <span class="flex min-w-0 items-center gap-3">
          {#if hero.imageUrl}<img
              alt=""
              class="h-16 w-12 shrink-0 rounded-md object-cover"
              loading="lazy"
              onerror={(e) => {
                (e.currentTarget as HTMLImageElement).hidden = true;
              }}
              src={hero.imageUrl}
            />{/if}
          <span class="min-w-0 space-y-0.5 [overflow-wrap:anywhere]">
            <strong class="block">{hero.name}</strong>
            <span class="block text-xs text-muted-foreground">
              {hero.aliases[0] ?? hero.packName}
            </span>
            {#if other}<span class="block text-xs font-semibold text-ring">
                {#if taken}Reserved{:else}Picked{/if} by {other.userName || 'teammate'}
              </span>{/if}
            {#if !owned}<span class="block text-xs text-muted-foreground">
                Outside collection
              </span>{/if}
          </span>
        </span>
      </SelectableRow>{/each}
    {#if !matches.length}<p
        class="col-span-full self-center text-center text-sm text-muted-foreground"
        role="status"
      >
        No matches. Try another name or show all heroes.
      </p>{/if}
  </div>
</Dialog>
