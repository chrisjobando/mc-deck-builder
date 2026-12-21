import 'dotenv/config';

import crypto from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import postgres from 'postgres';

import { fetchJson, MARVELCDB_BASE } from './marvelcdb';

type ArtworkTable = 'deck_cards' | 'encounter_cards' | 'hero_identities';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is not set');

const sql = postgres(databaseUrl, { prepare: false, max: 1 });
const forceSync = process.argv.includes('--force');
const dryRun = process.argv.includes('--dry-run');
const imagesOnly = process.argv.includes('--images-only');

const packFilter = new Set<string>();
for (let i = 0; i < process.argv.length; i++) {
  if (process.argv[i] === '--pack') {
    if (!process.argv[i + 1]) {
      console.error('❌ --pack requires a value (e.g. --pack core)');
      process.exit(1);
    }
    packFilter.add(process.argv[i + 1]);
    i++;
  }
}

type Phase = 'heroes' | 'deck' | 'encounter';
const VALID_PHASES = new Set<Phase>(['heroes', 'deck', 'encounter']);
const onlyPhases = new Set<Phase>();
for (let i = 0; i < process.argv.length; i++) {
  if (process.argv[i] === '--only') {
    if (!process.argv[i + 1]) {
      console.error('❌ --only requires a value: heroes, deck, encounter');
      process.exit(1);
    }
    const val = process.argv[i + 1] as Phase;
    if (!VALID_PHASES.has(val)) {
      console.error(`❌ Unknown phase: "${val}". Valid: heroes, deck, encounter`);
      process.exit(1);
    }
    onlyPhases.add(val);
    i++;
  }
}

const runHeroes = onlyPhases.size === 0 || onlyPhases.has('heroes');
const runDeck = onlyPhases.size === 0 || onlyPhases.has('deck');
const runEncounter = onlyPhases.size === 0 || onlyPhases.has('encounter');

interface MarvelCDBCard {
  attack?: number;
  attack_cost?: number;
  base_threat?: number;
  base_threat_fixed?: boolean;
  base_threat_per_group?: boolean;
  base_threat_star?: boolean;
  boost?: number;
  card_set_code: string;
  card_set_name?: string;
  // For hero_special sub-sets, links back to the parent hero's card_set_code
  card_set_parent_code?: string;
  card_set_type_name_code: string;
  code: string;
  cost?: number;
  deck_limit?: number;
  defense?: number;
  faction_code: string;
  hand_size?: number;
  health?: number;
  health_per_hero?: boolean;
  imagesrc?: string;
  is_unique?: boolean;
  // Linked cards (e.g., alter_ego linked to hero)
  linked_card?: MarvelCDBCard;
  meta?: { multi_aspect?: boolean };
  name: string;
  pack_code: string;
  pack_name: string;
  permanent?: boolean;
  quantity?: number;
  recover?: number;
  resource_energy?: number;
  resource_mental?: number;
  resource_physical?: number;
  resource_wild?: number;
  // Encounter card fields
  scheme?: number;
  scheme_acceleration?: number;
  set_position?: number;
  text?: string;
  thwart?: number;
  thwart_cost?: number;
  traits?: string;
  type_code: string;
}

interface SyncStats {
  new: number;
  skipped: number;
  updated: number;
}

interface HashRow {
  data_hash: string | null;
  id: string;
}

interface MarvelCDBPack {
  available: string;
  code: string;
  id: number;
  known: number;
  name: string;
  position: number;
  total: number;
  url: string;
}

interface SyncedPackRow {
  code: string;
  data_hash: string;
}

interface HeroRow extends HashRow {
  card_set_code: string | null;
}

const HERO_TYPE = 'hero';
const ALTER_EGO_TYPE = 'alter_ego';
const DECK_CARD_TYPES = ['ally', 'event', 'support', 'upgrade', 'resource', 'player_side_scheme'];
const ENCOUNTER_CARD_TYPES = [
  'obligation',
  'minion',
  'treachery',
  'side_scheme',
  'attachment',
  'environment',
  'villain',
  'main_scheme',
];
const ENCOUNTER_SET_TYPES = ['hero', 'hero_special', 'villain', 'modular', 'scenario', 'campaign'];
const EXCLUDED_SET_TYPES = ['modular', 'villain', 'scenario', 'campaign'];
const HERO_SET_TYPES = new Set(['hero', 'hero_special']);

const FACTION_TO_ASPECT: Record<string, string> = {
  aggression: 'Aggression',
  justice: 'Justice',
  leadership: 'Leadership',
  protection: 'Protection',
  basic: 'Basic',
  pool: 'Pool',
};

async function applyImageOverrides(overrides: Record<ArtworkTable, Map<string, string>>) {
  if (dryRun) {
    console.log('[dry-run] Skipping image overrides');
    return;
  }
  let count = 0;
  for (const [table, urls] of Object.entries(overrides)) {
    const rows = [...urls];
    for (let i = 0; i < rows.length; i += 500) {
      const updated = await sql`
        UPDATE ${sql(table)} AS target SET image_url = art.url
        FROM (VALUES ${sql(rows.slice(i, i + 500))}) AS art(id, url)
        WHERE target.id = art.id AND target.image_url IS DISTINCT FROM art.url
      `;
      count += updated.count;
    }
  }
  console.log(`✓ Updated ${count} differing Hall of Heroes image URL(s)`);
}

function computeHash(obj: unknown): string {
  return crypto.createHash('md5').update(JSON.stringify(obj)).digest('hex');
}

function deckHeroSet(card: MarvelCDBCard) {
  // Spider-Woman's signature events have aspect factions but still belong to her kit.
  return card.faction_code === 'hero' || HERO_SET_TYPES.has(card.card_set_type_name_code)
    ? (card.card_set_parent_code ?? card.card_set_code)
    : null;
}

function imageUrl(source: string | null) {
  if (!source) return null;
  return source.startsWith('/') ? MARVELCDB_BASE + source : source;
}

async function loadHashes(table: ArtworkTable, ids: string[]) {
  if (!ids.length) return new Map<string, string | null>();
  const rows = await sql<HashRow[]>`
    SELECT id, data_hash FROM ${sql(table)} WHERE id = ANY(${ids}::text[])
  `;
  return new Map(rows.map((row) => [row.id, row.data_hash]));
}

function loadImageOverrides() {
  const overrides: Record<ArtworkTable, Map<string, string>> = {
    deck_cards: new Map(),
    encounter_cards: new Map(),
    hero_identities: new Map(),
  };
  const path = join(__dirname, 'hallofheroes-image-urls.txt');
  if (!existsSync(path)) return overrides;
  for (const line of readFileSync(path, 'utf-8').split('\n')) {
    const [table, id, , , , image] = line.split(' | ');
    const url = image?.trim();
    if (!id || !url) continue;
    // As with sequential updates, the last override for a printing wins.
    if (table === 'hero_identity') overrides.hero_identities.set(id, url);
    if (table === 'deck_card') overrides.deck_cards.set(id, url);
    if (table === 'encounter_card') overrides.encounter_cards.set(id, url);
  }
  return overrides;
}

async function syncCards(): Promise<void> {
  console.log('🚀 Starting MarvelCDB sync...\n');
  if (forceSync) console.log('⚠️  Force sync enabled — all cards will be updated\n');
  if (dryRun) console.log('🔍 Dry-run mode — no database writes will occur\n');
  if (packFilter.size) console.log(`📌 Additional packs to revisit: ${[...packFilter].join(', ')}`);
  const fullSync = runHeroes && runDeck && runEncounter;
  console.log(`🔎 Phases: ${[...(onlyPhases.size ? onlyPhases : VALID_PHASES)].join(', ')}`);
  if (!fullSync) console.log('Partial sync — whole-pack hashes will not be updated.');

  const [apiPacks, existingSyncedPacks] = await Promise.all([
    fetchJson<MarvelCDBPack[]>(`${MARVELCDB_BASE}/api/public/packs/`),
    sql<SyncedPackRow[]>`SELECT code, data_hash FROM synced_packs`,
  ]);
  console.log(`📚 Found ${apiPacks.length} packs in API`);
  const syncedPackMap = new Map(existingSyncedPacks.map((p) => [p.code, p.data_hash]));
  console.log(`  ${syncedPackMap.size} packs already synced\n`);

  if (packFilter.size > 0) {
    const apiPackCodes = new Set(apiPacks.map((p) => p.code));
    for (const code of packFilter) {
      if (!apiPackCodes.has(code)) {
        throw new Error(`Unknown pack code: "${code}". Run without --pack to see available packs.`);
      }
    }
  }

  // Determine which packs need syncing; cache hash for reuse when writing synced_packs
  const packHashMap = new Map<string, string>();
  const packsToSync: MarvelCDBPack[] = [];
  const changes: string[] = [];
  for (const pack of apiPacks) {
    const packHash = computeHash({
      name: pack.name,
      position: pack.position,
      available: pack.available,
      known: pack.known,
      total: pack.total,
    });
    packHashMap.set(pack.code, packHash);
    const existingHash = syncedPackMap.get(pack.code);
    if (existingHash !== packHash) changes.push(pack.code);
    if (forceSync || packFilter.has(pack.code) || existingHash !== packHash) {
      packsToSync.push(pack);
    }
  }

  if (packsToSync.length === 0) {
    console.log('✅ All packs up to date, nothing to sync!');
    return;
  }

  console.log(`New or changed packs: ${changes.join(', ') || 'none'}`);
  console.log(
    `📦 ${packsToSync.length} pack(s) to sync: ${packsToSync.map((p) => p.code).join(', ')}\n`
  );

  const allCards: MarvelCDBCard[] = [];
  for (const [i, pack] of packsToSync.entries()) {
    const packCards = await fetchJson<MarvelCDBCard[]>(
      `${MARVELCDB_BASE}/api/public/cards/${pack.code}`
    );
    // SP//dr's hero flips to a support. Its alter-ego is a separate hidden card, not that back.
    if (
      pack.code === 'spdr' &&
      !packCards.some((card) => card.code === '31002a' || card.linked_card?.code === '31002a')
    ) {
      const pilot = await fetchJson<MarvelCDBCard>(`${MARVELCDB_BASE}/api/public/card/31002a`);
      if (
        pilot.code !== '31002a' ||
        pilot.card_set_code !== 'spdr' ||
        pilot.type_code !== ALTER_EGO_TYPE ||
        pilot.linked_card?.code !== '31002b'
      ) {
        throw new Error('Expected Peni Parker and her SP//dr upgrade from MarvelCDB.');
      }
      packCards.push(pilot);
    }
    // Extract linked_card objects (e.g., alter_ego cards nested inside hero cards)
    for (const card of packCards) {
      allCards.push(card);
      if (card.linked_card) {
        // Copy pack info to linked card since it may be missing
        const linkedCard = {
          ...card.linked_card,
          pack_code: card.pack_code,
          pack_name: card.pack_name,
        };
        allCards.push(linkedCard);
      }
    }
    process.stdout.write(
      `\r  Fetched ${allCards.length} cards from ${i + 1}/${packsToSync.length} packs`
    );
  }
  console.log(`\n📦 Fetched ${allCards.length} total cards from packs to sync\n`);

  const heroCards = allCards.filter((c) => c.type_code === HERO_TYPE);
  const alterEgoCards = allCards.filter((c) => c.type_code === ALTER_EGO_TYPE);

  const deckCards = allCards.filter((c) => {
    if (c.faction_code !== 'hero' && !(c.faction_code in FACTION_TO_ASPECT)) return false;
    if (DECK_CARD_TYPES.includes(c.type_code))
      return !EXCLUDED_SET_TYPES.includes(c.card_set_type_name_code);
    // attachment/obligation types in hero_special sets are player cards (e.g. Hercules Labor Deck)
    return (
      c.faction_code === 'hero' &&
      c.card_set_type_name_code === 'hero_special' &&
      (c.type_code === 'attachment' || c.type_code === 'obligation')
    );
  });

  // Exclude hero-faction cards — they belong in deck_cards, not encounter_cards
  const allEncounterCards = allCards.filter(
    (c) =>
      ENCOUNTER_CARD_TYPES.includes(c.type_code) &&
      ENCOUNTER_SET_TYPES.includes(c.card_set_type_name_code) &&
      c.faction_code !== 'hero'
  );

  console.log(`🦸 Found ${heroCards.length} hero cards`);
  console.log(`🎭 Found ${alterEgoCards.length} alter ego cards`);
  console.log(`🃏 Found ${deckCards.length} deck-building cards`);
  console.log(`⚔️  Found ${allEncounterCards.length} encounter cards\n`);

  const modularIds = runDeck
    ? allCards
        .filter(
          (c) =>
            DECK_CARD_TYPES.includes(c.type_code) &&
            EXCLUDED_SET_TYPES.includes(c.card_set_type_name_code)
        )
        .map((c) => c.code)
    : [];
  const overrides = loadImageOverrides();
  const heroIds = runHeroes ? heroCards.map((c) => c.code) : [];
  // Partial runs still need existing parents, including hero_special sets in other packs.
  const heroSets = new Set<string>();
  if (runDeck) {
    for (const card of deckCards) {
      const setCode = deckHeroSet(card);
      if (setCode) heroSets.add(setCode);
    }
  }
  if (runEncounter) {
    for (const card of allEncounterCards) {
      if (HERO_SET_TYPES.has(card.card_set_type_name_code)) heroSets.add(card.card_set_code);
    }
  }
  const existingHeroRows =
    heroIds.length || heroSets.size
      ? await sql<HeroRow[]>`
          SELECT id, data_hash, card_set_code FROM hero_cards
          WHERE id = ANY(${heroIds}::text[]) OR card_set_code = ANY(${[...heroSets]}::text[])
        `
      : [];
  const heroHashMap = new Map(existingHeroRows.map((c) => [c.id, c.data_hash]));
  const dbHeroSetCodeMap = new Map<string, string>();
  for (const row of existingHeroRows) {
    if (row.card_set_code) dbHeroSetCodeMap.set(row.card_set_code, row.id);
  }
  const identityHashMap = await loadHashes(
    'hero_identities',
    runHeroes ? [...heroIds, ...alterEgoCards.map((c) => c.code)] : []
  );
  const deckHashMap = await loadHashes(
    'deck_cards',
    runDeck ? [...deckCards.map((c) => c.code), ...(dryRun ? modularIds : [])] : []
  );
  const encounterHashMap = await loadHashes(
    'encounter_cards',
    runEncounter ? allEncounterCards.map((c) => c.code) : []
  );

  const heroSetMap = new Map<string, MarvelCDBCard[]>();
  for (const card of heroCards) {
    const setCode = card.card_set_code;
    if (!heroSetMap.has(setCode)) heroSetMap.set(setCode, []);
    heroSetMap.get(setCode)!.push(card);
  }

  const validHeroSets = new Set<string>();
  for (const card of heroCards) {
    const hasAlterEgo = alterEgoCards.some((ae) => ae.card_set_code === card.card_set_code);
    if (hasAlterEgo) validHeroSets.add(card.card_set_code);
  }

  // Sync hero cards + identities
  if (runHeroes) {
    console.log('Syncing hero cards...');
    const heroStats: SyncStats = { new: 0, updated: 0, skipped: 0 };
    for (const card of heroCards) {
      if (!validHeroSets.has(card.card_set_code)) continue;

      const heroesInSet = heroSetMap.get(card.card_set_code) ?? [];
      const isPrimary = heroesInSet[0]?.code === card.code;
      if (!isPrimary) continue;

      // MarvelCDB doesn't reliably return meta.multi_aspect; hardcode known heroes
      // Spider-Woman uses 2 aspects; Adam Warlock uses all 4 (flagged here, handled in builder)
      const MULTI_ASPECT_HERO_IDS = new Set(['04031a', '21031a']); // Spider-Woman, Adam Warlock
      const isMultiAspect = card.meta?.multi_aspect ?? MULTI_ASPECT_HERO_IDS.has(card.code);

      const hashData = {
        name: card.name,
        health: card.health ?? 10,
        isMultiAspect,
        cardSetCode: card.card_set_code,
        packCode: card.pack_code,
        packName: card.pack_name,
      };
      const dataHash = computeHash(hashData);

      // Always populate maps from current API data before the hash skip check,
      // so deck/encounter card lookups work even when the hero record is unchanged.
      dbHeroSetCodeMap.set(card.card_set_code, card.code);

      const existingHash = heroHashMap.get(card.code);
      if (!forceSync && existingHash === dataHash) {
        heroStats.skipped++;
        continue;
      }

      if (!dryRun)
        await sql`
      INSERT INTO hero_cards (
        id, name, health, is_multi_aspect, card_set_code, pack_code, pack_name, data_hash, synced_at
      ) VALUES (
        ${card.code},
        ${card.name},
        ${card.health ?? 10},
        ${isMultiAspect},
        ${card.card_set_code},
        ${card.pack_code},
        ${card.pack_name},
        ${dataHash},
        NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        health = EXCLUDED.health,
        is_multi_aspect = EXCLUDED.is_multi_aspect,
        card_set_code = EXCLUDED.card_set_code,
        pack_code = EXCLUDED.pack_code,
        pack_name = EXCLUDED.pack_name,
        data_hash = EXCLUDED.data_hash,
        synced_at = NOW()
    `;
      if (heroHashMap.has(card.code)) heroStats.updated++;
      else heroStats.new++;
    }
    console.log(
      `✓ Heroes: ${heroStats.new} new, ${heroStats.updated} updated, ${heroStats.skipped} skipped\n`
    );

    // Sync hero identities
    console.log('Syncing hero identities...');
    const identityStats: SyncStats = { new: 0, updated: 0, skipped: 0 };

    async function syncIdentity(
      card: MarvelCDBCard,
      primaryHeroId: string,
      identityType: string
    ): Promise<void> {
      const hashData = {
        heroId: primaryHeroId,
        identityType,
        name: card.name,
        attack: card.attack ?? null,
        defense: card.defense ?? null,
        handSize: card.hand_size ?? null,
        imageUrl: overrides.hero_identities.get(card.code) ?? card.imagesrc ?? null,
        recover: card.recover ?? null,
        text: card.text ?? null,
        thwart: card.thwart ?? null,
        traits: card.traits ?? null,
      };
      const dataHash = computeHash(hashData);

      const existingHash = identityHashMap.get(card.code);
      if (!forceSync && existingHash === dataHash) {
        identityStats.skipped++;
        return;
      }

      if (!dryRun)
        await sql`
      INSERT INTO hero_identities (
        id, hero_id, identity_type, name, attack, defense, hand_size,
        image_url, recover, text, thwart, traits, data_hash
      ) VALUES (
        ${card.code},
        ${primaryHeroId},
        ${identityType},
        ${card.name},
        ${card.attack ?? null},
        ${card.defense ?? null},
        ${card.hand_size ?? null},
        ${imageUrl(hashData.imageUrl)},
        ${card.recover ?? null},
        ${card.text ?? null},
        ${card.thwart ?? null},
        ${card.traits ?? null},
        ${dataHash}
      )
      ON CONFLICT (id) DO UPDATE SET
        hero_id = EXCLUDED.hero_id,
        identity_type = EXCLUDED.identity_type,
        name = EXCLUDED.name,
        attack = EXCLUDED.attack,
        defense = EXCLUDED.defense,
        hand_size = EXCLUDED.hand_size,
        image_url = EXCLUDED.image_url,
        recover = EXCLUDED.recover,
        text = EXCLUDED.text,
        thwart = EXCLUDED.thwart,
        traits = EXCLUDED.traits,
        data_hash = EXCLUDED.data_hash
    `;
      if (identityHashMap.has(card.code)) identityStats.updated++;
      else identityStats.new++;
    }

    for (const card of heroCards) {
      if (!validHeroSets.has(card.card_set_code)) continue;

      const heroesInSet = heroSetMap.get(card.card_set_code) ?? [];
      const primaryHeroId = heroesInSet[0]?.code;
      if (!primaryHeroId) continue;

      let identityType = 'hero';
      if (heroesInSet.length > 1) {
        const index = heroesInSet.findIndex((h) => h.code === card.code);
        identityType = `hero_${index + 1}`;
      }

      await syncIdentity(card, primaryHeroId, identityType);
    }

    for (const card of alterEgoCards) {
      const heroesInSet = heroSetMap.get(card.card_set_code) ?? [];
      const primaryHeroId = heroesInSet[0]?.code;

      if (!primaryHeroId) {
        console.log(`  ⚠ No hero found for alter_ego: ${card.name}`);
        continue;
      }

      await syncIdentity(card, primaryHeroId, 'alter_ego');
    }
    console.log(
      `✓ Identities: ${identityStats.new} new, ${identityStats.updated} updated, ${identityStats.skipped} skipped\n`
    );
  } else {
    console.log('⏭  Skipping heroes + identities (--only filter)\n');
  }

  // Sync deck cards
  if (runDeck) {
    console.log('Syncing deck cards...');
    const deckStats: SyncStats = { new: 0, updated: 0, skipped: 0 };
    for (const card of deckCards) {
      const aspect = FACTION_TO_ASPECT[card.faction_code] ?? null;

      const setCode = deckHeroSet(card);
      const heroId = setCode ? (dbHeroSetCodeMap.get(setCode) ?? null) : null;

      // Resources have no cost concept (null); all other playable types default to 0 when the API omits the field
      const cost = card.type_code === 'resource' ? (card.cost ?? null) : (card.cost ?? 0);

      const setType =
        setCode === null
          ? null
          : card.card_set_type_name_code === 'hero_special'
            ? (card.card_set_name ?? 'hero_special')
            : card.card_set_type_name_code;

      const threat =
        card.type_code === 'player_side_scheme'
          ? {
              baseThreat: card.base_threat ?? null,
              baseThreatFixed: card.base_threat_fixed ?? false,
              baseThreatStar: card.base_threat_star ?? false,
            }
          : null;
      const hashData = {
        name: card.name,
        aspect,
        attack: card.attack ?? null,
        attackCost: card.attack_cost ?? null,
        ...threat,
        cost,
        deckLimit: card.deck_limit ?? 3,
        health: card.health ?? null,
        heroId,
        imageUrl: overrides.deck_cards.get(card.code) ?? card.imagesrc ?? null,
        isPermanent: card.permanent ?? false,
        isUnique: card.is_unique ?? false,
        packCode: card.pack_code,
        packName: card.pack_name,
        quantity: card.quantity ?? 1,
        resourceEnergy: card.resource_energy ?? null,
        resourceMental: card.resource_mental ?? null,
        resourcePhysical: card.resource_physical ?? null,
        resourceWild: card.resource_wild ?? null,
        setType,
        setPosition: card.set_position ?? null,
        text: card.text ?? null,
        thwart: card.thwart ?? null,
        thwartCost: card.thwart_cost ?? null,
        traits: card.traits ?? null,
        type: card.type_code,
      };
      const dataHash = computeHash(hashData);

      const existingHash = deckHashMap.get(card.code);
      if (!forceSync && existingHash === dataHash) {
        deckStats.skipped++;
        continue;
      }

      if (!dryRun)
        await sql`
      INSERT INTO deck_cards (
        id, name, aspect, attack, attack_consequential, base_threat, base_threat_fixed, base_threat_star, cost, deck_limit,
        health, hero_id, image_url, is_permanent, is_unique, pack_code, pack_name, quantity,
        resource_energy, resource_mental, resource_physical, resource_wild,
        set_type, set_position, data_hash, synced_at, text, thwart, thwart_consequential, traits, type
      ) VALUES (
        ${card.code},
        ${card.name},
        ${aspect},
        ${card.attack ?? null},
        ${card.attack_cost ?? null},
        ${threat?.baseThreat ?? null},
        ${threat?.baseThreatFixed ?? false},
        ${threat?.baseThreatStar ?? false},
        ${cost},
        ${card.deck_limit ?? 3},
        ${card.health ?? null},
        ${heroId},
        ${imageUrl(hashData.imageUrl)},
        ${card.permanent ?? false},
        ${card.is_unique ?? false},
        ${card.pack_code},
        ${card.pack_name},
        ${card.quantity ?? 1},
        ${card.resource_energy ?? null},
        ${card.resource_mental ?? null},
        ${card.resource_physical ?? null},
        ${card.resource_wild ?? null},
        ${setType},
        ${card.set_position ?? null},
        ${dataHash},
        NOW(),
        ${card.text ?? null},
        ${card.thwart ?? null},
        ${card.thwart_cost ?? null},
        ${card.traits ?? null},
        ${card.type_code}
      )
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        aspect = EXCLUDED.aspect,
        attack = EXCLUDED.attack,
        attack_consequential = EXCLUDED.attack_consequential,
        base_threat = EXCLUDED.base_threat,
        base_threat_fixed = EXCLUDED.base_threat_fixed,
        base_threat_star = EXCLUDED.base_threat_star,
        cost = EXCLUDED.cost,
        deck_limit = EXCLUDED.deck_limit,
        health = EXCLUDED.health,
        hero_id = EXCLUDED.hero_id,
        image_url = EXCLUDED.image_url,
        is_permanent = EXCLUDED.is_permanent,
        is_unique = EXCLUDED.is_unique,
        pack_code = EXCLUDED.pack_code,
        pack_name = EXCLUDED.pack_name,
        quantity = EXCLUDED.quantity,
        resource_energy = EXCLUDED.resource_energy,
        resource_mental = EXCLUDED.resource_mental,
        resource_physical = EXCLUDED.resource_physical,
        resource_wild = EXCLUDED.resource_wild,
        set_type = EXCLUDED.set_type,
        set_position = EXCLUDED.set_position,
        data_hash = EXCLUDED.data_hash,
        synced_at = NOW(),
        text = EXCLUDED.text,
        thwart = EXCLUDED.thwart,
        thwart_consequential = EXCLUDED.thwart_consequential,
        traits = EXCLUDED.traits,
        type = EXCLUDED.type
    `;
      if (deckHashMap.has(card.code)) deckStats.updated++;
      else deckStats.new++;

      const processed = deckStats.new + deckStats.updated + deckStats.skipped;
      if (processed % 100 === 0) process.stdout.write(`\r  ${processed}/${deckCards.length}`);
    }
    console.log(
      `\r✓ Deck cards: ${deckStats.new} new, ${deckStats.updated} updated, ${deckStats.skipped} skipped\n`
    );

    // Remove modular/scenario cards that may have been previously synced
    console.log('Cleaning up non-deckbuilding cards...');
    if (modularIds.length > 0) {
      if (dryRun) {
        const existingIds = new Set(modularIds.filter((id) => deckHashMap.has(id)));
        console.log(`[dry-run] Would remove ${existingIds.size} modular/encounter cards\n`);
      } else {
        const deleted =
          await sql`DELETE FROM deck_cards WHERE id = ANY(${modularIds}) RETURNING id`;
        if (deleted.length > 0)
          console.log(`🗑️  Removed ${deleted.length} modular/encounter cards\n`);
        else console.log(`✓ No modular cards to remove\n`);
      }
    }
  } else {
    console.log('⏭  Skipping deck cards (--only filter)\n');
  }

  // Sync encounter cards (obligation, nemesis, villain, modular, scenario)
  if (runEncounter) {
    console.log('Syncing encounter cards...');
    const encounterStats: SyncStats = { new: 0, updated: 0, skipped: 0 };
    for (const card of allEncounterCards) {
      let heroId: string | null = null;
      if (HERO_SET_TYPES.has(card.card_set_type_name_code)) {
        heroId = dbHeroSetCodeMap.get(card.card_set_code) ?? null;
      }

      const hashData = {
        name: card.name,
        type: card.type_code,
        set_code: card.card_set_code,
        set_name: card.card_set_name ?? null,
        set_type: card.card_set_type_name_code,
        text: card.text ?? null,
        traits: card.traits ?? null,
        hero_id: heroId,
        attack: card.attack ?? null,
        health: card.health ?? null,
        scheme: card.scheme ?? null,
        base_threat: card.base_threat ?? null,
        base_threat_fixed: card.base_threat_fixed ?? false,
        base_threat_per_group: card.base_threat_per_group ?? false,
        is_health_per_hero: card.health_per_hero ?? false,
        scheme_acceleration: card.scheme_acceleration ?? null,
        boost: card.boost ?? null,
        image_url: overrides.encounter_cards.get(card.code) ?? imageUrl(card.imagesrc ?? null),
        pack_code: card.pack_code,
        pack_name: card.pack_name,
        quantity: card.quantity ?? 1,
        set_position: card.set_position ?? null,
      };
      const dataHash = computeHash(hashData);

      const existingHash = encounterHashMap.get(card.code);
      if (!forceSync && existingHash === dataHash) {
        encounterStats.skipped++;
        continue;
      }

      if (!dryRun)
        await sql`
      INSERT INTO encounter_cards ${sql({ id: card.code, ...hashData, data_hash: dataHash })}
      ON CONFLICT (id) DO UPDATE SET
        hero_id = EXCLUDED.hero_id,
        set_code = EXCLUDED.set_code,
        set_name = EXCLUDED.set_name,
        set_type = EXCLUDED.set_type,
        name = EXCLUDED.name,
        type = EXCLUDED.type,
        text = EXCLUDED.text,
        traits = EXCLUDED.traits,
        attack = EXCLUDED.attack,
        health = EXCLUDED.health,
        scheme = EXCLUDED.scheme,
        base_threat = EXCLUDED.base_threat,
        base_threat_fixed = EXCLUDED.base_threat_fixed,
        base_threat_per_group = EXCLUDED.base_threat_per_group,
        is_health_per_hero = EXCLUDED.is_health_per_hero,
        scheme_acceleration = EXCLUDED.scheme_acceleration,
        boost = EXCLUDED.boost,
        image_url = EXCLUDED.image_url,
        pack_code = EXCLUDED.pack_code,
        pack_name = EXCLUDED.pack_name,
        quantity = EXCLUDED.quantity,
        set_position = EXCLUDED.set_position,
        data_hash = EXCLUDED.data_hash,
        synced_at = NOW()
    `;
      if (encounterHashMap.has(card.code)) encounterStats.updated++;
      else encounterStats.new++;

      const processed = encounterStats.new + encounterStats.updated + encounterStats.skipped;
      if (processed % 100 === 0)
        process.stdout.write(`\r  ${processed}/${allEncounterCards.length}`);
    }
    console.log(
      `\r✓ Encounter cards: ${encounterStats.new} new, ${encounterStats.updated} updated, ${encounterStats.skipped} skipped\n`
    );
  } else {
    console.log('⏭  Skipping encounter cards (--only filter)\n');
  }

  await applyImageOverrides(overrides);
  if (!fullSync) return;

  console.log('Updating synced packs table...');
  for (const pack of packsToSync) {
    const packHash = packHashMap.get(pack.code)!;
    if (!dryRun)
      await sql`
      INSERT INTO synced_packs (code, name, position, available, known, total, data_hash, synced_at)
      VALUES (${pack.code}, ${pack.name}, ${pack.position}, ${pack.available}, ${pack.known}, ${pack.total}, ${packHash}, NOW())
      ON CONFLICT (code) DO UPDATE SET
        name = EXCLUDED.name,
        position = EXCLUDED.position,
        available = EXCLUDED.available,
        known = EXCLUDED.known,
        total = EXCLUDED.total,
        data_hash = EXCLUDED.data_hash,
        synced_at = NOW()
    `;
  }
  if (dryRun)
    console.log(`[dry-run] Would update ${packsToSync.length} pack(s) in synced_packs table\n`);
  else console.log(`✓ Updated ${packsToSync.length} pack(s) in synced_packs table\n`);
}

try {
  if (imagesOnly) await applyImageOverrides(loadImageOverrides());
  else await syncCards();
  console.log('\n✅ Sync complete!');
} catch (error) {
  console.error(
    imagesOnly ? '❌ Failed to apply image overrides:' : '❌ Sync failed:',
    error instanceof Error ? error.message : error
  );
  process.exitCode = 1;
} finally {
  await sql.end();
}
