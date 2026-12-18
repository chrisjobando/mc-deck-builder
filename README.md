# Marvel Champions Deck Builder

A deck builder for the Marvel Champions LCG. Browse heroes and player cards and build decks for 1–4 players using your collection.

## Stack

- **Astro 7** (SSR, Vercel adapter) + **React 19**
- **Tailwind CSS v4**
- **Prisma** + **Supabase** (PostgreSQL)
- **Auth.js (`@auth/core`)** — Google & Discord OAuth

## Getting Started

Use Node.js 22.23.4 or later in the 22.x line, or Node.js 24+. For a new database, [enable the `vector` extension](prisma/enable-pgvector.sql) before running `pnpm exec prisma db push`. The schema retains the `vector(768)` column on `document_chunks` to preserve existing rules data.

```sh
pnpm install
cp .env.example .env   # fill in your credentials
pnpm exec prisma generate
pnpm dev
```

Register `http://localhost:4321/api/auth/callback/google` and `http://localhost:4321/api/auth/callback/discord` with their respective providers. Use the same paths with your HTTPS origin in production. Keep `AUTH_SECRET` stable across deployments to preserve existing sessions.

Run `pnpm test` to run the Vitest unit tests and the Node.js auth suite without a database or OAuth credentials. To run just one suite, use `pnpm exec vitest run` or `pnpm exec tsx --test scripts/auth.test.ts`.

## Environment Variables

| Variable                                  | Description                               |
| ----------------------------------------- | ----------------------------------------- |
| `DATABASE_URL`                            | Supabase PostgreSQL connection string     |
| `AUTH_SECRET`                             | Random secret for Auth.js session signing |
| `AUTH_TRUST_HOST`                         | Set to `true`                             |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`   | Google OAuth credentials                  |
| `AUTH_DISCORD_ID` / `AUTH_DISCORD_SECRET` | Discord OAuth credentials                 |

## Commands

| Command                  | Action                                                                           |
| ------------------------ | -------------------------------------------------------------------------------- |
| `pnpm dev`               | Start dev server at `localhost:4321`                                             |
| `pnpm build`             | Build for production                                                             |
| `pnpm preview`           | Preview production build                                                         |
| `pnpm db:sync`           | Sync cards from MarvelCDB API                                                    |
| `pnpm db:sync --dry-run` | Preview card changes without writing to the database or applying image overrides |

The sync retries failed connections, timeouts, and HTTP 408, 429, and 5xx responses up to three times per request. If MarvelCDB asks for a wait longer than a minute, the sync stops rather than retrying early.

## Development tools

- [Copilot instructions](.github/copilot-instructions.md) cover project conventions and database workflows. Review and accept [the Copilot app configuration](.github/github-app.yml) to use its manual commands. Nothing runs automatically. The sync preview reads the configured database and calls MarvelCDB.
- In VS Code, open **Extensions: Show Recommended Extensions** for [the workspace recommendations](.vscode/extensions.json). Astro and Tailwind CSS IntelliSense help with templates and design tokens, Prisma supports schema editing, and ESLint and Prettier power the existing save actions.
- For UI work, use Playwright to check card filters and hero pages at desktop and mobile widths. Use the shadcn registry with `components.json` to look up primitives before adding components to `src/components/ui`.
