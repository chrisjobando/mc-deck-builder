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
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(fileURLToPath(import.meta.url), '../src'),
      },
    },
  },
});
