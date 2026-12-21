import 'dotenv/config';

import { writeFileSync } from 'node:fs';

import postgres from 'postgres';
import { tsImport } from 'tsx/esm/api';

const { groupPrintings } = await tsImport('../src/lib/cardPool.ts', import.meta.url);
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is not set');

const sql = postgres(databaseUrl, { prepare: false, max: 1, transform: postgres.camel });

try {
  // Fetch all deck cards with fields needed for dedup key
  const deckCards = await sql`
    SELECT
      dc.id,
      dc.name,
      dc.text,
      dc.hero_id,
      dc.type,
      dc.set_type,
      dc.quantity,
      dc.pack_name,
      dc.pack_code,
      dc.set_position,
      dc.image_url,
      dc.resource_energy,
      dc.resource_mental,
      dc.resource_physical,
      dc.resource_wild,
      hc.name as hero_name
    FROM deck_cards dc
    LEFT JOIN hero_cards hc ON dc.hero_id = hc.id
    ORDER BY hc.name NULLS LAST, dc.set_position NULLS LAST, dc.name
  `;

  const byId = new Map(deckCards.map((card) => [card.id, card]));
  const missing = groupPrintings(deckCards).flatMap((card) =>
    card.imageUrl ? [] : card.allIds.map((id) => byId.get(id))
  );

  // Hero identities missing images (no dedup — each identity is unique)
  const identities = await sql`
    SELECT hi.id, hc.name as hero_name, hi.identity_type, hi.name, hi.image_url
    FROM hero_identities hi
    JOIN hero_cards hc ON hi.hero_id = hc.id
    WHERE hi.image_url IS NULL
    ORDER BY hc.name, hi.identity_type
  `;

  const lines = [
    `# Deck cards with no image in any printing (${missing.length} rows)`,
    '# Format: table | id | hero | subtype | name | pack | set_position',
    '',
    ...missing.map(
      (c) =>
        `deck_card | ${c.id} | ${c.heroName ?? 'Basic'} | ${c.type} | ${c.name} | ${c.packName ?? ''} | ${c.setPosition ?? ''}`
    ),
    '',
    `# Hero identities missing images (${identities.length})`,
    '# Format: table | id | hero | subtype | name',
    '',
    ...identities.map(
      (i) => `hero_identity | ${i.id} | ${i.heroName} | ${i.identityType} | ${i.name}`
    ),
  ];

  const outPath = './scripts/missing-images.txt';
  writeFileSync(outPath, lines.join('\n'));
  console.log(
    `Wrote ${missing.length} deck card rows and ${identities.length} identities to ${outPath}`
  );
} finally {
  await sql.end();
}
