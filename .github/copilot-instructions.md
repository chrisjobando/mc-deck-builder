# MC Deckbuilder

Marvel Champions deck builder: SvelteKit 3 SSR on Vercel, Svelte 5, Vite 8, Tailwind v4 and Supabase Auth, Postgres and Realtime. Check `src/routes` for actual routes; some APIs lack a UI.

## Development and checks

- Follow `package.json` for Node and pnpm versions. Run `pnpm install --frozen-lockfile`. Use `.env.example` for local setup; never print or commit secrets.
- `pnpm dev` serves `http://localhost:4321`. Check `/browse` and `/heroes` against a configured Supabase project with the reviewed migrations applied.
- Run `pnpm lint`, `pnpm check` and `pnpm format:check`. Prefer targeted fixes over repo-wide formatting. `pnpm check` checks Svelte and TypeScript. `pnpm test` runs Vitest (`src/**/*.test.ts`) and the separate Node auth suite. Test auth alone without credentials via `pnpm exec tsx --test scripts/auth.test.ts`.
- `pnpm build` builds for Vercel without changing the database. The adapter needs filesystem symlink permission on Windows (such as Developer Mode), or a Linux build environment. A clean copy installed with `pnpm install --frozen-lockfile --config.node-linker=hoisted` avoids dependency symlinks but not generated function-directory links.

## Source conventions

- In `src/`, import via `@/`. Put value imports first, then a blank line and separate `import type` statements. No inline type markers. Sort by source in ASCII order within `eslint.config.js` groups.
- Insert all top-level declarations, including types and exports, in ASCII order by name (uppercase first) unless runtime initialization requires otherwise.
- Prefer TypeScript and Svelte 5 runes. Import Svelte components as defaults with explicit `.svelte` extensions. Keep pure logic in `.ts` and reusable rune state in `.svelte.ts`; clean up subscriptions and listeners. Keep database and secret access in server-only modules and `+page.server.ts`/`+server.ts`.
- Use Obando UI’s vendored CSS and native controls from `@chrisjobando/obando-ui/svelte`. Reuse `src/components/ui` for app-specific primitives and `src/components/cards` for `AspectChip`, `TypeChip` and `QuantityControl`. Aspect colors and `.marvel-glyph` live in `src/styles/global.css`. Use `src/lib/utils.ts` for `cn`, `heroSlug` and `timeAgo`; `cardFormatting.ts` for text, traits, labels, `displayAspect` and `COST_BUCKETS`.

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
- Version database changes as new SQL files in `supabase/migrations`. Never edit applied migrations. Replay offline with `pnpm exec vitest run src/lib/db/migrations.test.ts`. See README for adopting the baseline; never replay it on an existing database. Confirm the target and get approval before any database or migration-history write. Never use `prisma migrate dev`.
- Preserve `rules_documents`, `document_chunks` and the `embedding vector(768)` column. Use server-only `rpc` from `src/lib/db` for app data; keep grants restricted to `service_role` and check ownership and versions in write functions.

## Authentication and multiplayer

- Supabase Auth routes and `src/lib/auth.ts` share `authConfig.ts`. Preserve `/api/auth`, Google/Discord callbacks and `user_auth_links` mapping verified Auth UUIDs to existing application IDs. Keep email confirmation and recovery codes separate, recovery sessions server-only and display names out of identity decisions. Handle `requireAuth` redirects and `requireAdmin` null results.
- Multiplayer sessions (`draft`, `drafting`, `building`, `completed`) follow `VALID_TRANSITIONS` in `src/routes/api/sessions/[code]/status/+server.ts`. Preserve host and player lock checks. Use `src/lib/sessions.ts` for teammate conflicts and `formatSessionForClient`.
- `computeSessionCollection`: `single` uses owner packs, `combined` unions packs across players, `duplicates` sums quantities. Reuse `STATUS_LABEL` from `sessionConstants.ts`. Share `EVENTS` and `sessionChannel` from `realtimeEvents.ts` between `realtime.ts` and `realtimeClient.ts`. Broadcast empty invalidations by room ID only; retrieve state through authenticated routes.
- Host-managed seats share the host's account, not additional copies. Use `controlledSeat` for writes and `seatKey` for client progress. Handoffs require host approval under the roster lock and create a private main-deck copy. Keep sideboards, notes and other players' recommendation preferences private.
- Train `recommendationModel.ts` only with `pnpm exec tsx scripts/train-recommendations.ts` using synced cards and starters. Keep personal rankings separate from `optimizeTeam` and confirm changes per seat. No external inference, community decks or game simulation.
