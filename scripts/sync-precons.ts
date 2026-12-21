import { loadDeckCatalog } from '@/lib/builder-data';
import { prisma } from '@/lib/db';
import { parseMarvelDeck, resolveImport } from '@/lib/deckImport';
import { DeckInputError } from '@/lib/deckInput';
import { isSignatureCard } from '@/lib/deckRules';

import { fetchJson, MARVELCDB_BASE, MarvelCDBHttpError } from './marvelcdb';

// Published starter lists, keyed by the primary MarvelCDB hero code.
const STARTERS = {
  '01001a': 5,
  '01010a': 2,
  '01019a': 3,
  '01029a': 4,
  '01040a': 1,
  '03001a': 306,
  '04001a': 3483,
  '04031a': 3390,
  '05001a': 272,
  '06001a': 669,
  '08001a': 1126,
  '09001a': 1752,
  '10001a': 2465,
  '27001a': 38354,
  '27030a': 38353,
  '31001a': 38355,
  '34001a': 27024,
  '35001a': 27023,
  '40001a': 32974,
  '40037a': 32975,
  '41001a': 32976,
  '42001a': 32977,
  '45001a': 38351,
  '45030a': 38352,
};

async function syncPrecons() {
  const args = process.argv.slice(2);
  const filters = args.filter((arg) => arg !== '--dry-run');
  if (
    filters.length &&
    (filters.length !== 2 || filters[0] !== '--hero' || !Object.hasOwn(STARTERS, filters[1]))
  ) {
    throw new Error('Usage: pnpm db:sync-precons [--dry-run] [--hero <curated hero ID>]');
  }
  const selectedHero = filters[1];
  const dryRun = args.includes('--dry-run');
  const catalog = await loadDeckCatalog(selectedHero);
  const rows = [];
  let skipped = 0;
  for (const [heroId, sourceDecklistId] of Object.entries(STARTERS)) {
    if (selectedHero && heroId !== selectedHero) continue;
    const url = `${MARVELCDB_BASE}/api/public/decklist/${sourceDecklistId}`;
    try {
      const payload = await fetchJson<unknown>(url);
      const list = parseMarvelDeck(payload, sourceDecklistId);
      if (list.heroCardId !== heroId) throw new DeckInputError(`Expected hero ${heroId}.`);
      const kit = catalog.cards.filter((card) => card.heroId === heroId && isSignatureCard(card));
      const slots = new Map(list.entries.map(({ key, quantity }) => [key, quantity]));
      if (!kit.length || kit.some((card) => slots.get(card.id) !== card.quantity)) {
        throw new DeckInputError(
          `Starter list does not match the synced signature kit for ${heroId}.`
        );
      }
      const { data, validation } = resolveImport(list, {}, catalog);
      if (!validation.valid)
        throw new DeckInputError('Incomplete starter deck.', { errors: validation.errors });
      rows.push({ heroId, sourceDecklistId, aspects: data.aspects, cards: data.cards });
      console.log(`${data.name}: ${validation.totalCards} cards`);
    } catch (error) {
      if (error instanceof DeckInputError) {
        console.error(`Skipping ${sourceDecklistId}: ${error.message}`, error.details);
      } else if (
        dryRun &&
        error instanceof MarvelCDBHttpError &&
        (error.status === 404 || error.status === 410)
      ) {
        console.error(`Skipping missing starter ${sourceDecklistId} (${heroId}): ${error.message}`);
      } else {
        throw error;
      }
      skipped++;
    }
  }
  if (!dryRun) {
    await prisma.$transaction(
      rows.map((row) =>
        prisma.precon.upsert({
          where: { heroId: row.heroId },
          create: row,
          update: { ...row, syncedAt: new Date() },
        })
      )
    );
  }
  console.log(
    `${dryRun ? '[dry-run] Would sync' : 'Synced'} ${rows.length} starter ${rows.length === 1 ? 'deck' : 'decks'}; ${skipped} skipped.`
  );
  if (skipped) process.exitCode = 1;
}

try {
  await syncPrecons();
} finally {
  await prisma.$disconnect();
}
