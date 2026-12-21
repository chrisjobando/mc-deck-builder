import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';

// Exercise actual SQL with named Data API arguments in disposable PostgreSQL.
export function testDatabase() {
  const db = new PGlite({ extensions: { vector } });

  async function call<T>(fn: string, args: Record<string, unknown> = {}) {
    const params = Object.keys(args).map((key, i) => `${key} => $${i + 1}`);
    const { rows } = await db.query<{ result: T }>(
      `select public.${fn}(${params.join(', ')}) as result`,
      Object.values(args)
    );
    return rows[0].result;
  }

  async function migrate(legacyData?: string) {
    // Stand-ins for infrastructure that Supabase supplies, not app migrations.
    await db.exec(`
      create role service_role bypassrls;
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key);
      create schema realtime;
      create table realtime.messages(extension text);
      alter table realtime.messages enable row level security;
      create function realtime.topic() returns text language sql as
        $$ select current_setting('realtime.topic', true) $$;
      grant usage on schema realtime to anon;
      grant select, insert on realtime.messages to anon;
    `);
    const dir = join(process.cwd(), 'supabase', 'migrations');
    const files = readdirSync(dir)
      .filter((file) => file.endsWith('.sql'))
      .sort();
    for (const file of files) {
      await db.exec(readFileSync(join(dir, file), 'utf8'));
      if (legacyData && file.endsWith('_baseline.sql')) await db.exec(legacyData);
    }
    await db.exec('set role service_role');
  }

  return { call, db, migrate };
}
