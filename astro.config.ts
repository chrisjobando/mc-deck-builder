import react from '@astrojs/react';
import vercel from '@astrojs/vercel';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import auth from 'auth-astro';
import path from 'path';
import { fileURLToPath } from 'url';

export default defineConfig({
  integrations: [react(), auth()],
  adapter: vercel(),
  output: 'server',
  // Astro 7 defaults to JSX whitespace rules; keep HTML-aware compression so spaces between inline elements survive.
  compressHTML: true,
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(fileURLToPath(import.meta.url), '../src'),
      },
    },
  },
});
