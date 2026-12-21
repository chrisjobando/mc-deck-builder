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
  readonly PUBLIC_PUSHER_CLUSTER?: string;
  readonly PUBLIC_PUSHER_KEY?: string;
  readonly PUSHER_APP_ID?: string;
  readonly PUSHER_SECRET?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
