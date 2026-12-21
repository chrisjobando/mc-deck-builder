import { ArrowLeft, Import, Pencil } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import ErrorAlert from '@/components/app/ErrorAlert';
import AspectChip from '@/components/cards/AspectChip';
import { builderImports } from '@/components/decks/deckActions';
import ImportDeck, { HeroAspectFields } from '@/components/decks/ImportDeck';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { getAvailableAspects, getMaxAspects } from '@/lib/deckRules';
import { claimedBy, pickError } from '@/lib/heroDraft';
import { sameAspects } from '@/lib/sessionBuild';

import type { Draft } from '@/components/builder/useDeckBuilder';
import type { PickChange, PickSetup } from '@/lib/changePick';
import type { Aspect } from '@/lib/db';
import type { ImportChoices, ImportPreview } from '@/lib/deckImport';
import type { LobbySnapshot } from '@/lib/sessions';

export default function BuilderImportDialog({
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
}: Props) {
  const [choices, setChoices] = useState<ImportChoices>();
  const [saved, setSaved] = useState(true);
  const [source, setSource] = useState('');
  const [preview, setPreview] = useState<ImportPreview>();
  const [replace, setReplace] = useState(false);
  const [pending, setPending] = useState<'preview' | 'save' | null>(null);
  const [error, setError] = useState<Error>();
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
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
  }, [actions, currentId, open]);

  const current = choices?.decks.find((d) => d.id === currentId);
  const sources = choices?.decks.filter((d) => d.id !== currentId) ?? [];
  const hero = choices?.heroes.find((h) => h.id === preview?.heroCardId);
  const switchHero = !!preview && preview.heroCardId !== heroId;
  const switchAspects = !!preview && aspects.length > 0 && !sameAspects(aspects, preview.aspects);
  const taken = team && hero && claimedBy(team.session.participants, team.userId, hero.id);
  const blocked =
    preview &&
    (!hero
      ? 'This hero is not available.'
      : taken
        ? `${taken.userName || 'A teammate'} already locked this hero. Choose another deck.`
        : team
          ? pickError(hero, preview.aspects, true, ownedPacks)
          : null);
  const swapping =
    switchHero && switchAspects
      ? 'hero and aspects'
      : switchHero
        ? 'hero'
        : switchAspects
          ? 'aspects'
          : null;
  const canReplace = current && !switchHero && current.heroCardId === heroId;
  const switchNotice = team
    ? currentId
      ? 'Your team will see the new pick. Autosave updates this same deck.'
      : 'Your team will see the new pick. Autosave creates your first session deck.'
    : currentId
      ? 'Switching only changes the editor. Save updates your existing deck.'
      : 'Switching only changes the editor. Nothing is saved until you select Save.';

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
      onImported(deckId);
    } catch (cause) {
      if (!(cause instanceof Error)) throw cause;
      setError(cause);
      setPending(null);
    }
  }

  return (
    <Dialog
      onOpenChange={(next) => {
        if (pending) return;
        if (next) {
          setChoices(undefined);
          setSource('');
          setPreview(undefined);
          setError(undefined);
        }
        onOpenChange(next);
      }}
      open={open}
    >
      <DialogTrigger asChild>
        {change ? (
          <button
            aria-label={`Change hero or aspects: ${change.heroName}, ${aspects.join(', ')}`}
            className="flex min-h-11 flex-wrap items-center gap-1 rounded-md text-sm font-semibold hover:bg-muted"
            data-pool-aspects
            disabled={disabled}
            title="Change hero or aspects"
            type="button"
          >
            {aspects.map((aspect) => (
              <AspectChip aspect={aspect} key={aspect} />
            ))}
            <span className="flex items-center gap-1 px-1 text-ring">
              <Pencil aria-hidden className="size-3.5" />
              <span>
                Change<span className="@max-2xl:hidden"> hero or aspects</span>
              </span>
            </span>
          </button>
        ) : (
          <Button
            aria-label="Import deck"
            className="gap-2 px-3 max-sm:px-2"
            disabled={disabled}
            variant="secondary"
          >
            <Import aria-hidden className="size-4" />
            <span>
              Import<span className="max-sm:sr-only"> deck</span>
            </span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent
        className={preview ? 'flex flex-col overflow-hidden sm:max-w-lg' : 'sm:max-w-lg'}
        showCloseButton={!pending}
      >
        <DialogTitle className="outline-none" ref={title} tabIndex={-1}>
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
        </DialogTitle>
        <DialogDescription>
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
          {preview &&
            change &&
            current?.isPublic &&
            ' This deck is public. Saved changes will be visible at its existing link.'}
        </DialogDescription>
        {!choices && !error && <p role="status">Loading choices…</p>}
        {choices && change && (
          <div hidden={!!preview}>
            <PickForm
              change={change}
              disabled={!!pending || disabled}
              heroes={choices.heroes}
              heroId={heroId}
              onReview={(next) => void review({ change: next })}
              ownedPacks={ownedPacks}
              team={team}
            />
          </div>
        )}
        {choices && !change && (
          <div className="min-w-0 space-y-4" hidden={!!preview}>
            {sources.length > 0 && (
              <div aria-label="Import from" className="mc-segments" role="group">
                {['My decks', 'Link or list'].map((label, i) => (
                  <button
                    aria-pressed={saved === (i === 0)}
                    disabled={!!pending}
                    key={label}
                    onClick={() => {
                      setSaved(i === 0);
                      setError(undefined);
                    }}
                    type="button"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {saved && (
              <div className="space-y-4">
                <label className="ob-field">
                  <span>Saved deck</span>
                  <select
                    className="ob-control"
                    disabled={!!pending}
                    onChange={(event) => {
                      setSource(event.target.value);
                      setError(undefined);
                    }}
                    value={source}
                  >
                    <option value="">Choose a deck</option>
                    {sources.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} · {heroName(d.heroCardId)} · {d.aspects.join(' / ')}
                      </option>
                    ))}
                  </select>
                </label>
                <Button
                  disabled={!source || !!pending}
                  onClick={() => void review({ sourceDeckId: source })}
                >
                  {pending ? 'Checking…' : 'Review deck'}
                </Button>
              </div>
            )}
            <div hidden={saved}>
              <ImportDeck
                available={getAvailableAspects(ownedPacks)}
                heroes={choices.heroes}
                review={{ heroCardId: heroId, aspects, onPreview: review }}
              />
            </div>
          </div>
        )}
        {preview && (
          <div className="min-h-0 min-w-0 space-y-4 overflow-y-auto overscroll-contain px-1 py-1 [overflow-wrap:anywhere]">
            <div>
              <strong className="text-lg">{preview.name}</strong>
              <p className="text-sm text-muted-foreground">
                {preview.totalCards} cards · {preview.valid ? 'Legal' : 'Draft'} ·{' '}
                {preview.sideboard.reduce((n, c) => n + c.quantity, 0)} in sideboard
              </p>
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-y py-3 text-sm">
              <dt>Hero</dt>
              <dd>
                <strong>{heroName(preview.heroCardId)}</strong>
                {switchHero && (
                  <span className="block text-muted-foreground">Replaces {heroName(heroId)}</span>
                )}
              </dd>
              <dt>Aspects</dt>
              <dd>
                <strong>{preview.aspects.join(' / ')}</strong>
                {switchAspects && (
                  <span className="block text-muted-foreground">
                    Replaces {aspects.join(' / ')}
                  </span>
                )}
              </dd>
            </dl>
            {blocked ? (
              <ErrorAlert title={blocked} />
            ) : (
              <>
                {change && (
                  <RemovalPreview change={change} preview={preview} switchHero={switchHero} />
                )}
                {team && swapping && !change && (
                  <p className="text-sm">
                    This updates your locked pick for everyone in the session.
                  </p>
                )}
                {team && hero && (!hero.packCode || !ownedPacks.has(hero.packCode)) && (
                  <p className="ob-notice" data-kind="warning">
                    This hero is outside the shared collection.
                  </p>
                )}
                {!change &&
                  (canReplace ? (
                    <fieldset className="space-y-2" disabled={!!pending}>
                      <legend className="mb-1 font-semibold">Save options</legend>
                      <label className="ob-choice flex min-h-11 gap-3">
                        <input
                          checked={!replace}
                          name="saveMode"
                          onChange={() => setReplace(false)}
                          type="radio"
                        />
                        <span>
                          Keep both
                          <span className="block text-sm font-normal text-muted-foreground">
                            Create a private copy. Keep “{current.name}” unchanged.
                          </span>
                        </span>
                      </label>
                      <label className="ob-choice flex min-h-11 gap-3">
                        <input
                          checked={replace}
                          name="saveMode"
                          onChange={() => setReplace(true)}
                          type="radio"
                        />
                        <span>
                          Replace “{current.name}”
                          <span className="block text-sm font-normal text-muted-foreground">
                            Replace cards, aspects and sideboard. Keep its name, notes and link.
                          </span>
                        </span>
                      </label>
                      {replace && current.isPublic && (
                        <p className="ob-notice" data-kind="warning">
                          This deck is public. Anyone with its link will see the changes.
                        </p>
                      )}
                    </fieldset>
                  ) : (
                    <p className="text-sm">
                      This creates a private copy.
                      {currentId && ' Your previous saved deck stays unchanged.'}
                    </p>
                  ))}
                {dirty && !change && (
                  <p className="ob-notice" data-kind="warning">
                    Importing discards unsaved edits. Cancel to save them first.
                  </p>
                )}
              </>
            )}
          </div>
        )}
        {disabled && <p role="alert">Building is closed. Return to the lobby.</p>}
        {error && <ErrorAlert title={error.message} />}
        {preview && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t pt-3">
            <Button disabled={!!pending} onClick={() => showReview()} variant="secondary">
              <ArrowLeft aria-hidden className="size-4" /> Back
            </Button>
            {!blocked && (
              <Button disabled={!!pending || disabled} onClick={() => void confirm()}>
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
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

type Change = {
  cardLookup: ReadonlyMap<string, { name: string }>;
  draft: Draft;
  heroName: string;
  onSwitch: (pick: PickChange, setup?: PickSetup) => void;
};

function PickForm({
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
}) {
  const { draft } = change;
  const [id, setId] = useState(heroId);
  const [selected, setSelected] = useState(draft.aspects);
  const hero = heroes.find((h) => h.id === id);
  const unchanged = heroId === id && sameAspects(draft.aspects, selected);
  function unavailable(next: string) {
    const player = team && claimedBy(team.session.participants, team.userId, next);
    return player ? player.userName || 'a teammate' : undefined;
  }
  return (
    <fieldset className="min-w-0 space-y-4" disabled={disabled}>
      <HeroAspectFields
        aspects={selected}
        available={getAvailableAspects(ownedPacks)}
        heroes={heroes}
        heroId={id}
        onChange={(next, values) => {
          const target = heroes.find((h) => h.id === next);
          setId(next);
          setSelected(next !== id && target ? selected.slice(0, getMaxAspects(target)) : values);
        }}
        unavailable={unavailable}
      />
      {team && (
        <p className="text-sm text-muted-foreground">
          Your current hero stays reserved until you confirm.
        </p>
      )}
      <Button
        disabled={
          unchanged || !hero || !!unavailable(id) || selected.length !== getMaxAspects(hero)
        }
        onClick={() => {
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
        Review changes
      </Button>
    </fieldset>
  );
}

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

function RemovalPreview({
  change,
  preview,
  switchHero,
}: {
  change: Change;
  preview: ImportPreview;
  switchHero: boolean;
}) {
  const removed = (['cards', 'sideboard'] as const).flatMap((pile) => {
    const kept = new Map(preview[pile].map((entry) => [entry.cardId, entry.quantity]));
    return change.draft[pile].flatMap(({ cardId, quantity }) => {
      const count = quantity - (kept.get(cardId) ?? 0);
      return count > 0
        ? [{ pile, cardId, count, name: change.cardLookup.get(cardId)?.name ?? cardId }]
        : [];
    });
  });
  return (
    <div className="space-y-2 text-sm">
      {switchHero && <p>The new hero’s signature cards replace the current set.</p>}
      {removed.length ? (
        <>
          <strong className="block">
            Cards to remove ({removed.reduce((sum, c) => sum + c.count, 0)})
          </strong>
          <ul aria-label="Cards to remove" className="divide-y rounded-lg border px-3">
            {removed.map(({ pile, cardId, count, name }) => (
              <li
                className="flex items-center justify-between gap-2 py-2"
                key={`${pile}:${cardId}`}
              >
                <span>
                  {count}× {name}
                </span>
                <span className="text-xs text-muted-foreground">
                  {pile === 'cards' ? 'Deck' : 'Sideboard'}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground">
            Cards are kept in deck order up to the new aspect and copy limits.
          </p>
        </>
      ) : (
        <p>All chosen cards and sideboard cards carry over.</p>
      )}
    </div>
  );
}
