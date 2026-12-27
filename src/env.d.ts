/// <reference types="vite/client" />

declare namespace App {
  interface Locals {
    pageStatus?: 422;
    preview?: { player: string; profiles: { id: string; name: string }[] };
  }
}

interface ImportMetaEnv {
  readonly MC_VERCEL_BUILD?: boolean;
  readonly PUBLIC_SENTRY_DSN?: string;
  readonly PUBLIC_SUPABASE_PUBLISHABLE_KEY: string;
  readonly PUBLIC_SUPABASE_URL: string;
  readonly PUBLIC_TURNSTILE_SITE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
