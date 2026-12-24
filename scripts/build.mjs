import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const root = process.cwd();
const runtime = fs.readFileSync(path.join(root, 'src/runtime/create-runtime.js'), 'utf8');
const version = runtime.match(/LAMPA_SYNC_VERSION\s*=\s*['"]([^'"]+)['"]/ )?.[1];
if (!version) throw new Error('LAMPA_SYNC_VERSION is missing from Runtime');

const banner = `/*!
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