import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

function siteMetadataPlugin(): Plugin {
  return {
    name: 'islr-site-metadata',
    transformIndexHtml(html) {
      const rawSiteUrl = process.env.SITE_URL?.trim();
      if (!rawSiteUrl) {
        return html;
      }

      const normalizedSiteUrl = rawSiteUrl.replace(/\/+$/, '');
      const updatedHtml = html.replaceAll(
        'content="./og-image.png"',
        `content="${normalizedSiteUrl}/og-image.png"`,
      );

      return {
        html: updatedHtml,
        tags: [
          {
            tag: 'meta',
            attrs: { property: 'og:url', content: `${normalizedSiteUrl}/` },
            injectTo: 'head',
          },
          {
            tag: 'link',
            attrs: { rel: 'canonical', href: `${normalizedSiteUrl}/` },
            injectTo: 'head',
          },
        ],
      };
    },
  };
}

export default defineConfig({
  base: process.env.BASE_PATH ?? './',
  plugins: [react(), siteMetadataPlugin()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    exclude: ['node_modules/**', 'dist/**', 'packages/**'],
  },
});
