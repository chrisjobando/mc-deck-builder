import { Layers } from 'lucide-react';
import { useState } from 'react';

import { cn } from '@/lib/utils';

export type HeroListItem = {
  aliases: string[];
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
  href?: string;
};

/**
 * Grid tile for the /heroes index. Links to the hero detail page. Shows the
 * hero-form card art (or a neutral placeholder) with name + pack underneath
 * and a multi-aspect badge when applicable.
 */
export default function HeroCardTile({ className, hero, href }: Props) {
  const [failed, setFailed] = useState<string>();
  const image = hero.imageUrl !== failed ? hero.imageUrl : null;
  return (
    <a
      className={cn('group flex min-w-0 flex-col gap-2 rounded-lg', className)}
      href={href ?? `/heroes/${hero.slug}`}
    >
      <div className={cn('aspect-[5/7] rounded-lg', image && 'mc-tilt')}>
        <div className="mc-art relative size-full overflow-hidden">
          {image ? (
            <img
              alt=""
              className="size-full object-contain"
              loading="lazy"
              onError={() => setFailed(image)}
              ref={(art) => {
                if (art?.complete && !art.naturalWidth) setFailed(image);
              }}
              src={image}
            />
          ) : (
            <div className="grid size-full place-items-center text-sm text-muted-foreground">
              {hero.name}
            </div>
          )}
          {hero.isMultiAspect ? (
            <span className="mc-count absolute right-2 bottom-2">
              <Layers className="size-3" />
              Multi
            </span>
          ) : null}
        </div>
      </div>
      <div className="min-w-0">
        <div className="font-heading text-lg font-semibold leading-tight group-hover:text-ring">
          {hero.name}
        </div>
        {hero.packName ? (
          <div className="text-sm text-muted-foreground">{hero.packName}</div>
        ) : null}
      </div>
    </a>
  );
}
