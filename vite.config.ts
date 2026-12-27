import { fileURLToPath } from 'node:url';

import adapter from '@sveltejs/adapter-vercel';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv } from 'vite';

import { withWindowsHandlers } from './scripts/vercel.ts';

export default defineConfig(({ command, mode }) => {
  const local = loadEnv(mode, process.cwd(), 'SUPABASE_');
  if (local.SUPABASE_SECRET_KEY) process.env.SUPABASE_SECRET_KEY ??= local.SUPABASE_SECRET_KEY;
  return {
    define: {
      'import.meta.env.MC_VERCEL_BUILD': command === 'build' && process.env.VERCEL === '1',
    },
    envPrefix: 'PUBLIC_',
    plugins: [
      tailwindcss(),
      sveltekit({
        adapter: withWindowsHandlers(adapter()),
        files: { assets: 'public' },
        preprocess: vitePreprocess(),
      }),
    ],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { port: 4321 },
  };
});
