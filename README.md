# Marvel Champions Deck Builder

[Open MC Deckbuilder](https://mcdeckbuilder.chrisobando.dev) · [Release notes](CHANGELOG.md)

Build Marvel Champions decks for 1–4 players using the cards you own. Import a list from MarvelCDB, compare it with the other decks at your table and review swaps when two players need the same copy.

## Stack

- **SvelteKit 3** (SSR, Vercel adapter), **Svelte 5** and **Vite 8**
- **Tailwind CSS v4**
- **[Obando UI](https://github.com/chrisjobando/obando-ui)** — native Svelte controls, shared CSS, local fonts and themes
- **Supabase** — Postgres, versioned SQL functions, Auth (email/password, Google and Discord) and Realtime Broadcast
- **pnpm** — pinned in `package.json`; commit `pnpm-lock.yaml` when changing dependencies

## Getting Started

Use Node.js 22.23.4 or later in the 22.x line, or Node.js 24+, with pnpm 10.33.1. Use a Supabase project with the [SQL migrations](supabase/migrations) applied. **Do not run the baseline on an existing database.** See [Database migrations](#database-migrations) first.

```sh
pnpm install --frozen-lockfile
cp .env.example .env   # fill in your credentials
pnpm dev
```

For a disposable local Supabase stack, configure Docker and run `pnpm exec supabase start` separately. Use its local API URL and keys in `.env`. In `supabase/config.jsonc`, enable only the OAuth providers you have configured locally. Hosted projects use the provider settings in Supabase, not the local CLI settings. After populating a development catalog, check `/browse` and `/heroes`.

Open [the local app](http://localhost:4321/) or a direct link like [Browse](http://localhost:4321/browse). Browser pages on localhost automatically show a **Local preview** toolbar. Switch between Mobile, Tablet and Desktop without losing your place. The toolbar shows the app's viewport in CSS pixels and the scale when it shrinks to fit. The tab remembers your chosen view. Non-local visits and API requests don't get the toolbar. **`pnpm dev` and `pnpm preview` use your configured database**, regardless of the selected viewport.

An ordinary `pnpm build` keeps the shared preview shell available for `pnpm preview`. Builds with `VERCEL=1` omit the shell and its styles. Neither build includes sample player controls.

For **sample profiles**, run `pnpm demo` after installing dependencies and open [the isolated local app](http://localhost:4397/). No `.env` or Supabase account is needed. The **Demo tools** bar stays visible just below **Local preview**. Switching views resizes only the app, so the tools stay at the browser’s width.

**Browse as** starts with Ada. Switch to Ben or Cam for different saved decks and collections, Dee for a new player, or Guest for signed-out screens. The selected player is shared across tabs in the same browser profile. The server keeps edits in memory until it stops.

In the demo, **Browse** groups heroes and player cards. Use **Build deck**, **Decks** and **Games** in the app’s navigation.

As Ada, open **Games** and choose **Open table** to add sample players or **Team practice** to try an active draft. **Simulate next pick** and **Autoplay other players** only fill unchosen teammate picks, never your own or a host-managed seat. Switch players to build their decks. The demo uses synthetic cards, placeholder artwork and local polling instead of hosted Realtime; real account actions and MarvelCDB downloads are disabled.

The [PR checks workflow](.github/workflows/ci.yml) runs on every pull request using Ubuntu, Node.js 24 and the pnpm version from `package.json`. It checks lint, formatting, Svelte and TypeScript, runs both test suites and builds the production app without deploying it or using application secrets.

The same checks also run on pushes to `chrisjobando-mc-deck-builder-ui-upgrade` for CI-only upgrade validation without a pull request. `vercel.json` disables automatic deployments for that exact branch; other branches retain their existing deployment behavior.

Vercel builds production from `main`. [vercel.json](vercel.json) matches the project's SvelteKit preset. Use `pnpm install --frozen-lockfile` and `pnpm build`; leave the output directory automatic. Installation, tests and builds do not migrate, link, seed or sync a hosted database.

For a functional preview, set `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` from a separate test project in Vercel's **Preview** environment before building. Never copy the production secret into previews. Use the preview's stable HTTPS origin for both [Auth redirects](#account-and-realtime-cutover) and keep deployment protection enabled. A successful build alone does not confirm that catalog, sign-in or multiplayer requests will work.

Run `pnpm test` to run the Vitest unit tests and the Node.js auth suite without a database or OAuth credentials. To run just one suite, use `pnpm exec vitest run` or `pnpm exec tsx --test scripts/auth.test.ts`.

### Deck builder release checks

Run `pnpm lint`, `pnpm check`, `pnpm format:check`, `pnpm test` and `pnpm build`. `pnpm check` checks both Svelte components and TypeScript. Tests replay the migrations in disposable PostgreSQL with pgvector and stand-ins for managed Supabase objects.

If `pnpm build` fails with `EPERM` while linking a Vercel `.func` directory on Windows, enable **Developer Mode** in Windows Settings and rerun the command in a regular terminal, or build on Linux. A hoisted pnpm install does not remove the need for these links.

On Windows, the build also corrects a duplicated drive root in the Vercel adapter's generated handler path. It checks that each route link resolves to a generated function and that the handler file resolves inside its bundle. `pnpm preview` serves the SvelteKit build directly, so it cannot check Vercel packaging. Other platforms use the adapter unchanged.

Check the following at phone, tablet and desktop widths. Rotate the tablet with a menu or deck dialog open and confirm the page remains usable. Check keyboard focus after dismissing a dialog and swipe down on drawer headers. Use disposable accounts and decks in a separate test project for live OAuth, persistence and access checks.

1. **Sign in:** From `/heroes`, open a hero and choose **Sign in to build**. After sign-in, the builder should open with that hero selected.
2. **Browse:** Select two packs containing the same card. Check its combined quantity against **Available in**. Reset should clear the packs and hide hero cards.
3. **Build:** Start from scratch and from a starter. Check Spider-Woman’s aspect balance and Adam Warlock’s one-copy limit. Move a card to the sideboard and back; deck size and printed resources should return to their original values.
4. **Import and save:** Try a MarvelCDB URL, a decklist ID and a text list. Correct a missing card without losing the list. After **Save & view** on a new deck, go back and confirm the same saved deck opens. Replace it by importing another list and check that the editor updates without a reload. With unsaved changes, choose **Keep editing** when leaving. If sign-in expires, the failed save should keep the edits for retry.
5. **Share:** Check the deck link in a separate signed-out browser before publishing, while public and after making it private again. Only the public view should load. A second account must not be able to edit the deck.
6. **Multiplayer:** Switch seats before and during autosave. A failed save must keep the draft. Reconnect after another player changes a pick or protects a card and check that the team plan reflects it.
7. **Games:** Enter private notes, go back and select a completed session. Its shared notes should start blank. Return to the private game and check that your notes are still there.

## Environment Variables

| Variable                          | Description                                                                                    |
| --------------------------------- | ---------------------------------------------------------------------------------------------- |
| `PUBLIC_SUPABASE_URL`             | Project API URL, not a Postgres connection string                                              |
| `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser-safe project key for Auth and Realtime                                                 |
| `SUPABASE_SECRET_KEY`             | Server-only API key for the app's SQL functions and Broadcast. Never prefix it with `PUBLIC_`. |
| `PUBLIC_TURNSTILE_SITE_KEY`       | Optional public widget key. Configure the matching secret in Supabase Auth, not in the app.    |
| `PUBLIC_SENTRY_DSN`               | Optional public Sentry project DSN for browser and server error alerts. Set at build time.     |
| `DATABASE_URL`                    | Maintenance scripts only: card sync and missing-art report. Not used by the deployed app.      |

Set the first three variables from the same Supabase project. Starter sync and training also use that project's API; verify it matches the catalog database before operating on it. The web server never needs a Postgres pooler connection.

### Sentry error alerts

Vercel **Production** uses the public client DSN for the dedicated `mc-deck-builder` Sentry project. `PUBLIC_SENTRY_DSN` is read **at build time**. Changing it does not affect an existing deployment. To turn reporting off, remove it and rebuild. Leave it unset locally, including when building for `pnpm preview`. Development, `pnpm demo` and normal tests don't send reports. No auth token, build credentials or source map upload are needed.

The app uses `@sentry/core` to report unexpected SvelteKit errors, uncaught browser exceptions and unhandled promise rejections. Expected framework and validation errors are skipped. Sentry groups reports by runtime (browser or server), route pattern (such as `/sessions/[code]`) and error category. Different failures can share a group. Use the time and route to investigate locally.

The app builds each report without raw messages, stacks, page URLs, request bodies, cookies, user details or breadcrumbs. It does not enable performance tracing, analytics or replay. Direct browser requests still expose network information to Sentry. Keep these project settings in place:

- Allow browser reports only from `https://mcdeckbuilder.chrisobando.dev`. Enable default data scrubbing and IP address removal. Also apply `@anything:remove` to `$user.geo.**` to remove locations inferred from IP addresses.
- Email the project team for new or regressed issues, with a 30-minute alert interval. Monitor the [plan and event quota](https://sentry.io/pricing/).

Run `pnpm exec vitest run src/lib/sentry.test.ts` to check the reporting contract with a mocked network. To verify delivery, use synthetic data in an isolated production build with an approved Sentry target. Use a separate project for protected previews. Trigger one browser exception and one server load error, confirm both events and check the team's inbox. Inspect raw events for IP addresses, populated location fields, invite codes and form values. Remove temporary triggers and origins before release.

### Database migrations

Create changes with `pnpm exec supabase migration new <name>`. Commit the timestamped SQL in `supabase/migrations`; do not edit applied files. Review SQL and run `pnpm exec vitest run src/lib/db/migrations.test.ts src/lib/gameData.test.ts` offline. Validate against a disposable Supabase stack before rollout. The pinned CLI targets local by default; `--remote` selects a linked project. Confirm the project reference, back up the database and obtain approval before **any** remote write, including history repair.

1. **Empty project:** preview `pnpm exec supabase db push --dry-run --skip-vault --remote`. The first migration creates the 1.0.0 schema, including pgvector, rules documents, chunks, and `embedding vector(768)`. Apply all pending migrations in order only after review.
2. **Existing 1.0.0 project:** inspect `pnpm exec supabase migration list --remote` and compare the public schema against `20261221000000_baseline.sql` on a restored copy first. Check enum values, IDs, constraints, column types, existing RLS and pgvector. Stop on drift or conflicting history. If the schema matches and the baseline is unrecorded, use `pnpm exec supabase migration repair 20261221000000 --status applied --remote` with approval. This records history only. Never reset or recreate existing tables.
3. **Deploy changes:** preview `pnpm exec supabase db push --dry-run --skip-vault --remote` again. On an existing project, the baseline must **not** be pending. After approval use `pnpm exec supabase db push --skip-vault --remote` and review history again. No catalog sync is required for an existing populated database.

Apply `20261227095936_campaign_management.sql` before deploying the campaign controls. Existing campaigns start active, with no account archive choice. If you roll back the app, leave the migration in place. The previous UI uses browser-only archives and won't show account archive changes. Rolling back the app cannot recover a deleted campaign.

### Account and Realtime cutover

The public privacy policy lives at `/privacy` and the terms of use at `/terms`; both are linked from account screens and the shared app footer. Before publishing these pages or supplying their production URLs to Google or Discord, review them against the deployed services, including the actual SMTP provider, Turnstile configuration and provider retention settings. Privacy and account-data questions can be sent to [obando-app-support@googlegroups.com](mailto:obando-app-support@googlegroups.com). The maintainer reports external delivery and private replies working and will monitor the group; this has not been independently tested here. The app has no self-service account deletion, and contacting support does not automatically delete an account or shared content. Do not send passwords, recovery codes or authentication tokens, or direct users to post personal information in public issues. Updating these pages does not publish or deploy them or configure any provider settings.

1. Configure [Google](https://supabase.com/docs/guides/auth/social-login/auth-google) and [Discord](https://supabase.com/docs/guides/auth/social-login/auth-discord) in Supabase Auth. Add the Supabase provider callback (`https://<project-ref>.supabase.co/auth/v1/callback`) at both providers. Keep the old direct callbacks during the rollback window. In Supabase URL Configuration, set the site origin and allowlist `/api/auth/callback/google` and `/api/auth/callback/discord` as exact URLs on that origin, e.g. `https://mcdeckbuilder.chrisobando.dev/api/auth/callback/google`. Compare the `callbackUrl` values from `GET /api/auth/providers` on each deployment with that project's allowlist. For local testing the app origin is `http://localhost:4321`.
2. Existing users sign in again. The server verifies the Supabase user and matching provider identity. A verified, unique email can link a non-admin profile once. The `user_auth_links` table maps the Auth UUID to the original application ID; decks, ownership, collections and history keep their existing IDs. Changed emails never move an existing link. For administrators, ambiguous matches or missing verification, independently verify both identities and review the exact `user_id` and `auth_user_id` pair before an approved insert into `public.user_auth_links`. Never bulk-link by email, overwrite a link or reset account data.
3. Enable Realtime with private channels. The browser's publishable key permits only receipt of Broadcast notifications on opaque room UUID topics via the supplied policy; it does not authenticate membership. Keep public channels disabled on a dedicated project. No table replication or browser access to application tables is needed. The server publishes empty invalidations; only authorized member requests return session data. In a test room, verify a second browser receives a private Broadcast and requests fresh session data. A change appearing through fallback polling alone does not verify Realtime.
4. Complete [email setup](#email-and-password) before production. Verify all three sign-ins, a returning profile and an admin, a private deck, a two-account lobby, a handoff and an existing campaign. Keep the 1.0.0 deployment and its original environment available for rollback. Stop writes during cutover; if validation fails restore the previous deployment and provider settings, preserve new links and investigate before applying any corrective migration.

### Email and password

Choose **Create an account**, enter a display name, email and password, then enter the code from the verification email. Use the original tab to continue a pending invite. **Resend code** requests another message. Codes expire after 15 minutes. No Google or Discord account is required.

Use **Forgot password?** to request a reset code, then enter it with the new password. Sign in again after resetting. To change an existing password, use **Profile & settings → Change password**. If you previously used Google or Discord, sign in with that provider once after the migration, then use recovery with its confirmed email to set a password. Password sign-in uses the existing Supabase user ID link only. Only signup confirmation or a verified social callback can establish a new link.

Local Supabase uses the settings in `supabase/config.jsonc` and the local mail inbox. Hosted projects must be configured separately:

1. Enable signups, the email provider, **Confirm email**, secure password changes and current-password verification. Set a minimum of 12 characters and an eight-digit code lifetime of 900 seconds. Use the correct application origin as Site URL.
2. In Supabase Auth, set **Confirm signup** and **Reset password** to the [confirmation](supabase/templates/confirmation.html) and [recovery](supabase/templates/recovery.html) templates. They use `{{ .Token }}`; the links only open forms and never consume codes. Default link-only templates will not work with these forms.
3. Configure [Resend SMTP](https://resend.com/docs/send-with-supabase-smtp) in Supabase after verifying the sender domain and checking the plan's domain allowance. Suggested sender: `MC Deckbuilder <noreply@mcdeckbuilder.chrisobando.dev>`. Use `smtp.resend.com`, port `465`, username `resend`, and a scoped Resend API key as the SMTP password. Keep that key out of the web app. The default Supabase mailer is restricted to project team addresses.
4. Review Supabase Auth rate limits: local defaults here are 60 seconds between messages, 30 emails/hour, 30 signup/sign-in requests and 30 verification attempts per five minutes per IP. Hosted limits are independent; server-rendered requests can share an outbound IP. To add [Turnstile](https://supabase.com/docs/guides/auth/auth-captcha), configure its secret in Supabase Auth and its public site key in the matching deployment together. Verify registration, delivery, expiry, resend, recovery and social-account linking on a nonproduction project.

## Commands

| Command                          | Action                                                                           |
| -------------------------------- | -------------------------------------------------------------------------------- |
| `pnpm dev`                       | Start dev server at `localhost:4321`                                             |
| `pnpm demo`                      | Try the app with disposable sample players at `localhost:4397`                   |
| `pnpm build`                     | Build for production                                                             |
| `pnpm preview`                   | Preview production build                                                         |
| `pnpm check`                     | Check Svelte components and TypeScript                                           |
| `pnpm db:sync`                   | Sync cards from MarvelCDB API                                                    |
| `pnpm db:sync --dry-run`         | Preview card changes without writing to the database or applying image overrides |
| `pnpm db:sync-precons --dry-run` | Validate the curated MarvelCDB starter decks without writing                     |
| `pnpm db:sync-precons`           | Insert or refresh validated starter decks by hero                                |

The sync retries failed connections, timeouts, and HTTP 408, 429, and 5xx responses up to three times per request. If MarvelCDB asks for a wait longer than a minute, the sync stops rather than retrying early.

## Profile and collection

Open the account menu (on phones, **Menu**) and choose **Profile & settings** (`/profile`). Set the display name shown on shared decks and choose your sign-in photo or initials. **Save changes** keeps your profile choices across sign-ins. Change your theme under **Appearance** when signed in or in the site header when signed out. It applies immediately in the current browser.

In **My collection** (`/collection`), search by product, cycle, hero or alter-ego. Select individual products or a whole cycle. **Select shown** and **Clear shown** affect only visible results. Open the missing player card list to see which products contain a card.

With tracking enabled, choose **Check a saved deck** to see which packs would cover the most missing copies in its main deck. The comparison uses your current product selections, even before saving. Each pack is evaluated separately; overlapping counts don’t add up. The hero kit and sideboard are excluded.

The Core Set is always included. With **Track my collection** on, saving even just the Core Set turns on **Owned only** by default in the builder. Turn tracking off and save to hide ownership filters, counts and deck checks without losing your product selections. The Deadpool pack still unlocks the Pool aspect when tracking is off. Player card totals count distinct cards, not copies.

With **Owned only** on, manual additions are limited to the copies in your collection across the main deck and sideboard, including matching reprints. Turn it off to plan beyond your collection. Enabling it never removes cards already chosen or imported; existing shortages remain visible as warnings.

**My decks** and individual deck pages compare the hero kit, main deck and sideboard with your own collection, even when viewing someone else's public deck. Select **Missing** to see the shortfall and which products supply each card. Matching reprints count together. Missing copies do not affect deck legality.

## Games

Use **Games** (`/games`) to start a session, create a campaign or continue where you left off. **New session** starts with just you. Choose your hero and aspects or a saved deck, then set up the scenario. The suggested session name is editable.

If you’re playing solo, the builder opens directly. **Owned only** appears if you’ve set up collection tracking. Session edits autosave, including changes to a saved deck you selected. Use **Review session** to return to your session and complete it with a legal deck.

Choose **Add player** during setup to invite friends or prepare another hero yourself. At a shared table, each player reserves a different hero before building. To join someone else, use **Join with code** or follow the invite link.

### Game history

Open **Games** (`/games`) and choose **Log game**. Enter a date and win or loss, then confirm the villain, Standard and Expert variants, modular sets and optional notes. **Manual entry** lets you choose your hero and aspects and add up to three more heroes. The first hero is yours. Manual entries are private and don’t require a saved deck.

Choose a saved deck under **Played with**, or use **Log game** on its deck page. The game captures the main deck at logging time, including counted signature cards but not sideboards, extra sets or strategy notes. Expand the result and choose **View deck as played** to see that list even after the original deck changes or is deleted.

For a completed multiplayer session, the host logs one result for everyone. The lineup and scenario come from the session. Confirm the setup before saving. Everyone in that game sees the shared result and notes. You can open your own card list and any seats you still managed when the result was logged. Only the recorder can delete the result, which removes it from everyone’s history without deleting any decks.

After you confirm **Delete game**, the result stays visible while the request is pending. The history refreshes after the server confirms removal. If the request fails, check the message before retrying.

Use **Filters** to narrow history and **Performance → Group by** to compare records by your hero, saved deck, villain, difficulty or month. Win rate is wins divided by games in the selection. Manual games without a deck are excluded from the deck breakdown.

**Older** and **Newer** page through 20 results at a time. Totals cover all matching games, not just the page. The private `GET /api/games/history` endpoint supplies these pages; `GET /api/games/options` loads logging choices when the form opens. Going back within the form keeps private notes separate from each session’s shared notes. Closing the form discards the draft.

Expand a result and choose **Log rematch** to start a manual entry with the same heroes, aspects and encounter setup. It starts with today’s date, no result and empty notes. It does not reuse the previous session or copy anyone’s saved deck.

### Campaigns

Open **Games → New campaign**. Follow a box campaign or create your own by choosing villains across boxes and scenario packs in play order. Each villain can appear once in a custom route; retrying a loss doesn’t require adding another step. For the **Fear No Evil** box, select villains in play order; Kingpin is always last.

**Start campaign** opens the hero draft for the first scenario, with its recommended modular sets. Choose a hero and aspects, or use **Add player** to invite others or manage their decks. To adjust encounter sets or collection sharing, use **Return to lobby → Edit setup**. The campaign determines the villain.

Use **Campaign progress** in your session to see the route and resume the same draft or build. If the campaign was saved but drafting didn’t start, open the existing session and choose **Start draft** instead of creating another campaign.

Choose **Log attempt** to record the current scenario. If you’ve completed the session, its lineup and decks are already selected. A loss counts as an attempt and keeps the same scenario open. A win unlocks the next one. Expand a game to read its notes. To undo a win, remove any results from later scenarios first.

Open **Games → All campaigns** to manage your campaigns. **More → Rename** changes the private campaign name, not the names of shared sessions. **Archive** hides a campaign from the active list, **Continue playing** and the usual game and session pickers across your account. You can still open its progress and linked sessions. Use **Show archived → Restore** to bring it back.

If you previously hid campaigns in this browser, choose **Sync archives** to archive them across devices or **Keep visible** to discard the old list. Nothing syncs automatically. The offer only includes your own campaigns that don't yet have an account archive choice, so an older browser can't undo a restore.

Choose **More → Delete**, then confirm with **Delete campaign** to permanently remove the campaign and its progress. Sessions, decks, logged games, notes and deck snapshots stay intact, without the campaign link. If another tab changed the campaign, refresh and review the latest version before trying again.

Start a session for the next scenario or retry from the campaign. Your most recent hero, aspects and matching saved deck are suggestions. You can change them for each attempt without resetting progress or rewriting past games. Adding players is optional. The host logs the completed session once. Only the owner sees the campaign; teammates see the shared game and notes. If another game has already advanced the campaign, the older session can still be logged separately.

## Shared sessions

In **Games → New session**, add players before building starts. In the lobby or draft, open **Add player** to share the six-character code or copy the invite link. Following a link opens the join form for nonmembers; joining requires confirmation. The table holds up to four seats, including the host. Existing `/sessions` bookmarks lead to **Games**, and `/sessions/<code>` still opens the room for members.

Choose **Next: Scenario** to filter by box or scenario pack in release order and search by villain name. You can also create the session without picking a villain. **Back** keeps your choices.

Choose **Standard**, **Standard II**, or **Standard III** and optionally add **Expert** or **Expert II**. Kingpin skips Standard, and The Wrecking Crew uses neither set. The lobby shows these choices separately from modular sets.

Picking a villain fills in the main scheme’s recommended modular sets, not fixed encounter sets or random draws. Remove a suggestion or expand **Modular sets** to search all products. Switching villains replaces the previous recommendations and keeps extra sets. **Reset to recommended** replaces only the modular sets, not the difficulty choices.

The host can **Edit setup** while the session is in the lobby. **Combined** includes each owned product once. **Count duplicates** counts one copy per owner. **One collection** starts with the host’s products and can switch to a participant after they join. Players without an active collection contribute only the Core Set. Expand the shared collection to see product totals.

Search sessions by name, invite code or villain, or filter by stage. The lobby summarizes recent changes after a refresh. Connected rooms still check periodically, and switch to more frequent polling when the subscription drops. The session API keeps its default response; `?view=lobby` omits card lists and `?view=builder` can reuse signature cards when both the selected heroes and kit version match.

### Prepare a table on one account

As host, open **Add player** in the lobby or draft to name a seat you’ll manage. Extra seats don’t multiply your collection. In the draft, use **Picking for** to choose each hero and its aspects, then reserve that hero. Start building when all seats are ready.

Use **Build deck** in the lineup or **Switch deck** in the builder. Each seat has its own deck in your library. You can import a list, use a starter or build from scratch. Choose **Save & switch** to keep pending changes. Switching waits for any save in progress, then disables editing until the next deck opens. Nobody else needs an account if you manage all the decks.

To hand off a saved seat during building, give your friend the invite code. Even at a full table they can sign in, choose **Join**, select the seat and **Request seat**. Review their display name and the deck in the lobby, then approve or decline. They choose **Check approval** to enter. Approval gives them a private copy of the main deck, not your sideboard or strategy. Your original stays in your library and is no longer linked to that seat. The new player contributes their own collection according to the session settings.

### Live hero draft

The host chooses **Start draft**. Everyone can choose at once. Search by hero or alter-ego, or switch on **Shared collection only** to narrow the list. Heroes outside the collection carry a warning but can still be picked.

Choose one aspect, two for Spider-Woman or four for Adam Warlock. Basic is implicit. Pool requires Deadpool in the shared collection. Players can share aspects. Your pick is tentative until you confirm **Reserve** for your hero. The first player to reserve the hero gets it; everyone else must choose a different one.

**Ready** means a seat has reserved its hero. Reservations survive a return to the lobby. When everyone is ready, the host can select **Start building**. If you’re the only player, this opens your deck directly. You can switch to another available hero while building. Your current hero stays reserved until the switch or import succeeds.

### Cooperative deck building

Choose **Build my deck** in the lobby to open the builder with your reserved hero and selected aspects. A starter deck is available only if its aspects match. Your first save creates a private deck in **My decks**. Use **Continue building** in the lobby to resume it with team updates.

Session edits autosave after a short pause. You can save a draft outside the 40–50 card range, but other deck errors pause saving until fixed. Wait for **Saved** before leaving.

If you lose the connection while saving, keep the editor open. For an existing deck, autosave and **Save** check the stored version before retrying with your current edits. If another tab changed your deck, copy any edits you want to keep before reloading.

If a teammate saves a different deck at the same time, the app refreshes the room and retries your save. If the room keeps changing, choose **Save** again. You don’t need to reload.

**Team progress** shows each player’s card count. The pool’s remaining copies reflect the shared collection, your current deck and teammates’ saved decks. Sideboards don’t reserve copies. Teammates receive main deck card choices while building, not strategy notes or sideboards. **Collection warnings** flag unique cards shared between decks and shortages without blocking saves.

With **Shared collection only** on, main-deck additions and transfers from the sideboard respect the shared remaining copies. Turn the toggle off to plan beyond the shared collection; ownership warnings and ordinary deck-building limits still apply.

Use the session name to return to the lobby. The host can **Complete session** only when every player has a legal saved deck. Collection warnings do not prevent completion. **Reopen building** lets everyone resume with the same picks.

### Suggestions and shared card conflicts

Open **Team & suggestions → Team plan**. **My actions** shows swaps for the current seat, **Needs discussion** shows conflicts the planner couldn't resolve, and **All** includes every warning. Choose **Compare** to see the cost, resources, roles and available copies for a swap. Expand **Team decks & protection** to see main lists. **Protect** keeps a saved card out of proposed cuts. It doesn’t create more copies or prevent a player from editing their own list.

The planner considers the whole table at once, including equivalent printings, remaining copies, protected cards and fixed signatures. It favors resolving more conflicts, then retaining cards where a replacement would be a worse fit. Unique titles and matching identity names are conservative warnings, not automatic legality failures. Check subtitles and conditional effects yourself. Some shortages may need discussion, especially with multiple aspect restrictions. **Review my swaps** only changes the active deck after confirmation. Other seats review their own suggestions. Recheck the plan after saves; it uses teammates’ latest synced lists.

In **My suggestions** (or **Suggestions** when building solo), choose an addition or a one-copy replacement. Solo builders can choose a villain; sessions use the shared setup. Role estimates and scenario priorities come from printed stats, text cues and selected encounter sets. Expert mode adds defensive weight even when the difficulty cards aren’t synced. This is not a game simulator or a win predictor.

The browser ranks cards locally. The private `/api/builder/recommendations` read starts on demand, not when the editor loads. Personal suggestions use repeated choices from up to 50 recent saved game lists and remember accepted and dismissed suggestions per account in this browser. **Reset preferences** in suggestions or **Profile & settings** clears browser feedback, not game history. The team plan doesn’t request personal history or use either personal signal.

To retrain after catalog or starter updates, run `pnpm exec tsx scripts/train-recommendations.ts` against a synced database. This reads only the catalog and curated starters, reports held-out comparisons by product and rewrites `src/lib/recommendationModel.ts`. Review the generated weights before publishing. The score measures how well the model ranks omitted starter cards against alternatives, not gameplay outcomes. No external inference service is required.

## Deck data

In **Browse**, choose **Compare** and select two cards to inspect them side by side. **Include hero cards** fetches the hero sets on demand. In **Heroes** and the builder’s hero picker, **Starter available** and **Owned only** narrow the list without changing deck rules.

Filter **My decks** by name, hero or legality. On a deck page, **Copy card list** provides separate main-deck and sideboard lists using card codes. Import one pile at a time with the matching hero and aspects. Signature cards are added automatically.

Sign in at `/build` to choose a hero, or use `/build?hero=01001a` to start with Spider-Man. Choose the required aspects or load a starter when available. Selecting a card opens its details; use the separate plus and minus buttons to change quantities. The deck panel stays alongside the pool on desktop and opens from **View deck** on mobile.

Search the card pool by name, trait or rules text. Select **Filters** to combine origin, type and cost. Closing the filters keeps your choices visible above the results. **5+** includes higher costs; resources without a printed cost are not zero-cost cards. **Owned only** starts on when you’ve set up your collection. The count covers all matches, including rows that load as you scroll.

Select **Change hero or aspects** (or **Change** on smaller screens) and choose a new combination. **Apply changes** keeps compatible cards in deck order, subject to copy and off-aspect limits. If the change would remove copies from your deck or sideboard or replace the hero kit, review the impact and select **Confirm changes**. Choose **Back** to adjust the selection or close the dialog to cancel. Multi-aspect heroes keep equal counts from each chosen aspect in the main deck.

Switching never makes a duplicate. Outside a session, the switch stays in the editor until you choose **Save** or **Save & view**. In a session it updates your pick and session deck together, creating a first private deck only if you don’t have one yet. Autosave continues. Change a linked deck’s hero or aspects from its session, not from the standalone editor. If another tab saves first, reload before continuing. Use **Import deck** instead when you want a separate copy of an imported list.

Hover or focus a row on desktop to preview the card beside it. In **Browse**, you can move the pointer from a card into its rules preview. Press Escape to dismiss the preview, or select the card to see full details. Closing a dialog returns the artwork to its original tile or row when the same face is still visible. On phones, tap the row to open the details drawer. Card motion follows your device’s reduced-motion setting.

**Browse** starts with player cards. Turn on **Include hero cards** to add hero-specific cards alongside the selected aspects. Search, type, cost and pack filters apply to both. **Owned only** shows cards you own in any product. The ownership count covers all products, while the × badge counts copies in the selected packs. **Reset** returns to all player cards.

Search and filter results in Browse, Heroes, the hero picker and the builder fade in at their final positions. Only departing results slide away, so card and quantity buttons stay under your pointer. Turn on reduced motion in your device settings to skip these transitions.

Browse and the builder’s card pool ignore punctuation and a leading **A**, **An** or **The** when sorting by name. For example, **The Bifrost** sorts under B. Printed titles, search text and hero set order are unchanged.

Player side schemes fit portrait slots in grids, then turn to landscape in the dialog. Floating previews stay landscape. **Threat** shows the printed starting value; “per player” scales with player count and `*` refers to the card’s rules. Allies show HP, THW and ATK. Each star beneath an ally’s THW or ATK represents one consequential damage for using that action. As on the printed cards, THW is blue, ATK red, DEF green and alter-ego REC yellow. `X` is variable and `—` means no printed value.

Under **Add to**, select **Deck** or **Sideboard** to set the destination for the +/− controls. Adding a copy moves it into that list; removing it sends it back to the pool. Counts update immediately, without waiting for the animation. Use the down arrow on a deck row or the up arrow on a sideboard row to move one copy, or use **Move one** in the card pool’s details. Copy limits and the 15-card sideboard limit still apply.

Deck rows show cost, aspect color, name, printed resources and quantity. Hover or focus the name to preview stats on desktop, or select it for full details. The deck panel and mobile bar show the count against the 50-card maximum. A green checkmark means the deck is legal.

In **Your deck**, collapse a card type to shorten the list or use the shortcuts beside **Chosen cards** and **Sideboard** to jump between them. Group counts include just the copies you picked. **Deck statistics** includes signature cards but excludes the sideboard and extra hero sets.

Open **Deck statistics → Opening hand & draw odds** in the builder or on a saved deck. Select individual copies to replace, then choose **Mulligan** once per hand. **New hand** shuffles the full deck again. These practice draws use the printed alter-ego hand size and skip setup effects, permanents, the sideboard and extra hero sets. They never change the deck. The resource summary compares each fixed cost separately against printed icons on the other cards, without abilities or payment restrictions.

In **Draw odds**, choose how many cards to draw from a fresh shuffle. Each row shows the chance of at least one copy of that title. Select several titles for the chance of getting at least one of **each** in the same draw, before a mulligan. These odds are independent of the practice hand.

Once you’ve chosen your aspects, the starter shortcut moves out of the card pool. You can still load an available starter from **Your deck** until you add a card to the main deck. The builder keeps your name and sideboard and asks before replacing an aspect selection.

**Save** creates a private deck and replaces the address with `/build?deck=<id>`. Return to it from **Decks** (`/decks`). Only the owner can open the editor. **Save & view** saves first, then opens the deck at `/decks/<id>`.

If you leave with unsaved edits, choose **Save and leave** or **Leave without saving**. Select **Keep editing** below those options or press Escape to return to the draft. If saving fails, your edits stay in the builder. Use **Try again** when available.

Open **Your deck** (on phones, tap **View deck**) to inspect the signature kit and extra sets, including Doctor Strange’s Invocation Deck, Storm’s Weather Deck and both of Hercules’s decks. Extra sets are read-only, separate from the sideboard and excluded from deck size and statistics. The picker and identity preview start on the first hero form. Under **View identity**, switch forms or flip to the alter-ego side. Landscape forms such as Archangel unfold along the center.

### Deck strategy

Choose **Add strategy** or **Edit strategy** in the builder. Every section is optional. Describe the deck in **Overview**, choose archetypes, and add notes for each stage of play or a multiplayer role. Type `@` and part of a card name, then select a suggestion or use the arrow keys and Enter. Use `**bold**` and `*italic*` for emphasis. **Preview** shows the reader’s view. **Done** returns to the builder; choose **Save** or **Save & view** to keep your edits.

Select opening priorities in **Mulligan guide** to see the chance of drawing at least one of them. Launch the practice hand there to see starred priorities. **Key combos** shows the chance of drawing every selected title together. Both use the starting hand before setup effects or mulligans. Removing a referenced card flags it in the guide instead of deleting your notes.

Each **Substitution** checks a one-copy swap against deck rules without changing the deck. Readers with collection tracking see their own replacement counts, including copies already needed in the main deck and sideboard. Ownership never blocks a suggestion.

Saved decks with a guide have **Deck list** and **Strategy** tabs. Existing descriptions appear as the overview. Only the owner can edit the guide; it has the same visibility as the deck.

### My decks and import

**Decks** lists your saved decks, most recently updated first. Each deck shows **Private** or **Public** separately from its rules status. **Draft** means the deck is outside the 40–50 card range. **Needs edits** indicates another rules issue. Select a deck to view it, choose **Edit** to open the builder, or use the trash icon to permanently delete it after confirmation.

Choose **Import** and paste a shared MarvelCDB deck link, a published decklist ID, or a card list with one entry per line (for example, `2x Clear the Area`). Choose a hero and aspects for text lists or when prompted. Correct unknown names in place; for ambiguous names, substitute the suggested card code with a quantity, such as `1x 04045`. **Import & edit** creates a private copy and opens it immediately, without a second save.

In either builder, **Import deck** also lets you choose another deck from **My decks**. **Review deck** checks the list and shows any hero or aspect switch before you save. **Back** keeps the input for corrections. Close the dialog to cancel without changing your deck.

**Keep both** creates a private copy. With the same hero, you can instead replace the current saved deck’s cards, sideboard and aspects while keeping its name, strategy, link and visibility. Different heroes always get a new deck. Save any unsaved edits you want to keep before confirming. In a session, confirmation updates the deck and hero reservation together. You cannot take a teammate’s hero.

### Viewing and sharing a deck

Select the fanned cards to inspect the identity, or a card row for its full details. **Deck statistics** includes the signature cards, but not the identity, separate hero sets or sideboard. In both the builder and deck view, **Printed resources** shows the total number of icons and each resource’s share of that total. A card with two printed icons contributes both.

Only the owner can see a private deck. Choose **Make public** and confirm to let anyone with the link see the deck, your display name, strategy, sideboard and future saved changes. Use **Copy link** to share it. **Make private** revokes access for other viewers without changing the URL.

### Card copies and packs

Hero set grids and Browse stack matching hero cards in printed order. Select a numbered copy under the artwork, or use the arrow keys while the selector has focus. Each copy shows its printed resources, even when multiple copies share an illustration or scan. The badge shows the full quantity even while one copy is lifted.

In Browse, **All packs** shows the total printed copies of a card across products, not a deck limit or your owned quantity. Open **All packs** (on phones, **Filters → Packs**) to search and select multiple packs. Cards from any selected pack appear once, with the badge showing the combined quantity from those packs. **Available in** highlights the selected packs in the full breakdown. **Clear packs** restores all products without clearing your other filters. Identical reprints share one representative stack; hero-set copies keep their individual artwork and resources.

Sync cards before starter decks. **`--pack` is additive:** explicitly named packs are revisited alongside any new or changed products. A partial `--only` run never marks a whole pack current. Previously skipped data isn't repaired automatically. Review the printed pack and phase list, confirm the target and get approval before writing. Corrected encounter names, pack labels and art are picked up on a revisit. Use `pnpm db:sync --images-only --dry-run` to check the mode without applying artwork. An approved images-only run updates differing overrides without fetching MarvelCDB.

For databases synced before the Spider-Woman fix, preview `pnpm db:sync --pack trors --only deck --dry-run`. This targets the links between her four aspect-colored events and her signature kit. To add a starter, map its hero code to a published MarvelCDB decklist ID in `scripts/sync-precons.ts`. The preview checks the hero, signature quantities and deck rules. Missing lists (404/410) are reported together in dry runs, with a nonzero exit. Write mode still stops on fetch failures before replacing any starters.

For an existing catalog missing SP//dr, preview `pnpm db:sync --pack spdr --dry-run` and apply the approved sync. The pack feed omits Peni Parker, so the script also fetches her individual card and its permanent upgrade. Preview just that hero’s starter with `pnpm db:sync-precons --hero 31001a --dry-run` before running the same command without `--dry-run`.

When upgrading an existing catalog to player side scheme threat, verify the `deck_cards` schema first. Preview `pnpm db:sync --only deck --pack angel --pack bp --pack deadpool --pack elektra --pack fne --pack hercules --pack iceman --pack jj --pack jubilee --pack magneto --pack ncrawler --pack next_evol --pack psylocke --pack silk --pack x23 --dry-run`. Explicit pack codes revisit unchanged packs without forcing every card to update. Confirm the target and changes before running without `--dry-run`.

- `GET /api/precons/{heroId}` returns the starter's aspects, chosen cards and source decklist ID, or 404 if there is no curated list.
- `POST /api/decks/import` accepts JSON with `input` (a MarvelCDB decklist ID, `/decklist/view/` or `/deck/view/` URL, or one card per line). For text, provide `heroCardId` and `aspects`, e.g. `{"input":"2x Clear the Area","heroCardId":"01001a","aspects":["Justice"]}`. The response contains `deckId` for a new private deck. Unknown or ambiguous names must be resolved before a deck is created.
- With `preview: true`, `POST /api/decks/import` returns a validated preview without saving. It also accepts an owned `sourceDeckId` or a proposed `change` instead of `input`. `GET /api/builder/import` lists eligible heroes and the player’s decks; `?hero=<id>` loads that hero’s kit. `POST /api/builder/import` validates `copy` or `replace` for imports and `switch` for manual changes, checking the current revision on updates and the locked roster for sessions.
- `POST /api/builder/save` and `PUT /api/decks/{id}` accept `cards` and `sideboard` arrays of `{cardId, quantity}`. Only store chosen cards, not the fixed hero kit. Size-only drafts are allowed. The sideboard holds up to 15 copies and is excluded from deck statistics. Collection shortfalls are warnings, not legality errors.
- The optional guide uses `description` for the overview and `strategy` for structured sections and card IDs. Omitted fields on a deck update preserve the corresponding data. Apply the reviewed `decks.strategy` JSONB column with its empty-object default before deploying this version.

## Development tools

Obando UI is installed from `vendor/obando-ui-0.7.3.tgz`, not the npm registry. To upgrade, download the `.tgz` and matching `.tgz.sha256` from the same [stable release](https://github.com/chrisjobando/obando-ui/releases). Verify the filename and SHA-256 against the checksum and release digest. Check the package name, version, public exports and Svelte peer range before replacing the archive. Keep its bundled MIT and font notices. Update the `file:` dependency in `package.json`, run `pnpm install --lockfile-only` and verify with `pnpm install --frozen-lockfile`. Keep the archive, manifest and lockfile together.

`src/styles/global.css` loads `style.css` once before the app overrides. Obando UI 0.7 includes the refined theme in that stylesheet; `refined.css` is a compatibility alias. The root layout mounts `refinedHybrid` once on `body.ob-refined.ob-honeycomb`, so account pages and portaled previews share the same palette and motion preferences. Do not add another parallax layer or attach the effects to each card. The header’s System, Light or Dark choice applies throughout the app. `/admin/design` is the admin-only interactive reference.

Import controls from `@chrisjobando/obando-ui/svelte`. The local preview route loads `PreviewShell` from `@chrisjobando/obando-ui/preview` for the toolbar, viewport dimensions and scaling. MC keeps the same iframe mounted, mirrors its address and remembers the view per tab. Only `pnpm demo` mounts sample player and team controls in the shell's tools row.

Use `TopNav` for route links, `TabGroup` for local panels and `Dropdown` for the account links and desktop filters. Keep the deck list mounted when switching to Strategy. Use `Switch` for immediate settings and `RadioGroup` for exclusive choices. For icon choices, pass `segmented` and a noninteractive `content` snippet with no IDs or actions. The theme highlight follows the preference, not the resolved system color.

Use `SearchField` for text filters. Route typing and clearing through the same `bind:value` so both reset dependent selections and pagination. Escape clears a nonempty search before dismissing a drawer. The desktop pack dropdown instead closes, keeps the query and returns focus to the trigger. Use a copy's position, not its card ID, as the `RadioGroup` value when inspecting a stack. Copies can share an ID. Let groups larger than four wrap instead of squeezing them into segments.

Use an embedded `List` for unranked text rows with stable IDs. Keep rankings ordered and interactive card rows local. Use `LinkCard` for a session or campaign destination, with management controls outside the link. Use `ComparisonTable` for before-and-after swaps, with card previews and printed resources in custom cells. A single addition needs no table. Browse keeps the full card details side by side.

Attach `selectionMotion` from `@chrisjobando/obando-ui/refined` to single `Select` components or native selects with `{@attach selectionMotion}`. Bind persistent string choices with `bind:value`. For grouped choices, mix individual options with `{ label, options }` groups. Use a function binding when a choice also updates related fields, as in **Played with** and **Main deck change**. Keep numeric values native. Browsers without customizable selects keep their native picker.

`Select` updates bindings before calling `onchange`, allowing controlled resets in the callback. The strategy card picker and game history filters stay native: the picker resets after each addition, and history shows only server-confirmed filters. Custom campaigns use `ReorderableList` for the scenario order.

Use `AnimatedValue` for the stable, two-span markup around `valueMotion`. The package handles repeated labels, hidden changes and interrupted transitions. Use `QuantityControl` for card counts so only the count moves, not the plus and minus targets.

| Pattern  | Usage                                                                                                                                                                                   |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Forms    | Use `TextField`, `Textarea`, `Select` and `Checkbox` where their label and value contracts fit. For custom fields use `ob-control`, `aria-invalid` and a linked error.                  |
| Actions  | Use `Button` for actions and `IconButton` with a descriptive `label` for standalone icons. Use `Link` for inline links and `a.ob-button` for button-style destinations.                 |
| Overlays | Use `Dialog` and `Drawer` with `bind:open`, `oncancel` and `onclose`. Guard both Close and cancellation during writes. Keep backdrop and mobile swipe handling in `dialogInteractions`. |
| Sections | Use `Accordion` for single-open sections. Keep independent native disclosures for simultaneous comparisons, deep links and lazy loading.                                                |
| Feedback | Use `Notice` for simple messages and `ErrorAlert` for richer errors. Keep recovery actions outside live regions. Use `Badge` for session status and host labels.                        |

Supabase Auth uses `/account/signin`, `/account/signout` and `/account/error` for presentation. Keep links, form actions, PKCE callbacks and CSRF handling under `/api/auth`.

- [Copilot instructions](.github/copilot-instructions.md) cover project conventions and database workflows. Review and accept [the Copilot app configuration](.github/github-app.yml) to use its manual commands. Nothing runs automatically. The sync preview reads the configured database and calls MarvelCDB.
- In VS Code, open **Extensions: Show Recommended Extensions** for [the workspace recommendations](.vscode/extensions.json). Svelte and Tailwind CSS IntelliSense help with templates and design tokens, and ESLint and Prettier power the existing save actions.
- For UI work, use Playwright to check card filters, overlays and hero pages at desktop and mobile widths in both themes. Check that the theme highlight moves without shifting the icons and dropdowns animate the selected label, not just the chevron. With reduced motion, values and keyboard focus should update immediately without travel.
