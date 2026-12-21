import { costBucket, formatCost, formatTraits, formatType } from '@/lib/cardFormatting';
import { printedIcons } from '@/lib/openingHand';
import { center, weights } from '@/lib/recommendationModel';

import type { BuilderCard } from '@/lib/builder-data';

const RESOURCE_ICONS = [
  'resourceEnergy',
  'resourceMental',
  'resourcePhysical',
  'resourceWild',
] as const;
export const ROLES = [
  'damage',
  'thwart',
  'defense',
  'economy',
  'draw',
  'minions',
  'support',
] as const;
const ROLE_LABELS: Record<Role, string> = {
  damage: 'damage',
  thwart: 'thwarting',
  defense: 'defense',
  economy: 'economy',
  draw: 'card draw',
  minions: 'minion effects',
  support: 'support',
};
export type Role = (typeof ROLES)[number];

// The catalog objects are immutable. Reuse their parsed features across every
// seat and candidate pair without retaining a previous builder's catalog.
const profiles = new WeakMap<BuilderCard, ReturnType<typeof parseCard>>();

/** Effect cues, not counts of every mention (e.g. taking damage is not an attack). */
export function cardRoles(card: BuilderCard): Record<Role, number> {
  return profile(card).roles;
}

function classify(card: BuilderCard): Record<Role, number> {
  const text = plainText(card);
  const traits = formatTraits(card.traits).map((trait) => trait.toLowerCase());
  const ally = card.type === 'ally';
  const attack =
    traits.includes('attack') ||
    /\(attack\)|\bdeal [^.]{0,35}\bdamage\b|\+\d+ atk\b|\bretaliate\b/.test(text);
  const thwart =
    traits.includes('thwart') ||
    /\(thwart\)|\b(?:remove|prevent) [^.]{0,40}\bthreat\b|\+\d+ thw\b|\bconfuse\b/.test(text);
  const defense =
    traits.includes('defense') ||
    /\(defense\)|\b(?:prevent|reduce) [^.]{0,40}\bdamage\b|\+\d+ def\b|\b(?:stun|tough|heal)\b/.test(
      text
    );
  const economy =
    card.type === 'resource' ||
    /\bgenerate\b[^.]{0,50}(?:\bresources?\b|\[(?:wild|energy|mental|physical)\])|\breduce [^.]{0,35}\bcost\b|\bcosts? \d+ less\b/.test(
      text
    );
  const draw =
    /\bdraw (?:a|an additional|\d+|x|that many) cards?\b|\badd [^.]{0,65}\bto your hand\b/.test(
      text
    );
  const support =
    card.type === 'support' ||
    /\b(?:ready|heal|give|choose) [^.]{0,30}\b(?:friendly|ally|allies|another player|another hero)\b|\beach player (?:may |can )?(?:draw|ready|heal)\b/.test(
      text
    );
  return {
    damage: attack ? 1 : ally ? Math.min(1, Math.max(0, card.attack ?? 0) / 2) : 0,
    thwart: thwart ? 1 : ally ? Math.min(1, Math.max(0, card.thwart ?? 0) / 2) : 0,
    defense: defense ? 1 : ally ? 0.4 : 0,
    economy: economy ? 1 : printedIcons(card) > 1 ? 0.75 : 0,
    draw: Number(draw),
    minions: Number(/\bminions?\b|\boverkill\b/.test(text)),
    support: Number(support),
  };
}

/** Shared by offline training and inference. Nothing here uses a card ID or product as a feature. */
export function createFitFeatures(cards: BuilderCard[], heroId: string) {
  const size = Math.max(1, cards.length);
  const traits = new Map<string, number>();
  const kit = new Set<string>();
  const references = new Set<string>();
  const counts = new Map<string, number>();
  const roles = { damage: 0, thwart: 0, defense: 0, economy: 0, draw: 0, minions: 0, support: 0 };
  for (const card of cards) {
    const scores = cardRoles(card);
    for (const role of ROLES) roles[role] += scores[role];
    for (const trait of profile(card).printed) {
      const key = trait.toLowerCase();
      traits.set(key, (traits.get(key) ?? 0) + 1);
      if (card.heroId === heroId) kit.add(key);
    }
    for (const key of profile(card).references) references.add(key);
    counts.set(card.type, (counts.get(card.type) ?? 0) + 1);
  }

  return (candidate: BuilderCard) => {
    const scores = cardRoles(candidate);
    const { printed, references: needs } = profile(candidate);
    const keys = printed.map((trait) => trait.toLowerCase());
    const shared = keys.findIndex((key) => kit.has(key));
    const common = keys.findIndex((key) => traits.has(key));
    const referenced = keys.findIndex((key) => references.has(key));
    const matching = needs.some((key) => traits.has(key));
    const icons = printedIcons(candidate);
    const cost = costBucket(candidate);
    const values = {
      ...scores,
      ally: Number(candidate.type === 'ally'),
      event: Number(candidate.type === 'event'),
      resource: Number(candidate.type === 'resource'),
      upgrade: Number(candidate.type === 'upgrade'),
      unique: Number(candidate.isUnique),
      cost: (cost ?? 0) / 4,
      multiIcon: Number(icons > 1),
      wild: Number(!!candidate.resourceWild),
      sharedKit: Number(shared >= 0),
      traitDensity: Math.min(1, Math.max(0, ...keys.map((key) => traits.get(key) ?? 0)) / 5),
      deckReferences: Number(referenced >= 0),
      matchesTrait: Number(matching),
      missingTrait: Number(needs.length > 0 && !matching),
      typeDensity: (counts.get(candidate.type) ?? 0) / size,
      roleDensity: ROLES.reduce((sum, role) => sum + scores[role] * roles[role], 0) / size,
    };
    return {
      values,
      shared: printed[shared],
      common: printed[common],
      referenced: printed[referenced],
    };
  };
}

/** Relative starter-list fit. The sigmoid bounds the margin; it is not a win probability. */
export function createRanker(cards: BuilderCard[], heroId: string) {
  const extract = createFitFeatures(cards, heroId);
  return (candidate: BuilderCard): { reasons: string[]; score: number } => {
    const { values, shared, common, referenced } = extract(candidate);
    let margin = -center;
    for (const key of Object.keys(values) as (keyof typeof values)[]) {
      margin += values[key] * weights[key];
    }
    const reasons: string[] = [];
    if (shared) reasons.push(`Shares ${shared} with the hero kit`);
    else if (common) reasons.push(`Shares ${common} with the deck`);
    if (referenced) reasons.push(`Deck text mentions ${referenced}`);
    if (values.matchesTrait) reasons.push('Mentions a trait in your deck');
    if (values.multiIcon) reasons.push(`${printedIcons(candidate)} printed resources`);
    if (values.missingTrait) reasons.push('No matching card trait in deck');
    const roles = ROLES.filter((role) => values[role] >= 0.5).map((role) => ROLE_LABELS[role]);
    if (roles.length) reasons.push(`Mechanics: ${roles.slice(0, 2).join(', ')}`);
    if (!reasons.length) {
      const price = candidate.cost === null ? '' : ` · cost ${formatCost(candidate.cost)}`;
      reasons.push(`${formatType(candidate.type)}${price}`);
    }
    return { score: 1 / (1 + Math.exp(-margin)), reasons: reasons.slice(0, 2) };
  };
}

function parseCard(card: BuilderCard) {
  const printed = formatTraits(card.traits);
  const references = traitReferences(card);
  return {
    printed,
    references,
    roles: classify(card),
    traits: new Set([...printed.map((trait) => trait.toLowerCase()), ...references]),
  };
}

function plainText(card: BuilderCard) {
  return (card.text ?? '')
    .replace(/<[^>]*>|\[\[|\]\]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function profile(card: BuilderCard) {
  const cached = profiles.get(card);
  if (cached) return cached;
  const parsed = parseCard(card);
  profiles.set(card, parsed);
  return parsed;
}

/** Weighted overlap favors matching jobs over identical aspect or printing. */
export function similarity(a: BuilderCard, b: BuilderCard): number {
  const left = cardRoles(a);
  const right = cardRoles(b);
  const { traits } = profile(a);
  const other = profile(b).traits;
  let overlap = 0;
  let total = 0;
  for (const role of ROLES) {
    overlap += 4 * Math.min(left[role], right[role]);
    total += 4 * Math.max(left[role], right[role]);
  }
  let shared = 0;
  for (const trait of traits) if (other.has(trait)) shared++;
  overlap += shared;
  total += traits.size + other.size - shared;
  for (const icon of RESOURCE_ICONS) {
    overlap += Math.min(a[icon] ?? 0, b[icon] ?? 0);
    total += Math.max(a[icon] ?? 0, b[icon] ?? 0);
  }
  if (a.type === b.type) overlap += 2;
  if (costBucket(a) === costBucket(b)) overlap++;
  return overlap / (total + 3);
}

function traitReferences(card: BuilderCard) {
  return Array.from((card.text ?? '').matchAll(/\[\[([^\]]+)\]\]/g), (match) =>
    match[1].trim().replace(/\.$/, '').toLowerCase()
  );
}
