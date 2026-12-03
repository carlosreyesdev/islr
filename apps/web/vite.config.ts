import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const engineEntry = fileURLToPath(
  new URL('../../packages/islr-engine/src/index.ts', import.meta.url),
);

export default defineConfig(({ command }) => ({
  base: process.env.VITE_BASE_PATH ?? '/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: command === 'serve' ? { '@carlosreyesdev/islr-engine': engineEntry } : undefined,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
}));
