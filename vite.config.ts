import { fileURLToPath } from 'node:url';

import adapter from '@sveltejs/adapter-vercel';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const local = loadEnv(mode, process.cwd(), 'SUPABASE_');
  if (local.SUPABASE_SECRET_KEY) process.env.SUPABASE_SECRET_KEY ??= local.SUPABASE_SECRET_KEY;
  return {
    envPrefix: 'PUBLIC_',
    plugins: [
      tailwindcss(),
      sveltekit({
        adapter: adapter(),
        files: { assets: 'public' },
        preprocess: vitePreprocess(),
      }),
    ],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { port: 4321 },
  };
});
