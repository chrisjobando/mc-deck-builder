'use client';

import { ArrowLeftRight } from 'lucide-react';
import { useState } from 'react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatCardText, formatTraits } from '@/lib/cardFormatting';
import { cn } from '@/lib/utils';

import type { HeroCard, HeroIdentity } from '@/lib/db';

type Identity = Pick<
  HeroIdentity,
  | 'attack'
  | 'defense'
  | 'handSize'
  | 'id'
  | 'identityType'
  | 'imageUrl'
  | 'name'
  | 'recover'
  | 'text'
  | 'thwart'
  | 'traits'
>;

type Props = {
  className?: string;
  hero: Pick<HeroCard, 'health' | 'id' | 'name' | 'packName'>;
  identities: Identity[];
};

type Side = 'alter' | 'hero';

type Stat = {
  label: string;
  value: number | null | undefined;
};

/**
 * Thematic switcher labels that override the form name. Keyed by lowercased
 * hero name; the array indexes the forms within a side.
 */
const MODE_LABEL_OVERRIDES: Record<string, string[]> = {
  'ant-man': ['Tiny', 'Giant'],
  wasp: ['Tiny', 'Giant'],
};

/**
 * Switcher label for the i-th form of a side. Priority:
 *  1. Explicit override (Ant-Man / Wasp → Tiny / Giant).
 *  2. The form's own name, when the side's forms have distinct names
 *     (e.g. Angel → "Angel" / "Archangel").
 *  3. "Version N" when the names collide (e.g. Ironheart's three "Ironheart").
 */
function modeLabel(heroName: string, i: number, forms: { name: string }[]): string {
  const override = MODE_LABEL_OVERRIDES[heroName.toLowerCase()]?.[i];
  if (override) return override;
  const distinct = new Set(forms.map((f) => f.name)).size === forms.length;
  return distinct ? forms[i].name : `Version ${i + 1}`;
}

/**
 * Card image that detects landscape art on load and swaps to a 7:5 frame.
 * A handful of MC cards (e.g. Archangel's hero side) are printed horizontally;
 * their image is rotated correctly but would otherwise sit in a 5:7 frame.
 */
function OrientedImage({ alt, className, src }: { alt: string; className?: string; src: string }) {
  const [landscape, setLandscape] = useState(false);
  return (
    <img
      alt={alt}
      className={cn(landscape ? 'aspect-[7/5]' : 'aspect-[5/7]', 'object-cover', className)}
      loading="lazy"
      onLoad={(e) => setLandscape(e.currentTarget.naturalWidth > e.currentTarget.naturalHeight)}
      src={src}
    />
  );
}

/** Small labeled stat pill, e.g. `ATK 2`. */
function StatPill({ label, value }: Stat) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-muted/60 px-2 py-0.5">
      <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className="font-mono text-xs font-semibold text-foreground">{value}</span>
    </span>
  );
}

/**
 * `hero`, `hero_2`, `hero_3`, … are hero-side identities. `alter_ego`,
 * `alter_ego_2`, … are alter-ego-side identities. Prefix check, because the
 * MarvelCDB identityType field is open (Ant-Man has hero + hero_2 + alter_ego;
 * Ironheart has three of each).
 */
function isHeroSide(identityType: string): boolean {
  return identityType.startsWith('hero');
}

function formatIdentityType(t: string): string {
  return t.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Stats per side, in canonical display order:
 *  - Hero side: Hand · THW · ATK · DEF
 *  - Alter-ego: Hand · REC
 * Nulls filtered out so missing data degrades gracefully.
 */
function statsFor(identity: Identity): Stat[] {
  const stats: Stat[] = [{ label: 'Hand', value: identity.handSize }];
  if (isHeroSide(identity.identityType)) {
    stats.push(
      { label: 'THW', value: identity.thwart },
      { label: 'ATK', value: identity.attack },
      { label: 'DEF', value: identity.defense }
    );
  } else {
    stats.push({ label: 'REC', value: identity.recover });
  }
  return stats.filter((s) => s.value != null);
}

/**
 * Hero-page / builder header. Shows ONE identity at a time to stay compact even
 * for heroes with many forms (Ironheart: 3 hero + 3 alter-ego). A flip button
 * swaps between hero and alter-ego sides (defaults to hero); a mode switcher
 * appears when the current side has more than one form. Clicking the preview
 * opens a detail Dialog with the full-size art, stats, traits, and text.
 *
 * Client island — render with `client:load`.
 */
export default function HeroHeaderStrip({ className, hero, identities }: Props) {
  const heroForms = identities.filter((i) => isHeroSide(i.identityType));
  const alterForms = identities.filter((i) => !isHeroSide(i.identityType));

  const [side, setSide] = useState<Side>(heroForms.length > 0 ? 'hero' : 'alter');
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);

  const forms = side === 'hero' ? heroForms : alterForms;
  const otherForms = side === 'hero' ? alterForms : heroForms;
  const active = forms[Math.min(index, forms.length - 1)];

  function flip() {
    if (otherForms.length === 0) return;
    setSide((s) => (s === 'hero' ? 'alter' : 'hero'));
    setIndex(0);
  }

  if (!active) return null;

  const stats = statsFor(active);
  const traits = formatTraits(active.traits);
  const formattedText = active.text ? formatCardText(active.text) : '';

  return (
    <section className={cn('space-y-4', className)}>
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">{hero.name}</h1>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          {hero.packName ? <span>{hero.packName}</span> : null}
          <StatPill label="HP" value={hero.health} />
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <button
          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-sm font-medium transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
          disabled={otherForms.length === 0}
          onClick={flip}
          type="button"
        >
          <ArrowLeftRight className="size-4" />
          {side === 'hero' ? 'Flip to alter-ego' : 'Flip to hero'}
        </button>

        {forms.length > 1 ? (
          <div className="inline-flex rounded-md border border-border/60 p-0.5">
            {forms.map((form, i) => (
              <button
                className={cn(
                  'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                  i === index
                    ? 'bg-muted text-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                )}
                key={form.id}
                onClick={() => setIndex(i)}
                type="button"
              >
                {modeLabel(hero.name, i, forms)}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <button
        aria-label={`${active.name} — open details`}
        className="flex w-full max-w-xl gap-4 rounded-xl border border-border/60 bg-card/40 p-4 text-left transition hover:border-border hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        onClick={() => setOpen(true)}
        type="button"
      >
        {active.imageUrl ? (
          <OrientedImage alt="" className="h-44 flex-shrink-0 rounded-md" src={active.imageUrl} />
        ) : (
          <div className="aspect-[5/7] h-44 flex-shrink-0 rounded-md bg-muted" />
        )}
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
              {formatIdentityType(active.identityType)}
            </div>
            <div className="text-lg font-semibold leading-tight">{active.name}</div>
          </div>
          {stats.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {stats.map(({ label, value }) => (
                <StatPill key={label} label={label} value={value} />
              ))}
            </div>
          ) : null}
          {traits.length > 0 ? (
            <div className="italic text-xs text-muted-foreground">{traits.join(' · ')}</div>
          ) : null}
          {formattedText ? (
            <div
              className="line-clamp-5 text-xs leading-relaxed text-foreground"
              dangerouslySetInnerHTML={{ __html: formattedText }}
            />
          ) : null}
        </div>
      </button>

      <Dialog onOpenChange={setOpen} open={open}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{active.name}</DialogTitle>
            <DialogDescription>
              {formatIdentityType(active.identityType)} · {hero.name}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-[1fr_1.4fr]">
            {active.imageUrl ? (
              <OrientedImage
                alt={active.name}
                className="w-full rounded-lg"
                src={active.imageUrl}
              />
            ) : (
              <div className="grid aspect-[5/7] w-full place-items-center rounded-lg bg-muted text-sm text-muted-foreground">
                {active.name}
              </div>
            )}
            <div className="space-y-3">
              {stats.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {stats.map(({ label, value }) => (
                    <StatPill key={label} label={label} value={value} />
                  ))}
                </div>
              ) : null}
              {traits.length > 0 ? (
                <div className="italic text-sm text-muted-foreground">{traits.join(' · ')}</div>
              ) : null}
              {formattedText ? (
                <div
                  className="text-sm leading-relaxed text-foreground"
                  dangerouslySetInnerHTML={{ __html: formattedText }}
                />
              ) : null}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
