export const COST_BUCKETS = [0, 1, 2, 3, 4] as const;
const G = (char: string) => `<span class="marvel-glyph">${char}</span>`;

type PricedCard = { cost: number | null; type: string };

export function cappedCost({ cost, type }: PricedCard, ceiling: number) {
  if (cost === null || cost < 0 || type === 'resource') return null;
  return Math.min(cost, ceiling);
}

export function costBucket(card: PricedCard) {
  return cappedCost(card, COST_BUCKETS[COST_BUCKETS.length - 1]);
}

/**
 * Resolve the aspect label to display for a card. Hero-specific cards
 * (`heroId` set) have a null `aspect` in the data (MarvelCDB faction `hero`),
 * so they surface as the dedicated "Hero" pill rather than defaulting to Basic.
 */
export function displayAspect(card: { aspect?: string | null; heroId?: string | null }): string {
  if (card.heroId) return 'Hero';
  return card.aspect ?? 'Basic';
}

export function formatCardText(text: string): string {
  return text
    .replace(/\[\[([^\]]+)\]\]/g, '<strong class="uppercase">$1</strong>')
    .replace(/\[energy\]/g, G('e'))
    .replace(/\[mental\]/g, G('m'))
    .replace(/\[physical\]/g, G('p'))
    .replace(/\[wild\]/g, G('w'))
    .replace(/\[star\]/g, G('S'))
    .replace(/\[unique\]/g, G('U'))
    .replace(/\[acceleration\]/g, G('A'))
    .replace(/\[crisis\]/g, G('C'))
    .replace(/\[hazard\]/g, G('H'))
    .replace(/\[per_hero\]/g, G('P'))
    .replace(/→/g, G('E'))
    .replace(/\n/g, '<br>');
}

export function formatCost(cost: number | null) {
  return cost === -1 ? 'X' : cost;
}

export function formatTraits(traits: string | null | undefined): string[] {
  if (!traits) return [];
  return traits
    .split('. ')
    .map((t) => t.replace(/\.$/, '').trim())
    .filter(Boolean);
}

export function formatType(t: string): string {
  return t.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
