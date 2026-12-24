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


test('Simkl AUTH V2 quota is read from response headers without an extra request', async () => {
  const snapshots = [];
  let calls = 0;
  const values = new Map([
    ['x-ratelimit-limit', '1000'],
    ['x-ratelimit-remaining', '842']
  ]);
  const transport = createHttpTransport({
    fetchImpl: async () => {
      calls += 1;
      return {
        ok: true,
        status: 200,
        headers: { get: (name) => values.get(String(name).toLowerCase()) ?? null },
        text: async () => '{"ok":true}'
      };
    },
    onRateLimit: (snapshot) => snapshots.push(snapshot)
  });

  await transport.request({
    method: 'GET', path: '/users/settings', clientId: 'test-client', accessToken: 'test-token'
  });

  assert.equal(calls, 1);
  assert.equal(snapshots.length, 1);
  assert.equal(snapshots[0].limit, 1000);
  assert.equal(snapshots[0].remaining, 842);
  assert.ok(Number.isFinite(snapshots[0].observedAt));
});

test('Simkl AUTH V2 daily quota errors expose zero remaining and Retry-After', async () => {
  let snapshot = null;
  const values = new Map([
    ['x-ratelimit-limit', '500'],
    ['x-ratelimit-remaining', '0'],
    ['retry-after', '3600']
  ]);
  const transport = createHttpTransport({
    fetchImpl: async () => ({
      ok: false,
      status: 429,
      headers: { get: (name) => values.get(String(name).toLowerCase()) ?? null },
      text: async () => '{"error":"user_limit_exceeded","message":"Daily quota reached"}'
    }),
    onRateLimit: (value) => { snapshot = value; }
  });

  await assert.rejects(
    transport.request({ method: 'GET', path: '/users/settings', clientId: 'test-client', accessToken: 'test-token' }),
    (error) => error.status === 429 && error.apiCode === 'user_limit_exceeded'
  );
  assert.equal(snapshot.limit, 500);
  assert.equal(snapshot.remaining, 0);
  assert.equal(snapshot.retryAfterMs, 3_600_000);
});

test('missing or malformed quota headers do not produce a false zero balance', async () => {
  const snapshots = [];
  const values = new Map([
    ['x-ratelimit-limit', '1000'],
    ['x-ratelimit-remaining', 'not-a-number']
  ]);
  const transport = createHttpTransport({
    fetchImpl: async () => ({
      ok: true, status: 200,
      headers: { get: (name) => values.get(String(name).toLowerCase()) ?? null },
      text: async () => '{}'
    }),
    onRateLimit: (snapshot) => snapshots.push(snapshot)
  });

  await transport.request({ method: 'GET', path: '/cached', clientId: 'test-client', accessToken: 'test-token' });
  assert.deepEqual(snapshots, []);
});

test('semantic version comparison orders alpha releases and stable releases correctly', () => {
  assert.equal(compareSemver('0.1.0-alpha.2', '0.1.0-alpha.1'), 1);
  assert.equal(compareSemver('0.1.0-alpha.10', '0.1.0-alpha.2'), 1);
  assert.equal(compareSemver('0.1.0', '0.1.0-alpha.99'), 1);
  assert.equal(compareSemver('0.2.0-alpha.1', '0.1.99'), 1);
  assert.equal(compareSemver('0.1.0-alpha.1', '0.1.0-alpha.1'), 0);
  assert.equal(compareSemver('0.1.0-alpha.1', '0.1.0-alpha.2'), -1);
});