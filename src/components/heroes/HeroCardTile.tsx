import { Layers } from 'lucide-react';

import { cn } from '@/lib/utils';

export type HeroListItem = {
  id: string;
  imageUrl: string | null;
  isMultiAspect: boolean;
  name: string;
  packName: string | null;
  slug: string;
};

type Props = {
  className?: string;
  hero: HeroListItem;
};

/**
 * Grid tile for the /heroes index. Links to the hero detail page. Shows the
 * hero-form card art (or a neutral placeholder) with name + pack underneath
 * and a multi-aspect badge when applicable.
 */
export default function HeroCardTile({ className, hero }: Props) {
  return (
    <a
      className={cn(
        'group flex flex-col gap-2 rounded-lg ring-offset-background transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        className
      )}
      href={`/heroes/${hero.slug}`}
    >
      <div className="relative aspect-[5/7] overflow-hidden rounded-lg border border-border/60 bg-card">
        {hero.imageUrl ? (
          <img
            alt={hero.name}
            className="size-full object-cover transition group-hover:scale-[1.03]"
            loading="lazy"
            src={hero.imageUrl}
          />
        ) : (
          <div className="grid size-full place-items-center text-sm text-muted-foreground">
            {hero.name}
          </div>
        )}
        {hero.isMultiAspect ? (
          <span className="absolute right-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-background/90 px-2 py-0.5 text-[10px] font-semibold text-foreground shadow-sm backdrop-blur">
            <Layers className="size-3" />
            Multi
          </span>
        ) : null}
      </div>
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold text-foreground">{hero.name}</div>
        {hero.packName ? (
          <div className="truncate text-xs text-muted-foreground">{hero.packName}</div>
        ) : null}
      </div>
    </a>
  );
}
