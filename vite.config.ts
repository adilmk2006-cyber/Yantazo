/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Emits sw.js with the full list of built files, so the service worker can
 * precache everything (lazy chunks included) and its cache name changes with
 * every release.
 */
function offlineServiceWorker(): Plugin {
  return {
    name: 'mindvault-offline-sw',
    apply: 'build',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      const files = [...new Set(['index.html', 'favicon.svg', 'manifest.webmanifest', ...built])].sort();
      const version = createHash('sha256').update(built.sort().join('|')).digest('hex').slice(0, 12);
      const template = readFileSync(new URL('./build/sw-template.js', import.meta.url), 'utf8');
      const source = template.replace('__VERSION__', version).replace('__PRECACHE__', JSON.stringify(['./', ...files.map((f) => `./${f}`)]));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

/**
 * Standalone build (`npm run build:single`): one HTML file with every script,
 * style and the favicon inlined, playable straight from disk. The manifest
 * and service worker are left out — neither works from a lone file.
 */
function standaloneHtml(): Plugin {
  return {
    name: 'mindvault-standalone-html',
    transformIndexHtml(html) {
      const icon = readFileSync(new URL('./public/favicon.svg', import.meta.url));
      return html
        .replace(/\s*<link rel="manifest"[^>]*>/, '')
        .replace('href="./favicon.svg"', `href="data:image/svg+xml;base64,${icon.toString('base64')}"`);
    },
  };
}

export default defineConfig(({ mode }) =>
  mode === 'singlefile'
    ? {
        plugins: [react(), standaloneHtml(), viteSingleFile()],
        base: './',
        publicDir: false,
        build: { target: 'es2022', outDir: 'dist-single', sourcemap: false },
      }
    : {
  plugins: [react(), offlineServiceWorker()],
  base: './',
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        // React and the puzzle engine change at different rates; separate
        // chunks let browsers keep one cached while the other updates.
        manualChunks(id) {
          if (id.includes('node_modules')) return 'vendor';
          // authored text (riddles, scenarios, pictures, the dictionary) apart from the engine code
          if (id.includes('/src/engine/content/')) return 'content';
          // the helpers everything shares, so the two engine chunks below never import each other
          if (/\/src\/engine\/(util|rng|generator|wording|types|chance\/frac)\.ts$/.test(id)) return 'engine-base';
          // the Games & Strategy room's generators and solvers
          if (/\/src\/engine\/(generators\/games|games)\//.test(id)) return 'games';
          // the Curiosity Wing's generators and solvers
          if (/\/src\/engine\/(generators\/wing|grids|codes|chance|curios)\//.test(id)) return 'wing';
          if (id.includes('/src/engine/')) return 'engine';
          // the written mystery cases: text only, and Home lists them
          if (id.includes('/src/mysteries/')) return 'cases';
          return undefined;
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    testTimeout: 60000,
  },
},
);
