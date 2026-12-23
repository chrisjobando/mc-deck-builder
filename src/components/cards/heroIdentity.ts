import type { HeroCard, HeroIdentity } from '@/lib/db';

export type Identity = Pick<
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

const MODE_LABEL_OVERRIDES: Record<string, string[]> = {
  'ant-man': ['Tiny', 'Giant'],
  wasp: ['Tiny', 'Giant'],
};

export function formatIdentityType(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function isHeroSide(identityType: string) {
  return identityType.startsWith('hero');
}

export function modeLabel(heroName: string, index: number, forms: { name: string }[]) {
  const override = MODE_LABEL_OVERRIDES[heroName.toLowerCase()]?.[index];
  if (override) return override;
  return new Set(forms.map((form) => form.name)).size === forms.length
    ? forms[index].name
    : `Version ${index + 1}`;
}

export function statsFor(identity: Identity, health: HeroCard['health']) {
  const stats = [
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
  return stats.filter(({ value }) => value != null);
}
