import type { BuilderCard } from '@/lib/builder-data';

export type BuilderPool = {
  columns: (keyof BuilderCard)[];
  rows: BuilderCard[keyof BuilderCard][][];
};

// The catalog projection is uniform. Send field names once rather than repeating
// and HTML-escaping every key for every card in the hydrated island.
export function packPool(cards: BuilderCard[]): BuilderPool {
  const columns = Object.keys(cards[0] ?? {}) as (keyof BuilderCard)[];
  return { columns, rows: cards.map((card) => columns.map((key) => card[key])) };
}

export function unpackPool(pool: BuilderPool | BuilderCard[]): BuilderCard[] {
  if (Array.isArray(pool)) return pool;
  return pool.rows.map(
    (row) => Object.fromEntries(pool.columns.map((key, index) => [key, row[index]])) as BuilderCard
  );
}
