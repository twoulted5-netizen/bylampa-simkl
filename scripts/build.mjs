import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const root = process.cwd();
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = packageJson.version;
if (typeof version !== 'string' || !version.trim()) {
  throw new Error('package.json must contain a non-empty version');
}

const banner = `/*
 * @name Lampa Sync
 * @description Lampa client integration for Simkl AUTH V2, playback scrobbling and Watchlist synchronization.
 * @version ${version}
 */`;

await build({
  entryPoints: [path.join(root, 'src/index.js')],
  bundle: true,
  format: 'iife',
  target: 'es2019',
  outfile: path.join(root, 'dist/Lampa-Sync.js'),
  banner: { js: banner },
  legalComments: 'none'
});

console.log(`Built Lampa Sync ${version}`);
