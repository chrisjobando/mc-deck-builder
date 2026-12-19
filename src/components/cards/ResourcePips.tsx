import type { DeckCard } from '@/lib/db';

export type PrintedResources = Pick<
  DeckCard,
  'resourceEnergy' | 'resourceMental' | 'resourcePhysical' | 'resourceWild'
>;

const RESOURCES = [
  ['resourceEnergy', 'e', 'Energy'],
  ['resourceMental', 'm', 'Mental'],
  ['resourcePhysical', 'p', 'Physical'],
  ['resourceWild', 'w', 'Wild'],
] as const;

export default function ResourcePips({
  card,
  showLabels = false,
}: {
  card: PrintedResources;
  showLabels?: boolean;
}) {
  const resources = RESOURCES.filter(([key]) => card[key]);
  if (!resources.length) return showLabels ? 'No printed resources' : null;
  return resources.map(([key, glyph, label]) => (
    <span className="inline-flex items-center gap-1" key={key} title={label}>
      <span aria-hidden className="marvel-glyph">
        {glyph.repeat(card[key] ?? 0)}
      </span>
      <span className={showLabels ? undefined : 'sr-only'}>
        {card[key] !== 1 && `${card[key]} `}
        {label}
      </span>
    </span>
  ));
}
