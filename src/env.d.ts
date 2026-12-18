/* eslint-disable @typescript-eslint/triple-slash-reference */
/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly AUTH_DISCORD_ID: string;
  readonly AUTH_DISCORD_SECRET: string;
  readonly AUTH_GOOGLE_ID: string;
  readonly AUTH_GOOGLE_SECRET: string;
  readonly AUTH_SECRET: string;
  readonly AUTH_TRUST_HOST: string;
  readonly DATABASE_URL: string;
  readonly GOOGLE_GENERATIVE_AI_API_KEY: string;
  readonly SUPABASE_PUBLISHABLE_KEY: string;
  readonly SUPABASE_SECRET_KEY: string;
  readonly SUPABASE_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
