import type { Draft } from '@/components/builder/useDeckBuilder';
import type { PickChange } from '@/lib/changePick';

export function needsPickConfirmation(
  draft: Pick<Draft, 'cards' | 'sideboard'>,
  heroId: string,
  preview: PickChange
) {
  if (preview.heroCardId !== heroId) return true;
  return (['cards', 'sideboard'] as const).some((pile) => {
    const kept = new Map(preview[pile].map((entry) => [entry.cardId, entry.quantity]));
    return draft[pile].some((entry) => entry.quantity > (kept.get(entry.cardId) ?? 0));
  });
}
