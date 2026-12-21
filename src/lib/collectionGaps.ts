import { countOwned } from '@/lib/cardPool';
import { ALL_PACKS, ALWAYS_OWNED_CODES } from '@/lib/packs';

export type GapCard = {
  id: string;
  name: string;
  packQuantities: Record<string, number>;
  quantity: number;
};

// Score one additional product at a time, not the sum of overlapping products.
export function collectionGaps(cards: GapCard[], owned: ReadonlySet<string>) {
  const gains = new Map<string, number>();
  const missing = cards.flatMap((card) => {
    const short = card.quantity - countOwned(card, owned);
    if (short <= 0) return [];
    for (const [code, copies] of Object.entries(card.packQuantities)) {
      if (owned.has(code) || ALWAYS_OWNED_CODES.has(code)) continue;
      gains.set(code, (gains.get(code) ?? 0) + Math.min(short, copies));
    }
    return [{ ...card, short }];
  });
  const packs = ALL_PACKS.flatMap(({ code, name }) => {
    const copies = gains.get(code);
    return copies ? [{ code, name, copies }] : [];
  }).sort((a, b) => b.copies - a.copies);
  return { missing, packs };
}
