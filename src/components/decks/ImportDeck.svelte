<script lang="ts">
  import { Button } from '@chrisjobando/obando-ui/svelte';
  import { untrack } from 'svelte';

  import ErrorAlert from '@/components/app/ErrorAlert.svelte';
  import { importDeck } from '@/components/decks/deckActions';
  import HeroAspectFields from '@/components/decks/HeroAspectFields.svelte';
  import { signInWithReturn } from '@/lib/clientFetch';
  import { DeckInputError, isRecord } from '@/lib/deckInput';
  import { getMaxAspects, isAspect } from '@/lib/deckRules';

  import type { ImportRequest } from '@/components/decks/deckActions';
  import type { HeroListItem } from '@/components/heroes/HeroCardTile.svelte';
  import type { Aspect } from '@/lib/types';

  let {
    available,
    heroes,
    onImport = importDeck,
    review,
  }: {
    available: Aspect[];
    heroes: Pick<HeroListItem, 'id' | 'isMultiAspect' | 'name' | 'packName'>[];
    onImport?: typeof importDeck;
    review?: {
      aspects: Aspect[];
      heroCardId: string;
      onPreview: (input: ImportRequest) => Promise<void>;
    };
  } = $props();
  let input = $state('');
  let heroId = $state(untrack(() => review?.heroCardId ?? ''));
  let aspects = $state<Aspect[]>(untrack(() => review?.aspects ?? []));
  let remoteHero = $state<string | null>();
  let busy = $state(false);
  let error = $state<Error | null>(null);
  const hero = $derived(heroes.find(({ id }) => id === heroId));
  const limit = $derived(getMaxAspects(hero ?? null));
  const textList = $derived(!!input.trim() && !/^(?:\d+$|https?:\/\/)/i.test(input.trim()));
  const choose = $derived(textList || remoteHero !== undefined);
  const details = $derived(error instanceof DeckInputError ? error.details : {});
  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    busy = true;
    error = null;
    try {
      const request = { input, ...(choose && { heroCardId: heroId, aspects }) };
      if (review) {
        await review.onPreview(request);
        busy = false;
        return;
      }
      const id = await onImport(request);
      window.location.assign(`/build?deck=${encodeURIComponent(id)}`);
    } catch (cause) {
      if (cause instanceof DeckInputError && 'heroCardId' in cause.details) {
        const remote = cause.details;
        remoteHero = typeof remote.heroCardId === 'string' ? remote.heroCardId : null;
        heroId = typeof remote.heroCardId === 'string' ? remote.heroCardId : '';
        aspects = Array.isArray(remote.aspects) ? remote.aspects.filter(isAspect) : [];
      }
      error = cause instanceof Error ? cause : new Error('Could not import the deck.');
      busy = false;
    }
  }
</script>

<form class={review ? 'space-y-4' : 'ob-surface mc-panel space-y-4 p-4 sm:p-6'} onsubmit={submit}>
  {#if !review}<div>
      <h2 class="text-xl font-semibold">Import a deck</h2>
      <p class="text-sm text-muted-foreground">
        Import creates a private deck and opens it in the builder.
      </p>
    </div>{/if}
  <fieldset
    class={review ? 'grid min-w-0 gap-4' : 'grid min-w-0 gap-4 md:grid-cols-2'}
    disabled={busy}
  >
    <label class="ob-field min-w-0">
      <span>MarvelCDB link, decklist ID or card list</span><textarea
        aria-describedby={error ? 'import-error' : undefined}
        aria-invalid={!!error}
        class="ob-control min-h-36 resize-y"
        oninput={(event) => {
          input = event.currentTarget.value;
          if (remoteHero !== undefined) {
            remoteHero = undefined;
            heroId = review?.heroCardId ?? '';
            aspects = review?.aspects ?? [];
          }
          error = null;
        }}
        placeholder="3x Drop Kick&#10;2x Chase Them Down&#10;1x Mockingbird"
        required
        rows={5}
        value={input}></textarea>
    </label>
    {#if choose}<HeroAspectFields
        {aspects}
        {available}
        {heroes}
        {heroId}
        locked={!textList && !!remoteHero}
        onChange={(id, next) => {
          heroId = id;
          aspects = next;
          error = null;
        }}
      />
    {:else if !review}<div class="space-y-2 text-sm text-muted-foreground md:pt-7">
        <p>Use a shared MarvelCDB link or the number from a published decklist.</p>
        <p>
          For a card list, put one card per line. Your hero’s signature cards are included
          automatically.
        </p>
      </div>{/if}
  </fieldset>
  {#if error}<div class="[overflow-wrap:anywhere]" id="import-error">
      <ErrorAlert title={error.message}>
        {#snippet description()}
          <ul class="space-y-1">
            {#if Array.isArray(details.unresolved)}{#each details.unresolved as name, index (index)}{#if typeof name === 'string'}<li>
                    Not found: {name}
                  </li>{/if}{/each}{/if}
            {#if Array.isArray(details.ambiguous)}{#each details.ambiguous as entry, index (index)}{#if isRecord(entry) && typeof entry.name === 'string' && Array.isArray(entry.candidates)}<li>
                    Multiple matches for “{entry.name}”: {entry.candidates.join(', ')}. Include the
                    quantity and code, e.g. <code>1x {entry.candidates[0]}</code>.
                  </li>{/if}{/each}{/if}
            {#if Array.isArray(details.errors)}{#each details.errors as entry, index (index)}{#if isRecord(entry) && typeof entry.message === 'string'}<li>
                    {entry.message}
                  </li>{/if}{/each}{/if}
            {#if error instanceof DeckInputError && error.status === 401}<li>
                <a
                  class="underline"
                  href={signInWithReturn('/decks')}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Sign in
                </a>
              </li>{/if}
          </ul>
        {/snippet}
      </ErrorAlert>
    </div>{/if}
  <Button
    disabled={busy || !input.trim() || (choose && (!hero || aspects.length !== limit))}
    type="submit"
  >
    {review ? (busy ? 'Checking…' : 'Review deck') : busy ? 'Importing…' : 'Import & edit'}
  </Button>
</form>
