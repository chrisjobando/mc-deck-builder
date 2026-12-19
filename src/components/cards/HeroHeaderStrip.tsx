'use client';

import { ArrowLeftRight } from 'lucide-react';
import { useState } from 'react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { formatCardText, formatTraits } from '@/lib/cardFormatting';
import { displayHeroName, heroForms } from '@/lib/heroForms';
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
  detailsOnly?: boolean;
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
      className={cn(landscape ? 'aspect-[7/5]' : 'aspect-[5/7]', 'object-contain', className)}
      loading="lazy"
      onLoad={(e) => setLandscape(e.currentTarget.naturalWidth > e.currentTarget.naturalHeight)}
      src={src}
    />
  );
}

function StatPill({ label, value }: Stat) {
  return (
    <span className="mc-stat min-w-16">
      <span>{label}</span>
      <span>{value}</span>
    </span>
  );
}

/**
 * `hero`, `hero_2`, `hero_3`, … are hero-side identities. `alter_ego`,
 * `alter_ego_2`, … are alter-ego-side identities. Prefix check, because the
 * MarvelCDB identityType field is open (Ant-Man has hero_1 + hero_2 + alter_ego;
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
 *  - Hero side: Hand · HP · THW · ATK · DEF
 *  - Alter-ego: Hand · HP · REC
 * Nulls filtered out so missing data degrades gracefully.
 */
function statsFor(identity: Identity, health: HeroCard['health']): Stat[] {
  const stats: Stat[] = [
    { label: 'Hand', value: identity.handSize },
    { label: 'HP', value: health },
  ];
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
export default function HeroHeaderStrip({ className, detailsOnly, hero, identities }: Props) {
  const heroes = heroForms(identities);
  const alterForms = identities
    .filter((i) => !isHeroSide(i.identityType))
    .sort((a, b) => a.id.localeCompare(b.id));

  const [side, setSide] = useState<Side>(heroes.length > 0 ? 'hero' : 'alter');
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);

  const forms = side === 'hero' ? heroes : alterForms;
  const otherForms = side === 'hero' ? alterForms : heroes;
  const active = forms[Math.min(index, forms.length - 1)];

  function flip() {
    if (otherForms.length === 0) return;
    setSide((s) => (s === 'hero' ? 'alter' : 'hero'));
    setIndex(heroes.length === alterForms.length ? index : 0);
  }

  if (!active) return null;

  const activeName = displayHeroName(active);
  const stats = statsFor(active, hero.health);
  const traits = formatTraits(active.traits);
  const formattedText = active.text ? formatCardText(active.text) : '';

  return (
    <section
      className={cn(
        'ob-stack',
        detailsOnly
          ? 'lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-center lg:gap-x-6'
          : 'ob-surface mc-panel md:grid-cols-[minmax(12rem,20rem)_1fr] md:items-center md:gap-x-8',
        className
      )}
    >
      {!detailsOnly && (
        <header className="space-y-2 md:col-start-2 md:self-end">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{hero.name}</h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            {hero.packName ? <span>{hero.packName}</span> : null}
          </div>
        </header>
      )}

      <div
        className={cn('ob-cluster', detailsOnly ? 'lg:col-start-2 lg:self-end' : 'md:col-start-2')}
      >
        <button
          className="ob-button gap-2"
          data-variant="secondary"
          disabled={otherForms.length === 0}
          onClick={flip}
          type="button"
        >
          <ArrowLeftRight className="size-4" />
          {side === 'hero' ? 'Flip to alter-ego' : 'Flip to hero'}
        </button>

        {forms.length > 1 ? (
          <div aria-label="Identity form" className="mc-segments" role="group">
            {forms.map((form, i) => (
              <button
                aria-pressed={i === index}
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

      {detailsOnly ? (
        <>
          {active.imageUrl && (
            <OrientedImage
              alt={activeName}
              className="mx-auto max-h-[42dvh] max-w-full rounded-lg lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:max-h-[60dvh]"
              key={active.id}
              src={active.imageUrl}
            />
          )}
          <div aria-live="polite" className="space-y-3 lg:col-start-2 lg:self-start">
            <h3 className="text-xl font-semibold">{activeName}</h3>
            <div className="flex flex-wrap gap-2">
              {stats.map(({ label, value }) => (
                <StatPill key={label} label={label} value={value} />
              ))}
            </div>
            {traits.length > 0 && (
              <p className="text-sm text-muted-foreground italic">{traits.join(' · ')}</p>
            )}
            {formattedText && (
              <div
                className="text-sm leading-relaxed"
                dangerouslySetInnerHTML={{ __html: formattedText }}
              />
            )}
          </div>
        </>
      ) : (
        <>
          <Dialog onOpenChange={setOpen} open={open}>
            <DialogTrigger
              aria-label={`${activeName} — open details`}
              className="mx-auto grid w-full max-w-72 place-items-center rounded-xl md:col-start-1 md:row-span-3 md:row-start-1"
            >
              {active.imageUrl ? (
                <OrientedImage
                  alt=""
                  className="max-h-72 max-w-full rounded-xl sm:max-h-80"
                  key={active.id}
                  src={active.imageUrl}
                />
              ) : (
                <span className="ob-button" data-variant="secondary">
                  View {activeName}
                </span>
              )}
            </DialogTrigger>
            <div aria-live="polite" className="min-w-0 space-y-3 md:col-start-2 md:self-start">
              <h2 className="text-xl font-semibold">
                {activeName}{' '}
                <span className="text-sm font-normal text-muted-foreground">
                  · {formatIdentityType(active.identityType)}
                </span>
              </h2>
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
                  className="max-w-prose leading-relaxed text-foreground"
                  dangerouslySetInnerHTML={{ __html: formattedText }}
                />
              ) : null}
            </div>
            <DialogContent className="sm:max-w-2xl">
              <DialogHeader>
                <DialogTitle>{activeName}</DialogTitle>
                <DialogDescription>
                  {formatIdentityType(active.identityType)} · {hero.name}
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 sm:grid-cols-[1fr_1.4fr]">
                {active.imageUrl ? (
                  <OrientedImage
                    alt={activeName}
                    className="w-full rounded-lg"
                    src={active.imageUrl}
                  />
                ) : (
                  <div className="grid aspect-[5/7] w-full place-items-center rounded-lg bg-muted text-sm text-muted-foreground">
                    {activeName}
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
        </>
      )}
    </section>
  );
}
