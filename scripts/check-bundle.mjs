import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const runtimeSource = fs.readFileSync(path.join(root, 'src/runtime/create-runtime.js'), 'utf8');
const bundlePath = path.join(root, 'dist/Lampa-Sync.js');
const bundle = fs.readFileSync(bundlePath, 'utf8');

const versionMatch = runtimeSource.match(/LAMPA_SYNC_VERSION\s*=\s*['"]([^'"]+)['"]/);
if (!versionMatch) throw new Error('Cannot read LAMPA_SYNC_VERSION from Runtime source');

const version = versionMatch[1];
if (packageJson.version !== version) {
  throw new Error(`package.json version ${packageJson.version} differs from Runtime ${version}`);
}

const header = bundle.match(/^\/\*([\s\S]*?)\*\//);
if (!header) throw new Error('Lampa plugin metadata header is missing from the bundle');

for (const [field, expected] of [
  ['name', 'Lampa Sync'],
  ['description', 'Lampa client integration for Simkl AUTH V2, playback scrobbling and Watchlist synchronization.'],
  ['version', version]
]) {
  const value = header[1].match(new RegExp('@' + field + '\\s+([^\\r\\n*]+)'));
  if (!value || value[1].trim() !== expected) {
    throw new Error(`Bundle @${field} metadata does not match: expected "${expected}"`);
  }
}

if (!bundle.includes(`version: LAMPA_SYNC_VERSION`) && !bundle.includes(version)) {
  throw new Error('Runtime version is missing from the bundled JavaScript');
}

if (!bundle.includes('setInstalledPluginName(Lampa)')) {
  throw new Error('Lampa Extensions display-name registration is missing from the bundle');
}

console.log(`Verified Lampa Sync ${version}: plugin header, package version and Runtime version agree.`);