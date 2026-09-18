import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import { resolve } from 'node:path';

const site = process.env.SITE_URL ?? 'https://smetmash.ru';
const base = process.env.BASE_PATH ?? '/';
const outDir = process.env.FRONTEND_OUT_DIR
  ? resolve(process.env.FRONTEND_OUT_DIR)
  : undefined;
const cacheDir = process.env.FRONTEND_CACHE_DIR
  ? resolve(process.env.FRONTEND_CACHE_DIR)
  : undefined;

export default defineConfig({
  site,
  base,
  output: 'static',
  ...(outDir ? { outDir } : {}),
  ...(cacheDir ? { cacheDir } : {}),
  integrations: [react()],
  vite: {
    ...(cacheDir ? { cacheDir: resolve(cacheDir, 'vite') } : {}),
    plugins: [tailwindcss()],
  },
});
