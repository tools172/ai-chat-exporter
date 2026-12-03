/**
 * Build script — esbuild bundles TS → JS for Chrome Extension
 *
 * Usage: node build.mjs [--watch]
 *
 * Entry points:
 *   - content_loader.ts → content script (IIFE, for browser)
 *   - service_worker.ts  → background (ESM works in V3)
 *   - popup.ts           → popup script (IIFE)
 */

import * as esbuild from 'esbuild';
import { copyFileSync, mkdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';

const PROD = !process.argv.includes('--watch');

/** Shared esbuild config for browser context */
const browserOpts = {
  bundle: true,
  format: 'iife',
  target: 'es2020',
  platform: 'browser',
  minify: PROD,
  sourcemap: !PROD,
};

/** Build all entry points */
const builds = [
  {
    ...browserOpts,
    entryPoints: ['src/content_loader.ts'],
    outfile: 'dist/content_loader.js',
  },
  {
    ...browserOpts,
    entryPoints: ['src/popup/popup.ts'],
    outfile: 'dist/popup/popup.js',
  },
  {
    bundle: true,
    format: 'esm',
    target: 'es2020',
    platform: 'browser',
    minify: PROD,
    sourcemap: !PROD,
    entryPoints: ['src/background/service_worker.ts'],
    outfile: 'dist/background/service_worker.js',
  },
];

async function copyStatic() {
  const files = [
    'manifest.json',
    'popup/popup.html',
    'popup/popup.css',
    'icons/icon.svg',
    'icons/icon16.png',
    'icons/icon32.png',
    'icons/icon36.png',
    'icons/icon48.png',
    'icons/icon64.png',
    'icons/icon128.png',
  ];
  for (const f of files) {
    const src = join('src', f);
    const dest = join('dist', f);
    if (existsSync(src)) {
      mkdirSync(dirname(dest), { recursive: true });
      copyFileSync(src, dest);
      console.log(`  ✓ ${f}`);
    } else {
      console.warn(`  ⚠ Missing: ${f}`);
    }
  }
}

async function main() {
  console.log('Building AI Chat Exporter TS...\n');

  if (PROD) {
    // One-shot build
    await Promise.all(builds.map(b => esbuild.build(b)));
    console.log('');
    await copyStatic();
    console.log('\n✅ Build complete → dist/');
  } else {
    // Watch mode
    const ctxs = await Promise.all(builds.map(b => esbuild.context(b)));
    await Promise.all(ctxs.map(ctx => ctx.watch()));
    await copyStatic();
    console.log('👀 Watching for changes...');
  }
}

main().catch(e => {
  console.error('Build failed:', e);
  process.exit(1);
});
