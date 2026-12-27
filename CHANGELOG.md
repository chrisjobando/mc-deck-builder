# Changelog

## 1.3.0 - Unreleased

- Start a solo session from **Games**, choose a hero or an existing deck, and optionally invite others or manage extra seats. Existing session links still work.
- Reserve a hero to mark your seat ready, then switch heroes if needed while building. Find invites and extra seats under **Add player**. Session setup and game logging keep their headings in place between steps.
- Start a box or custom campaign in the first scenario’s hero draft. Resume it from campaign progress and change your hero or deck between games without rewriting earlier results.
- Rename, archive and restore campaigns across devices. Choose whether to sync older browser archives. Deleting a campaign keeps its sessions, decks and game history.
- Limit manual additions to available copies when **Owned only** or **Shared collection only** is on. Turn the filter off to plan beyond your collection without changing deck legality.
- Apply compatible aspect changes directly. Review removed cards and hero kit replacements before confirming. Find deck statistics below the main deck and sideboard.
- Keep card previews open while moving between the card and its rules. Get clearer choices when leaving an unsaved deck and feedback while deleting a game.
- Keep sample profiles and team controls visible in a compact bar above the resized app. Grouped browsing remains demo-only.
- Upgrade Obando UI from 0.6.0 to 0.7.3 and use its shared local preview shell. Changing viewport size keeps the current page and draft open.
- Use shared icon buttons, inline links, notices and session badges, plus grouped selectors for logging games and choosing cards to replace.
- Clear searches without losing focus, inspect individual card copies by their printed resources and compare suggested swaps in a before-and-after table.
- Open sessions and campaigns from linked cards. Use shared lists for collection gaps, hero kits and cards that would be removed.
- Add optional browser and server error alerts through Sentry. Reports omit saved content and use route patterns instead of page addresses. The project removes IP addresses and derived locations from stored events.
- Fix incorrect Vercel function paths in Windows builds and detect broken route links before packaging finishes.

## 1.2.1 - 2026-12-24

- Upgrade the verified vendored Obando UI package from 0.5.1 to 0.6.0 while preserving existing navigation, forms and Momentum behavior.
- Keep the new interaction components opt-in; local villain-picker and card-removal experiments are not included in this release.
- Validate the full Vercel production build on Ubuntu without deploying the upgrade branch.

## 1.2.0 - 2026-12-24

- Upgrade to Obando UI 0.5.1 for shared navigation, forms and dialogs across the deck builder, collection, games and multiplayer.
- Use Momentum to highlight selections and changing counts without moving card and quantity controls under the pointer. Respect reduced motion and distinguish keyboard focus from hero selection in high contrast.
- Switch between mobile, tablet and desktop layouts on localhost without losing your place. Run `pnpm demo` to try sample profiles, saved decks and multiplayer drafts without connecting to Supabase.

## 1.1.1 - 2026-12-20

- Add a public privacy policy covering accounts, saved content, multiplayer sharing, service providers and browser storage.
- Link the policy from account screens and the shared footer before and after sign-in.

## 1.1.0 - 2026-12-20

- Create an account with email and password, confirm it with an emailed code and reset or change your password without a social login.
- Move Google and Discord sign-in, application data access and multiplayer notifications to Supabase. Existing account data keeps its original IDs. Players will need to sign in again after cutover.
- Track schema changes in ordered SQL migrations and pin pnpm for local and deployment builds. See the [upgrade instructions](README.md#database-migrations) before deploying over 1.0.0.

## 1.0.0 - 2026-12-20

[Open MC Deckbuilder](https://mcdeckbuilder.chrisobando.dev) to build a solo deck or prepare up to four decks from a shared collection.

### Build around a hero

- Start with a hero's signature cards, use a starter deck or import a MarvelCDB list or plain text.
- Compare cards, track owned products and see which packs cover missing copies.
- Check deck rules, costs, resources, opening hands and draw odds. Save strategy notes and a separate sideboard.

### Prepare a multiplayer table

- Manage multiple seats on one account or invite friends to choose heroes and build together.
- See shared copy shortages and unique-card conflicts before pulling cards from the box.
- Protect essential cards, compare suggested swaps and approve changes one deck at a time. Recommendations run locally and do not predict wins.

### Track your games

- Record results, revisit saved deck lists as played and start a rematch without copying private notes.
- Follow campaign progress, retry a scenario after a loss and compare results by hero, deck, villain, difficulty or month.
