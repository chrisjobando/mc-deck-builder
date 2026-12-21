# MC Deckbuilder

Marvel Champions deck builder: Astro SSR on Vercel, React islands, Tailwind v4 and Prisma on Supabase Postgres. Check `src/pages` for actual routes; some APIs lack a UI.

## Development and checks

- Follow `package.json` for Node compatibility. Run `pnpm install --frozen-lockfile` then `pnpm exec prisma generate`. Use `.env.example` for local setup; never print or commit secrets.
- `pnpm dev` serves `http://localhost:4321`. Check `/browse` and `/heroes` with `DATABASE_URL` configured.
- Run `pnpm lint`, `pnpm exec tsc --noEmit` and `pnpm format:check`. Prefer targeted fixes over repo-wide formatting. `pnpm test` runs Vitest (`src/**/*.test.ts`) and the separate Node auth suite. Test auth alone without credentials via `pnpm exec tsx --test scripts/auth.test.ts`.
- `pnpm build` generates Prisma Client and builds for Vercel. For Windows symlink errors, retry in a clean copy with `pnpm install --frozen-lockfile --config.node-linker=hoisted`.

## Source conventions

- In `src/`, import via `@/`. Put value imports first, then a blank line and separate `import type` statements. No inline type markers. Sort by source in ASCII order within `eslint.config.js` groups.
- Insert all top-level declarations, including types and exports, in ASCII order by name (uppercase first) unless runtime initialization requires otherwise.
- Prefer TypeScript. Astro `<script>` supports modules; `is:inline` does not process TypeScript. Use `.ts` modules or React islands for complex interactions. Keep database and secret access server-side.
- Use Obando UI’s vendored CSS for native controls and surfaces. Reuse `src/components/ui` for React overlays and `src/components/cards` for `AspectChip`, `TypeChip` and `QuantityControl`. Aspect colors and `.marvel-glyph` live in `src/styles/global.css`. Use `src/lib/utils.ts` for `cn`, `heroSlug` and `timeAgo`; `cardFormatting.ts` for text, traits, labels, `displayAspect` and `COST_BUCKETS`.

## Cards, decks and storage

- Preview MarvelCDB changes with `pnpm db:sync --dry-run`. `pnpm db:sync` writes to the database; `--force` bypasses hashes. Confirm target and approval before writes.
- In `scripts/sync-cards.ts`, update `hashData`, insert and conflict update together for new fields. Preserve `FACTION_TO_ASPECT`, separate hero identities, hero-specific `heroId` links and encounter card exclusions.
- Use `primaryHeroImage` for `hero` then `hero_1` artwork, and `heroForms` for ordered face switches. SP//dr needs the separate Peni Parker card (`31002a`); her suit’s back is not the alter-ego. Use `groupHeroSets` to show extras separately from counted signatures.
- In `src/lib/builder-data.ts`, keep `loadBrowseCards` lean. `loadBuilderPool` uses `cardPool.ts` to group reprints by name, text and resources. Preserve hero set entries, `allIds` and per-pack quantities. Determine hero membership by set, not faction alone (Spider-Woman).
- Use `prepareDeck` for builder saves and imports. Store only chosen cards; count `isSignatureCard` entries once, excluding special decks, permanent and set-aside cards. Keep sideboards separate from `deckStats`. Preview starter list changes with `pnpm db:sync-precons --dry-run` before approved writes.
- `/browse` uses `browseQuantities` and `filterBrowsePacks` in `cardPool.ts`. Show matching cards once and sum printed copies across the selected products. These quantities are neither owned counts nor `getMaxCopies` limits.
- `/decks` uses `loadDeckLibrary` from `builder-data.ts` and `summarizeDecks` from `deckLibrary.ts`. `/build?deck=<id>` and the library are owner-only. `/decks/<id>` uses `loadDeckView` to restrict reads to the owner or a public deck before loading cards. Keep owner IDs and email out of view props. Visibility and legality are independent.
- `POST /api/decks/import` resolves links, IDs and text via `deckImport.ts`. A successful import creates a private deck. Navigate to its editor with the returned ID; do not save it again. Keep the original input available for corrections.
- Use `packs.ts` for pack lists and `ALWAYS_OWNED_CODES`, `utils.ts` for `WARLOCK_ID` and `deckRules.ts` for deck limits, aspects and legality. Ownership is separate from legality.
- No migration history: **never use `prisma migrate dev`**. Run `pnpm exec prisma validate`, review `pnpm exec prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`, then use `pnpm exec prisma db push` with approval and regenerate the client.
- Preserve `RulesDocument`, `DocumentChunk` and `DocumentChunk.embedding` (`Unsupported("vector(768)")?`) in Prisma. The app no longer uses them, but removing them would delete stored rules data on `db push`.

## Authentication and multiplayer

- Auth.js routes and `src/lib/auth.ts` share `authConfig.ts`. Preserve `/api/auth`, Google/Discord callbacks and the email upsert mapping `token.dbUserId` to `session.user.id`. Handle `requireAuth` redirects and `requireAdmin` null results.
- Multiplayer sessions (`draft`, `drafting`, `building`, `completed`) follow `VALID_TRANSITIONS` in `src/pages/api/sessions/[code]/status.ts`. Preserve host and player lock checks. Use `src/lib/sessions.ts` for teammate conflicts and `formatSessionForClient`.
- `computeSessionCollection`: `single` uses owner packs, `combined` unions packs across players, `duplicates` sums quantities. Reuse `STATUS_LABEL` from `sessionConstants.ts`. Share `EVENTS` and `sessionChannel` from `pusherEvents.ts` between server `pusher.ts` and browser `pusherClient.ts`.
- Host-managed seats share the host's account, not additional copies. Use `controlledSeat` for writes and `seatKey` for client progress. Handoffs require host approval under the roster lock and create a private main-deck copy. Keep sideboards, notes and other players' recommendation preferences private.
- Train `recommendationModel.ts` only with `pnpm exec tsx scripts/train-recommendations.ts` using synced cards and starters. Keep personal rankings separate from `optimizeTeam` and confirm changes per seat. No external inference, community decks or game simulation.
