import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LAMPA_SYNC_VERSION } from '../src/version.js';
import { createHttpTransport } from '../src/infrastructure/http-transport.js';
import { compareSemver } from '../scripts/semver.mjs';

const packageJson = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

test('package.json is the runtime version source', () => {
  assert.equal(LAMPA_SYNC_VERSION, packageJson.version);
});

test('Simkl app-version query defaults to the package version', async () => {
  let requestedUrl;
  const transport = createHttpTransport({
    fetchImpl: async (url) => {
      requestedUrl = new URL(url);
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        text: async () => '{}'
      };
    }
  });

  await transport.request({
    method: 'GET',
    path: '/sync/all-items/shows',
    clientId: 'test-client',
    accessToken: 'test-token'
  });

  assert.equal(requestedUrl.searchParams.get('app-version'), packageJson.version);
});

test('semantic version comparison orders alpha releases and stable releases correctly', () => {
  assert.equal(compareSemver('0.1.0-alpha.2', '0.1.0-alpha.1'), 1);
  assert.equal(compareSemver('0.1.0-alpha.10', '0.1.0-alpha.2'), 1);
  assert.equal(compareSemver('0.1.0', '0.1.0-alpha.99'), 1);
  assert.equal(compareSemver('0.2.0-alpha.1', '0.1.99'), 1);
  assert.equal(compareSemver('0.1.0-alpha.1', '0.1.0-alpha.1'), 0);
  assert.equal(compareSemver('0.1.0-alpha.1', '0.1.0-alpha.2'), -1);
});
