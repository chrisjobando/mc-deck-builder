<script lang="ts">
  import { selectionMotion } from '@chrisjobando/obando-ui/refined';
  import { Button, Dialog, RadioGroup, Select } from '@chrisjobando/obando-ui/svelte';
  import { ArrowLeft, Import, Pencil } from '@lucide/svelte';
  import { onDestroy, untrack } from 'svelte';

  import ErrorAlert from '@/components/app/ErrorAlert.svelte';
  import BuilderOverlayStyles from '@/components/builder/BuilderOverlayStyles.svelte';
  import { needsPickConfirmation } from '@/components/builder/pickChangeReview';
  import PickForm from '@/components/builder/PickForm.svelte';
  import RemovalPreview from '@/components/builder/RemovalPreview.svelte';
  import AspectChip from '@/components/cards/AspectChip.svelte';
  import { builderImports } from '@/components/decks/deckActions';
  import ImportDeck from '@/components/decks/ImportDeck.svelte';
  import { guardDialog } from '@/components/sessions/dialogGuard';
  import { dialogInteractions } from '@/components/ui/dialogInteractions';
  import { getAvailableAspects } from '@/lib/deckRules';
  import { claimedBy, pickError } from '@/lib/heroDraft';
  import { sameAspects } from '@/lib/sessionBuild';

  import type { Draft } from '@/components/builder/useDeckBuilder';
  import type { PickChange, PickSetup } from '@/lib/changePick';
  import type { Aspect } from '@/lib/db';
  import type { ImportChoices, ImportPreview } from '@/lib/deckImport';
  import type { LobbySnapshot } from '@/lib/sessions';

  import { beforeNavigate } from '$app/navigation';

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
  let choices = $state<ImportChoices>();
  let error = $state<Error>();
  const { oncancel, setOpen } = guardDialog(() => !!pending, toggleOpen);
  let pending = $state<'preview' | 'save' | null>(null);
  let preview = $state<ImportPreview>();
  let replace = $state(false);
  let source = $state('');
  const modalTitle = { current: null as HTMLHeadingElement | null };
  let reviewed:
    | { currentId?: string; draft: Draft; heroId: string; teamKey: string; version?: string }
    | undefined;
  const title = { current: null as HTMLHeadingElement | null };
  const uid = $props.id();
  let visit = 0;

  // Back can start loading another page before this editor is unmounted.
  function invalidateVisit() {
    visit++;
  }
  beforeNavigate(invalidateVisit);
  onDestroy(invalidateVisit);

  $effect(() => {
    void [actions, currentId, open];
    return untrack(() => {
      if (!open) return;
      let active = true;
      actions
        .choices()
        .then((next) => {
          if (active) choices = next;
        })
        .catch((cause) => {
          if (!(cause instanceof Error)) throw cause;
          if (active) error = cause;
        });
      return () => {
        active = false;
      };
    });
  });
  let current = $derived(choices?.decks.find((d) => d.id === currentId));
  let sources = $derived(choices?.decks.filter((d) => d.id !== currentId) ?? []);
  let saved = $derived(sources.length > 0);
  let hero = $derived(choices?.heroes.find((h) => h.id === preview?.heroCardId));
  let switchHero = $derived(!!preview && preview.heroCardId !== heroId);
  let switchAspects = $derived(
    !!preview && aspects.length > 0 && !sameAspects(aspects, preview.aspects)
  );
  let blocked = $derived(preview && unavailablePick(preview));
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
  const shared = $derived((team?.session.participants.length ?? 0) > 1);
  let switchNotice = $derived(
    team
      ? (shared ? 'Your team will see the new pick. ' : '') +
          (currentId
            ? 'Autosave updates this same deck.'
            : 'Autosave creates your first session deck.')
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
    error = undefined;
    replace = false;
    preview = next;
    requestAnimationFrame(() => (title.current ?? modalTitle.current)?.focus());
  }
  function assertCurrent() {
    if (!change) return;
    if (
      !reviewed ||
      reviewed.draft !== change.draft ||
      reviewed.heroId !== heroId ||
      reviewed.currentId !== currentId ||
      reviewed.teamKey !== teamKey() ||
      reviewed.version !== version ||
      disabled
    ) {
      throw new Error(
        'The deck changed while checking your pick. Go back and apply your choices again.'
      );
    }
  }
  function teamKey() {
    return team ? JSON.stringify([team.session.inviteCode, team.seatId, team.userId]) : '';
  }
  function unavailablePick(next: ImportPreview) {
    const hero = choices?.heroes.find((h) => h.id === next.heroCardId);
    if (!hero) return 'This hero is not available.';
    const taken = team && claimedBy(team.session.participants, team.userId, hero.id);
    if (taken) {
      const suggestion = change ? 'Choose another hero.' : 'Choose another deck.';
      return `${taken.userName || 'A teammate'} already reserved this hero. ${suggestion}`;
    }
    return team ? pickError(hero, next.aspects, true, ownedPacks) : null;
  }
  async function review(input: Parameters<typeof builderImports.preview>[0]) {
    if (pending || disabled) return;
    const started = visit;
    pending = 'preview';
    error = undefined;
    reviewed = change
      ? { currentId, draft: change.draft, heroId, teamKey: teamKey(), version }
      : undefined;
    try {
      const next = await actions.preview(input);
      if (started !== visit) return;
      assertCurrent();
      if (
        'change' in input &&
        (next.heroCardId !== input.change.heroCardId ||
          !sameAspects(next.aspects, input.change.aspects))
      ) {
        throw new Error('The preview did not match your choices. Apply them again.');
      }
      if (change && !unavailablePick(next) && !needsPickConfirmation(change.draft, heroId, next)) {
        await apply(next);
      } else showReview(next);
    } catch (cause) {
      if (!(cause instanceof Error) || 'input' in input) throw cause;
      error = cause;
    } finally {
      pending = null;
    }
  }
  async function confirm() {
    if (!preview || pending || blocked || disabled) return;
    await apply(preview);
  }
  async function apply(next: ImportPreview) {
    const started = visit;
    pending = 'save';
    error = undefined;
    try {
      assertCurrent();
      const unavailable = unavailablePick(next);
      if (unavailable) throw new Error(unavailable);
      if (change && !team) {
        if (currentId && (!current || !version))
          throw new Error('The saved deck is no longer available. Reload before switching.');
        const setup = next.heroCardId !== heroId ? await actions.setup(next.heroCardId) : undefined;
        if (started !== visit) return;
        assertCurrent();
        change.onSwitch(next, setup);
        return;
      }
      const { deckId } = await actions.apply({
        deck: next,
        currentId,
        mode: change ? 'switch' : replace && canReplace ? 'replace' : 'copy',
        sessionCode: team?.session.inviteCode,
        seatId: team?.seatId,
        sourceDeckId: !change && saved ? source : undefined,
        guide: change && { description: change.draft.description, strategy: change.draft.strategy },
        version,
      });
      if (started === visit) await onImported(deckId);
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      error = cause;
    } finally {
      pending = null;
    }
  }

  function toggleOpen(next: boolean) {
    if (next === open) return;
    if (next) {
      choices = undefined;
      source = '';
      preview = undefined;
      reviewed = undefined;
      error = undefined;
    }
    onOpenChange(next);
  }
</script>

<BuilderOverlayStyles />
{#if change}
  <button
    aria-label={`Change hero or aspects: ${change.heroName}, ${aspects.join(', ')}`}
    class="flex min-h-11 flex-wrap items-center gap-1 rounded-md px-3 text-sm font-semibold hover:bg-muted focus-visible:bg-muted"
    data-pool-aspects
    {disabled}
    title="Change hero or aspects"
    type="button"
    onclick={() => setOpen(true)}
  >
    {#each aspects as aspect (aspect)}<AspectChip {aspect} />{/each}
    <span class="flex items-center gap-1 text-ring">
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
    onclick={() => setOpen(true)}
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
      ? 'Choose hero and aspects'
      : 'Import deck'}
  bind:open={() => open, setOpen}
  {oncancel}
>
  {#if open}
    <div
      class={preview ? 'flex flex-col overflow-hidden sm:max-w-lg' : 'sm:max-w-lg'}
      data-builder-overlay="import"
      data-builder-pick={change && !preview ? true : undefined}
      {@attach dialogInteractions}
      {@attach (node) => {
        modalTitle.current =
          node.closest('dialog')?.querySelector<HTMLHeadingElement>('.ob-dialog-heading h2') ??
          null;
        if (modalTitle.current) modalTitle.current.tabIndex = -1;
        return () => {
          modalTitle.current = null;
        };
      }}
    >
      {#if !change || preview}<h2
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
              ? 'Choose hero and aspects'
              : 'Import deck'}
        </h2>{/if}
      <p>
        {preview
          ? blocked
            ? change
              ? 'Go back to choose a different hero or aspect.'
              : 'Go back to choose a different deck.'
            : change
              ? switchNotice
              : 'Review the changes before saving.'
          : change
            ? 'Choose your pick, then apply changes. You’ll confirm any removed cards or hero-kit replacement first.'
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
          {#if sources.length > 0}
            <RadioGroup
              disabled={!!pending}
              label="Import from"
              name="{uid}-import-from"
              options={[
                { label: 'My decks', value: 'saved' },
                { label: 'Link or list', value: 'input' },
              ]}
              segmented
              bind:value={
                () => (saved ? 'saved' : 'input'),
                (next: string) => {
                  saved = next === 'saved';
                  error = undefined;
                }
              }
            />
          {/if}
          {#if saved}<div class="space-y-4">
              <Select
                {@attach selectionMotion}
                disabled={!!pending}
                label="Saved deck"
                options={[
                  { label: 'Choose a deck', value: '' },
                  ...sources.map((d) => ({
                    label: `${d.name} · ${heroName(d.heroCardId)} · ${d.aspects.join(' / ')}`,
                    value: d.id,
                  })),
                ]}
                bind:value={
                  () => source,
                  (next: string) => {
                    source = next;
                    error = undefined;
                  }
                }
              />
              <Button
                busy={!!pending}
                disabled={!source}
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
            {#if shared && swapping && !change}<p class="text-sm">
                This updates your reserved hero and aspects for everyone in the session.
              </p>{/if}
            {#if shared && hero && (!hero.packCode || !ownedPacks.has(hero.packCode))}<p
                class="ob-notice"
                data-kind="warning"
              >
                This hero is outside the shared collection.
              </p>{/if}
            {#if !change}{#if canReplace && current}
                {const copyDescription = $derived(
                  `Create a private copy. Keep “${current.name}” unchanged.`
                )}
                {const copyLabel = 'Keep both'}
                {const replaceDescription =
                  'Replace cards, aspects and sideboard. Keep its name, notes and link.'}
                {const replaceLabel = $derived(`Replace “${current.name}”`)}
                {#snippet keepBoth()}
                  {copyLabel}
                  <span class="block text-sm font-normal text-muted-foreground">
                    {copyDescription}
                  </span>
                {/snippet}
                {#snippet replaceDeck()}
                  {replaceLabel}
                  <span class="block text-sm font-normal text-muted-foreground">
                    {replaceDescription}
                  </span>
                {/snippet}
                <RadioGroup
                  class="space-y-1 [&_label]:w-full [&_label]:py-1"
                  disabled={!!pending}
                  label="Save options"
                  name="{uid}-save-mode"
                  options={[
                    { content: keepBoth, label: `${copyLabel} ${copyDescription}`, value: 'copy' },
                    {
                      content: replaceDeck,
                      label: `${replaceLabel} ${replaceDescription}`,
                      value: 'replace',
                    },
                  ]}
                  bind:value={
                    () => (replace ? 'replace' : 'copy'),
                    (next: string) => (replace = next === 'replace')
                  }
                />
                {#if replace && current.isPublic}<p class="ob-notice" data-kind="warning">
                    This deck is public. Anyone with its link will see the changes.
                  </p>{/if}
              {:else}<p class="text-sm">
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
          {#if !blocked}<Button busy={!!pending} {disabled} onclick={() => void confirm()}>
              {pending
                ? change
                  ? 'Applying…'
                  : 'Saving…'
                : change
                  ? 'Confirm changes'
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

<style>
  :global(.ob-dialog:has([data-builder-pick]) > .ob-dialog-heading) {
    position: static;
    margin-bottom: 1rem;
  }

  :global(.ob-dialog:has([data-builder-pick]) > .ob-dialog-heading h2) {
    position: static;
    width: auto;
    height: auto;
    overflow: visible;
    clip-path: none;
    white-space: normal;
  }
</style>
