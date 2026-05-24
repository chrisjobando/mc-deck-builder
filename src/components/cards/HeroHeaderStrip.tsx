import { Eye, Hand, Heart, HeartPulse, Shield, Swords } from 'lucide-react';

import { formatTraits } from '@/lib/cardFormatting';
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
  | 'thwart'
  | 'traits'
>;

type Props = {
  className?: string;
  hero: Pick<HeroCard, 'health' | 'id' | 'name' | 'packName'>;
  identities: Identity[];
};

type Stat = {
  Icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number | null | undefined;
};

/**
 * `hero`, `hero_2`, `hero_3`, … are hero-side identities. `alter_ego`,
 * `alter_ego_2`, … are alter-ego-side identities. Use the prefix because the
 * MarvelCDB identityType field is open (Ant-Man has hero + hero_2 + alter_ego;
 * other heroes have hero + alter_ego + alter_ego_2 etc.).
 */
function isHeroSide(identityType: string): boolean {
  return identityType.startsWith('hero');
}

/**
 * Stats per side, in the canonical display order:
 *  - Hero side: Hand · Attack · Thwart · Defense
 *  - Alter-ego: Hand · Recover
 *
 * Nulls are filtered out so missing data degrades gracefully.
 */
function statsFor(identity: Identity): Stat[] {
  const hero = isHeroSide(identity.identityType);
  const stats: Stat[] = [{ Icon: Hand, label: 'Hand', value: identity.handSize }];
  if (hero) {
    stats.push(
      { Icon: Swords, label: 'Attack', value: identity.attack },
      { Icon: Eye, label: 'Thwart', value: identity.thwart },
      { Icon: Shield, label: 'Defense', value: identity.defense }
    );
  } else {
    stats.push({ Icon: HeartPulse, label: 'Recover', value: identity.recover });
  }
  return stats.filter((s) => s.value != null);
}

function formatIdentityType(t: string): string {
  return t.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Hero-page / builder header. Renders the hero name + identity panels, one
 * per `HeroIdentity` — supports heroes with multiple hero or alter-ego forms
 * (e.g. Ant-Man's Ant-Man + Giant-Man + Scott Lang). Layout adapts to count
 * via `auto-fit` so 1, 2, 3, or 4 identities all wrap cleanly.
 */
export default function HeroHeaderStrip({ className, hero, identities }: Props) {
  return (
    <section className={cn('space-y-4', className)}>
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">{hero.name}</h1>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          {hero.packName ? <span>{hero.packName}</span> : null}
          <span className="inline-flex items-center gap-1">
            <Heart className="size-4" /> {hero.health} HP
          </span>
        </div>
      </header>
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(18rem,1fr))]">
        {identities.map((identity) => {
          const stats = statsFor(identity);
          const traits = formatTraits(identity.traits);
          return (
            <article
              className="flex gap-3 rounded-xl border border-border/60 bg-card/40 p-3"
              key={identity.id}
            >
              {identity.imageUrl ? (
                <img
                  alt=""
                  className="aspect-[5/7] h-32 flex-shrink-0 rounded-md object-cover"
                  loading="lazy"
                  src={identity.imageUrl}
                />
              ) : (
                <div className="aspect-[5/7] h-32 flex-shrink-0 rounded-md bg-muted" />
              )}
              <div className="min-w-0 flex-1 space-y-2">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {formatIdentityType(identity.identityType)}
                  </div>
                  <div className="truncate text-base font-semibold leading-tight">
                    {identity.name}
                  </div>
                </div>
                {stats.length > 0 ? (
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                    {stats.map(({ Icon, label, value }) => (
                      <span
                        className="inline-flex items-center gap-1 text-muted-foreground"
                        key={label}
                      >
                        <Icon className="size-3" />
                        <span className="font-mono font-semibold text-foreground">{value}</span>
                      </span>
                    ))}
                  </div>
                ) : null}
                {traits.length > 0 ? (
                  <div className="italic text-[11px] text-muted-foreground">
                    {traits.join(' · ')}
                  </div>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
