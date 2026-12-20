import type { HeroIdentity } from '@/lib/db';

type Form = Pick<HeroIdentity, 'id' | 'identityType'>;

export function displayHeroName(hero: Pick<HeroIdentity, 'id' | 'name'>) {
  return hero.id === '31001a' ? 'SP//dr' : hero.name;
}

// MarvelCDB uses "hero" for a single face and "hero_1", "hero_2", ... for multiple faces.
export function heroForms<T extends Form>(identities: readonly T[]) {
  return identities
    .filter(({ identityType }) => identityType.startsWith('hero'))
    .sort(
      (a, b) =>
        a.identityType.localeCompare(b.identityType, 'en', { numeric: true }) ||
        a.id.localeCompare(b.id)
    );
}

export function heroSearchKey(name: string) {
  return name.toLowerCase().replace(/[\s/-]+/g, '');
}

export function primaryHeroImage(
  identities: readonly Pick<HeroIdentity, 'identityType' | 'imageUrl'>[]
) {
  return (
    identities.find((form) => form.identityType === 'hero')?.imageUrl ??
    identities.find((form) => form.identityType === 'hero_1')?.imageUrl ??
    null
  );
}
