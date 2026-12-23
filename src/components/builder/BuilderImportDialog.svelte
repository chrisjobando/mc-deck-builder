<script lang="ts">
  import { Button, Dialog } from '@chrisjobando/obando-ui/svelte';
  import { ArrowLeft, Import, Pencil } from '@lucide/svelte';
  import { untrack } from 'svelte';
  import { fromAction } from 'svelte/attachments';

  import ErrorAlert from '@/components/app/ErrorAlert.svelte';
  import BuilderOverlayStyles from '@/components/builder/BuilderOverlayStyles.svelte';
  import PickForm from '@/components/builder/PickForm.svelte';
  import RemovalPreview from '@/components/builder/RemovalPreview.svelte';
  import AspectChip from '@/components/cards/AspectChip.svelte';
  import { builderImports } from '@/components/decks/deckActions';
  import ImportDeck from '@/components/decks/ImportDeck.svelte';
  import { guardDialog } from '@/components/sessions/dialogGuard';
  import { getAvailableAspects } from '@/lib/deckRules';
  import { claimedBy, pickError } from '@/lib/heroDraft';
  import { sameAspects } from '@/lib/sessionBuild';

  import type { Draft } from '@/components/builder/useDeckBuilder';
  import type { PickChange, PickSetup } from '@/lib/changePick';
  import type { Aspect } from '@/lib/db';
  import type { ImportChoices, ImportPreview } from '@/lib/deckImport';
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
    onImported: (id: string) => Promise<void>;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    ownedPacks: ReadonlySet<string>;
    team?: { seatId?: string; session: LobbySnapshot; userId: string };
    version?: string;
  };
  let {
    actions = builderImports,
    aspects,
    change,
    currentId,
    dirty,
    disabled,
    heroId,
    onImported,
    onOpenChange,
    open,
    ownedPacks,
    team,
    version,
  }: Props = $props();
  let choices = $state<ImportChoices | undefined>(undefined);
  function setChoices(
    value: ImportChoices | undefined | ((current: typeof choices) => typeof choices)
  ) {
    choices =
      typeof value === 'function'
        ? (value as (current: typeof choices) => typeof choices)(choices)
        : value;
  }
  let saved = $state(true);
  function setSaved(value: typeof saved | ((current: typeof saved) => typeof saved)) {
    saved =
      typeof value === 'function'
        ? (value as (current: typeof saved) => typeof saved)(saved)
        : value;
  }
  let source = $state('');
  function setSource(value: typeof source | ((current: typeof source) => typeof source)) {
    source =
      typeof value === 'function'
        ? (value as (current: typeof source) => typeof source)(source)
        : value;
  }
  let preview = $state<ImportPreview | undefined>(undefined);
  function setPreview(
    value: ImportPreview | undefined | ((current: typeof preview) => typeof preview)
  ) {
    preview =
      typeof value === 'function'
        ? (value as (current: typeof preview) => typeof preview)(preview)
        : value;
  }
  let replace = $state(false);
  function setReplace(value: typeof replace | ((current: typeof replace) => typeof replace)) {
    replace =
      typeof value === 'function'
        ? (value as (current: typeof replace) => typeof replace)(replace)
        : value;
  }
  let pending = $state<'preview' | 'save' | null>(null);
  function setPending(
    value: 'preview' | 'save' | null | ((current: typeof pending) => typeof pending)
  ) {
    pending =
      typeof value === 'function'
        ? (value as (current: typeof pending) => typeof pending)(pending)
        : value;
  }
  let error = $state<Error | undefined>(undefined);
  function setError(value: Error | undefined | ((current: typeof error) => typeof error)) {
    error =
      typeof value === 'function'
        ? (value as (current: typeof error) => typeof error)(error)
        : value;
  }
  const title = { current: null as HTMLHeadingElement | null };
  $effect(() => {
    void [actions, currentId, open];
    return untrack(() => {
      if (!open) return;
      let active = true;
      actions
        .choices()
        .then((next) => {
          if (!active) return;
          setChoices(next);
          setSaved(next.decks.some((d) => d.id !== currentId));
        })
        .catch((cause) => {
          if (!(cause instanceof Error)) throw cause;
          if (active) setError(cause);
        });
      return () => {
        active = false;
      };
    });
  });
  let current = $derived(choices?.decks.find((d) => d.id === currentId));
  let sources = $derived(choices?.decks.filter((d) => d.id !== currentId) ?? []);
  let hero = $derived(choices?.heroes.find((h) => h.id === preview?.heroCardId));
  let switchHero = $derived(!!preview && preview.heroCardId !== heroId);
  let switchAspects = $derived(
    !!preview && aspects.length > 0 && !sameAspects(aspects, preview.aspects)
  );
  let taken = $derived(team && hero && claimedBy(team.session.participants, team.userId, hero.id));
  let blocked = $derived(
    preview &&
      (!hero
        ? 'This hero is not available.'
        : taken
          ? `${taken.userName || 'A teammate'} already locked this hero. Choose another deck.`
          : team
            ? pickError(hero, preview.aspects, true, ownedPacks)
            : null)
  );
  let swapping = $derived(
    switchHero && switchAspects
      ? 'hero and aspects'
      : switchHero
        ? 'hero'
        : switchAspects
          ? 'aspects'
          : null
  );
  let canReplace = $derived(current && !switchHero && current.heroCardId === heroId);
  let switchNotice = $derived(
    team
      ? currentId
        ? 'Your team will see the new pick. Autosave updates this same deck.'
        : 'Your team will see the new pick. Autosave creates your first session deck.'
      : currentId
        ? 'Switching only changes the editor. Save updates your existing deck.'
        : 'Switching only changes the editor. Nothing is saved until you select Save.'
  );
  function heroName(id: string) {
    const match = choices?.heroes.find((h) => h.id === id);
    if (!match) return id;
    return choices?.heroes.some((h) => h.id !== id && h.name === match.name)
      ? `${match.name} (${match.packName ?? match.id})`
      : match.name;
  }
  function showReview(next?: ImportPreview) {
    setError(undefined);
    setReplace(false);
    setPreview(next);
    requestAnimationFrame(() => title.current?.focus());
  }
  async function review(input: Parameters<typeof builderImports.preview>[0]) {
    setPending('preview');
    setError(undefined);
    try {
      showReview(await actions.preview(input));
    } catch (cause) {
      if (!(cause instanceof Error) || 'input' in input) throw cause;
      setError(cause);
    } finally {
      setPending(null);
    }
  }
  async function confirm() {
    if (!preview || pending || blocked || disabled) return;
    setPending('save');
    setError(undefined);
    try {
      if (change && !team) {
        if (currentId && (!current || !version))
          throw new Error('The saved deck is no longer available. Reload before switching.');
        const setup = switchHero ? await actions.setup(preview.heroCardId) : undefined;
        change.onSwitch(preview, setup);
        return;
      }
      const { deckId } = await actions.apply({
        deck: preview,
        currentId,
        mode: change ? 'switch' : replace && canReplace ? 'replace' : 'copy',
        sessionCode: team?.session.inviteCode,
        seatId: team?.seatId,
        sourceDeckId: !change && saved ? source : undefined,
        guide: change && { description: change.draft.description, strategy: change.draft.strategy },
        version,
      });
      await onImported(deckId);
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      setError(cause);
      setPending(null);
    }
  }

  function toggleOpen(next: boolean) {
    if (pending) return;
    if (next) {
      setChoices(undefined);
      setSource('');
      setPreview(undefined);
      setError(undefined);
    }
    onOpenChange(next);
  }
</script>

<BuilderOverlayStyles />
{#if change}
  <button
    aria-label={`Change hero or aspects: ${change.heroName}, ${aspects.join(', ')}`}
    class="flex min-h-11 flex-wrap items-center gap-1 rounded-md text-sm font-semibold hover:bg-muted"
    data-pool-aspects
    {disabled}
    title="Change hero or aspects"
    type="button"
    onclick={() => toggleOpen(true)}
  >
    {#each aspects as aspect (aspect)}<AspectChip {aspect} />{/each}
    <span class="flex items-center gap-1 px-1 text-ring">
      <Pencil aria-hidden="true" class="size-3.5" />
      <span>Change <span class="@max-2xl:hidden">hero or aspects</span></span>
    </span>
  </button>
{:else}
  <Button
    aria-label="Import deck"
    class="gap-2 px-3 max-sm:px-2"
    {disabled}
    variant="secondary"
    onclick={() => toggleOpen(true)}
  >
    <Import aria-hidden="true" class="size-4" /><span>
      Import <span class="max-sm:sr-only">deck</span>
    </span>
  </Button>
{/if}<Dialog
  title={preview
    ? blocked
      ? 'Pick unavailable'
      : swapping
        ? `Switch ${swapping}?`
        : change
          ? 'Review changes'
          : 'Review import'
    : change
      ? 'Change hero or aspects'
      : 'Import deck'}
  bind:open={() => open, toggleOpen}
>
  {#if open}
    <div
      class={preview ? 'flex flex-col overflow-hidden sm:max-w-lg' : 'sm:max-w-lg'}
      data-builder-overlay="import"
      {@attach fromAction(guardDialog, () => !!pending)}
    >
      <h2
        class="outline-none"
        {@attach (node) => {
          title.current = node;
          return () => {
            title.current = null;
          };
        }}
        tabindex="-1"
      >
        {preview
          ? blocked
            ? 'Pick unavailable'
            : swapping
              ? `Switch ${swapping}?`
              : change
                ? 'Review changes'
                : 'Review import'
          : change
            ? 'Change hero or aspects'
            : 'Import deck'}
      </h2>
      <p>
        {preview
          ? blocked
            ? 'Go back to choose a different hero or aspect.'
            : change
              ? switchNotice
              : 'Review the changes before saving.'
          : change
            ? 'Keep compatible cards and review any removals before changing your pick.'
            : sources.length
              ? 'Choose a saved deck or paste a link or list. Nothing changes until you confirm.'
              : 'Paste a MarvelCDB link, ID or card list. Nothing changes until you confirm.'}
        {#if preview && change && current?.isPublic}
          This deck is public. Saved changes will be visible at its existing link.
        {/if}
      </p>
      {#if !choices && !error}<p role="status">Loading choices…</p>{/if}
      {#if choices && change}<div hidden={!!preview}>
          <PickForm
            {change}
            disabled={!!pending || disabled}
            heroes={choices.heroes}
            {heroId}
            onReview={(next) => void review({ change: next })}
            {ownedPacks}
            {team}
          ></PickForm>
        </div>{/if}
      {#if choices && !change}<div class="min-w-0 space-y-4" hidden={!!preview}>
          {#if sources.length > 0}<div aria-label="Import from" class="mc-segments" role="group">
              {#each ['My decks', 'Link or list'] as label, i (label)}<button
                  aria-pressed={saved === (i === 0)}
                  disabled={!!pending}
                  onclick={() => {
                    setSaved(i === 0);
                    setError(undefined);
                  }}
                  type="button"
                >
                  {label}
                </button>{/each}
            </div>{/if}
          {#if saved}<div class="space-y-4">
              <label class="ob-field">
                <span>Saved deck</span>
                <select
                  class="ob-control"
                  disabled={!!pending}
                  onchange={(event) => {
                    setSource(event.currentTarget.value);
                    setError(undefined);
                  }}
                  value={source}
                >
                  <option value="">Choose a deck</option>
                  {#each sources as d (d.id)}<option value={d.id}>
                      {d.name} · {heroName(d.heroCardId)} · {d.aspects.join(' / ')}
                    </option>{/each}
                </select>
              </label>
              <Button
                disabled={!source || !!pending}
                onclick={() => void review({ sourceDeckId: source })}
              >
                {pending ? 'Checking…' : 'Review deck'}
              </Button>
            </div>{/if}
          <div hidden={saved}>
            <ImportDeck
              available={getAvailableAspects(ownedPacks)}
              heroes={choices.heroes}
              review={{ heroCardId: heroId, aspects, onPreview: review }}
            ></ImportDeck>
          </div>
        </div>{/if}
      {#if preview}<div
          class="min-h-0 min-w-0 space-y-4 overflow-y-auto overscroll-contain px-1 py-1 [overflow-wrap:anywhere]"
        >
          <div>
            <strong class="text-lg">{preview.name}</strong>
            <p class="text-sm text-muted-foreground">
              {preview.totalCards} cards · {preview.valid ? 'Legal' : 'Draft'} ·&#32;
              {preview.sideboard.reduce((n, c) => n + c.quantity, 0)} in sideboard
            </p>
          </div>
          <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-y py-3 text-sm">
            <dt>Hero</dt>
            <dd>
              <strong>{heroName(preview.heroCardId)}</strong>
              {#if switchHero}<span class="block text-muted-foreground">
                  Replaces {heroName(heroId)}
                </span>{/if}
            </dd>
            <dt>Aspects</dt>
            <dd>
              <strong>{preview.aspects.join(' / ')}</strong>
              {#if switchAspects}<span class="block text-muted-foreground">
                  Replaces {aspects.join(' / ')}
                </span>{/if}
            </dd>
          </dl>
          {#if blocked}<ErrorAlert title={blocked}></ErrorAlert>{:else}
            {#if change}<RemovalPreview {change} {preview} {switchHero}></RemovalPreview>{/if}
            {#if team && swapping && !change}<p class="text-sm">
                This updates your locked pick for everyone in the session.
              </p>{/if}
            {#if team && hero && (!hero.packCode || !ownedPacks.has(hero.packCode))}<p
                class="ob-notice"
                data-kind="warning"
              >
                This hero is outside the shared collection.
              </p>{/if}
            {#if !change}{#if canReplace && current}<fieldset
                  class="space-y-2"
                  disabled={!!pending}
                >
                  <legend class="mb-1 font-semibold">Save options</legend>
                  <label class="ob-choice flex min-h-11 gap-3">
                    <input
                      checked={!replace}
                      name="saveMode"
                      oninput={() => setReplace(false)}
                      type="radio"
                    />
                    <span>
                      Keep both
                      <span class="block text-sm font-normal text-muted-foreground">
                        Create a private copy. Keep “{current.name}” unchanged.
                      </span>
                    </span>
                  </label>
                  <label class="ob-choice flex min-h-11 gap-3">
                    <input
                      checked={replace}
                      name="saveMode"
                      oninput={() => setReplace(true)}
                      type="radio"
                    />
                    <span>
                      Replace “{current.name}”
                      <span class="block text-sm font-normal text-muted-foreground">
                        Replace cards, aspects and sideboard. Keep its name, notes and link.
                      </span>
                    </span>
                  </label>
                  {#if replace && current.isPublic}<p class="ob-notice" data-kind="warning">
                      This deck is public. Anyone with its link will see the changes.
                    </p>{/if}
                </fieldset>{:else}<p class="text-sm">
                  This creates a private copy.
                  {#if currentId}
                    Your previous saved deck stays unchanged.{/if}
                </p>{/if}{/if}
            {#if dirty && !change}<p class="ob-notice" data-kind="warning">
                Importing discards unsaved edits. Cancel to save them first.
              </p>{/if}
          {/if}
        </div>{/if}
      {#if disabled}<p role="alert">Building is closed. Return to the lobby.</p>{/if}
      {#if error}<ErrorAlert title={error.message}></ErrorAlert>{/if}
      {#if preview}<div
          class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t pt-3"
        >
          <Button disabled={!!pending} onclick={() => showReview()} variant="secondary">
            <ArrowLeft aria-hidden="true" class="size-4"></ArrowLeft> Back
          </Button>
          {#if !blocked}<Button disabled={!!pending || disabled} onclick={() => void confirm()}>
              {pending
                ? change
                  ? 'Switching…'
                  : 'Saving…'
                : change
                  ? 'Switch'
                  : swapping
                    ? `Switch & ${replace ? 'replace' : 'import'}`
                    : replace
                      ? 'Replace deck'
                      : 'Import copy'}
            </Button>{/if}
        </div>{/if}
    </div>
  {/if}
</Dialog>
