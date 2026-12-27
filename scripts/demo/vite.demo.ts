import { fileURLToPath } from 'node:url';

import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// Only pnpm demo loads these services. No cookie or public flag can enable them in the app.
export default defineConfig(({ command, isPreview }) => {
  if (command !== 'serve' || isPreview) throw new Error('Run the local demo with pnpm demo.');
  return {
    cacheDir: 'node_modules/.vite-demo',
    envDir: false,
    plugins: [
      tailwindcss(),
      sveltekit({
        env: { dir: 'scripts/demo' },
        files: { assets: 'public', hooks: { server: 'scripts/demo/hooks.server' } },
        outDir: '.svelte-kit/demo',
        preprocess: vitePreprocess(),
      }),
    ],
    resolve: {
      alias: [
        {
          find: /^@\/components\/app\/AppHeader\.svelte$/,
          replacement: fileURLToPath(new URL('./components/AppHeader.svelte', import.meta.url)),
        },
        {
          find: /^@\/components\/app\/PreviewControls\.svelte$/,
          replacement: fileURLToPath(
            new URL('./components/PreviewControls.svelte', import.meta.url)
          ),
        },
        {
          find: /^@\/lib\/(authConfig|db|realtime)$/,
          replacement: fileURLToPath(new URL('./services.server.ts', import.meta.url)),
        },
        { find: '@', replacement: fileURLToPath(new URL('../../src', import.meta.url)) },
      ],
    },
    server: { host: 'localhost', port: 4397, strictPort: true, cors: false },
  };
});
