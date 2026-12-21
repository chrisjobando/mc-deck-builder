# Changelog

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
