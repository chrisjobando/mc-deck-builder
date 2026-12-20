import { getAvailableAspects, getMaxAspects, isAspect } from '@/lib/deckRules';

import type { Aspect, HeroCard, SessionParticipant } from '@/lib/db';

export type DraftHero = Pick<
  HeroCard,
  'id' | 'isMultiAspect' | 'name' | 'packCode' | 'packName'
> & {
  aliases: string[];
  imageUrl: string | null;
};

export type DraftPick = Pick<SessionParticipant, 'heroCardId' | 'aspects'> & { isLocked?: true };

type Seat = Pick<SessionParticipant, 'userId' | 'isLocked' | 'heroCardId'>;

export function claimedBy<T extends Seat>(players: T[], userId: string, heroId: string) {
  return players.find((p) => p.userId !== userId && p.isLocked && p.heroCardId === heroId);
}

export function draftHeroName(heroes: DraftHero[], id: string | null) {
  const hero = heroes.find((item) => item.id === id);
  if (!hero) return null;
  const sameName = heroes.some((other) => other.id !== id && other.name === hero.name);
  return sameName ? `${hero.name} (${hero.aliases[0] ?? hero.packName ?? hero.id})` : hero.name;
}

export function pickError(
  hero: Pick<HeroCard, 'id' | 'isMultiAspect'> | null,
  aspects: Aspect[],
  locking: boolean,
  products: ReadonlySet<string>
) {
  if (!hero) return locking || aspects.length ? 'Choose a hero first.' : null;
  const limit = getMaxAspects(hero);
  if (aspects.length > limit || (locking && aspects.length !== limit))
    return `Choose ${limit} ${limit === 1 ? 'aspect' : 'aspects'} for this hero.`;
  const available = getAvailableAspects(products);
  if (
    new Set(aspects).size !== aspects.length ||
    !aspects.every((a) => isAspect(a) && available.includes(a))
  )
    return 'Choose distinct, available aspects. Basic is included automatically.';
  return null;
}
