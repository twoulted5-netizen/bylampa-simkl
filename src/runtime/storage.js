import {
  LEGACY_STORAGE_MIGRATIONS,
  LEGACY_WATCHLIST_CACHE_DONOR,
  STORAGE_MIGRATION_MARKER,
  STORAGE_MIGRATION_VERSION
} from './legacy-migrations.js';

// Lampa.Storage.get() applies parseInt() to its fallback. A Symbol fallback
// throws there; use a truthy plain object sentinel instead.
const MISSING = Object.freeze({ __lampaSyncMissing: true });
const isMissing = (value) => value === MISSING || value === null || typeof value === 'undefined';

function stableSerialize(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(stableSerialize).join(',') + ']';
  return '{' + Object.keys(value).sort().map((key) => JSON.stringify(key) + ':' + stableSerialize(value[key])).join(',') + '}';
}

function sameValue(left, right) {
  try { return stableSerialize(left) === stableSerialize(right); }
  catch { return false; }
}

function parseStoredValue(raw) {
  if (raw === null || typeof raw === 'undefined') return MISSING;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (raw === 'null') return null;
  if (/^-?\d+$/.test(raw)) return Number.parseInt(raw, 10);
  if (raw[0] === '{' || raw[0] === '[') {
    try { return JSON.parse(raw); }
    catch {}
  }
  return raw;
}

export function createStorageAdapter(nativeStorage, browserStorage = null) {
  if (!nativeStorage || typeof nativeStorage.get !== 'function' || typeof nativeStorage.set !== 'function') {
    throw new TypeError('Lampa.Storage.get and Lampa.Storage.set are required');
  }

  function get(key, fallback = null) {
    // Read the raw localStorage representation first. Lampa.Storage.get() is
    // intentionally convenient for UI settings, but its `value || fallback`
    // behavior loses cached false/zero values and cannot accept Symbol fallbacks.
    if (browserStorage && typeof browserStorage.getItem === 'function') {
      try {
        const raw = browserStorage.getItem(key);
        if (raw !== null) {
          const value = parseStoredValue(raw);
          return value === MISSING ? fallback : value;
        }
      } catch {}
    }

    // Quota-fallback values may live in Lampa's IndexedDB reserve rather than
    // localStorage. The object sentinel is safe for Lampa.Storage.get().
    const value = nativeStorage.get(key, MISSING);
    return isMissing(value) ? fallback : value;
  }

  return {
    get,
    has(key) {
      return !isMissing(get(key, MISSING));
    },
    set(key, value) {
      nativeStorage.set(key, value);
      return value;
    },
    remove(key) {
      // Lampa.Storage.remove() removes an item from a synchronized collection;
      // it does NOT remove a localStorage key. Clear its in-memory read cache,
      // then remove the actual key through the browser Storage API.
      if (browserStorage && typeof browserStorage.removeItem === 'function') {
        try {
          nativeStorage.set(key, null);
          browserStorage.removeItem(key);
          return browserStorage.getItem(key) === null;
        } catch {
          return false;
        }
      }
      if (typeof nativeStorage.removeKey === 'function') {
        nativeStorage.removeKey(key);
        return true;
      }
      return false;
    }
  };
}

function readMarker(storage) {
  const stored = storage.get(STORAGE_MIGRATION_MARKER, null);
  const marker = stored || { version: STORAGE_MIGRATION_VERSION, completed: {} };
  if (marker.version !== STORAGE_MIGRATION_VERSION || !marker.completed || typeof marker.completed !== 'object') {
    throw new Error('Unsupported Lampa Sync storage migration marker');
  }
  return marker;
}

function writeMarker(storage, marker) {
  storage.set(STORAGE_MIGRATION_MARKER, marker);
  const saved = storage.get(STORAGE_MIGRATION_MARKER, null);
  if (!saved || !sameValue(saved, marker)) throw new Error('Storage migration marker verification failed');
}

export function migrateLegacyStorage({ storage, logger = null, migrations = LEGACY_STORAGE_MIGRATIONS } = {}) {
  if (!storage) throw new TypeError('Storage adapter is required');

  const marker = readMarker(storage);
  const report = { migrated: [], alreadyPresent: [], absent: [], conflicts: [], invalid: [], removalPending: [], failed: [] };

  for (const migration of migrations) {
    try {
      const state = marker.completed[migration.id];
      const legacy = storage.get(migration.from, MISSING);
      const current = storage.get(migration.to, MISSING);

      if (state && state.verified) {
        if (!isMissing(legacy) && !state.oldRemoved) {
          const removed = storage.remove(migration.from);
          state.oldRemoved = removed;
          writeMarker(storage, marker);
          if (!removed) report.removalPending.push(migration.id);
        }
        report.alreadyPresent.push(migration.id);
        continue;
      }

      if (isMissing(legacy)) {
        marker.completed[migration.id] = { verified: true, source: 'absent', oldRemoved: true };
        writeMarker(storage, marker);
        report.absent.push(migration.id);
        continue;
      }

      if (!migration.validate(legacy)) {
        report.invalid.push(migration.id);
        logger?.warn?.('storage_migration_invalid', { id: migration.id });
        continue;
      }

      if (!isMissing(current) && !sameValue(current, legacy)) {
        report.conflicts.push(migration.id);
        logger?.warn?.('storage_migration_conflict', { id: migration.id });
        continue;
      }

      if (isMissing(current)) storage.set(migration.to, legacy);
      const verified = storage.get(migration.to, MISSING);
      if (isMissing(verified) || !sameValue(verified, legacy)) throw new Error('New storage value verification failed');

      marker.completed[migration.id] = { verified: true, source: isMissing(current) ? 'legacy' : 'new-equal', oldRemoved: false };
      writeMarker(storage, marker);

      const removed = storage.remove(migration.from);
      marker.completed[migration.id].oldRemoved = removed;
      writeMarker(storage, marker);

      report.migrated.push(migration.id);
      if (!removed) report.removalPending.push(migration.id);
    } catch (error) {
      report.failed.push(migration.id);
      logger?.error?.('storage_migration_failed', {
        id: migration.id,
        error: error && error.message ? error.message : 'unknown'
      });
    }
  }

  return report;
}

export function migrateLegacyWatchlistCacheDonor({ storage, logger = null } = {}) {
  if (!storage) throw new TypeError('Storage adapter is required');
  const marker = readMarker(storage);
  const id = 'watchlist-cache-donor';
  const state = marker.completed[id];
  const legacy = storage.get(LEGACY_WATCHLIST_CACHE_DONOR.from, null);

  if (state?.verified) {
    if (!isMissing(legacy) && !state.oldRemoved) {
      const removed = storage.remove(LEGACY_WATCHLIST_CACHE_DONOR.from);
      state.oldRemoved = removed;
      writeMarker(storage, marker);
      return { state: removed ? 'already-migrated' : 'removal-pending' };
    }
    return { state: 'already-migrated' };
  }
  if (isMissing(legacy)) {
    marker.completed[id] = { verified: true, source: 'absent', oldRemoved: true };
    writeMarker(storage, marker);
    return { state: 'absent' };
  }
  if (typeof legacy !== 'object' || Array.isArray(legacy) || !legacy.account_id) {
    logger?.warn?.('storage_migration_invalid', { id });
    return { state: 'invalid' };
  }

  const current = storage.get(LEGACY_WATCHLIST_CACHE_DONOR.mergeInto, null);
  if (!isMissing(current) && String(current.account_id || '') !== String(legacy.account_id)) {
    logger?.warn?.('storage_migration_account_conflict', { id });
    return { state: 'account-conflict' };
  }

  const merged = !isMissing(current) && typeof current === 'object' && !Array.isArray(current)
    ? { ...current }
    : { account_id: legacy.account_id };

  for (const collection of ['shows', 'movies', 'anime']) {
    if (!Array.isArray(merged[collection]) && Array.isArray(legacy[collection])) {
      merged[collection] = legacy[collection];
    }
    const snapshotKey = collection === 'shows' ? 'activity_tv_shows' : 'activity_' + collection;
    if ((!merged[snapshotKey] || typeof merged[snapshotKey] !== 'object') &&
        legacy[snapshotKey] && typeof legacy[snapshotKey] === 'object') {
      merged[snapshotKey] = legacy[snapshotKey];
    }
  }
  if ((!merged.remote_activity_snapshot || typeof merged.remote_activity_snapshot !== 'object') &&
      legacy.remote_activity_snapshot && typeof legacy.remote_activity_snapshot === 'object') {
    merged.remote_activity_snapshot = legacy.remote_activity_snapshot;
  }

  storage.set(LEGACY_WATCHLIST_CACHE_DONOR.mergeInto, merged);
  const verified = storage.get(LEGACY_WATCHLIST_CACHE_DONOR.mergeInto, null);
  if (isMissing(verified) || !sameValue(verified, merged)) throw new Error('Merged Watchlist cache verification failed');

  marker.completed[id] = { verified: true, source: 'legacy-donor', oldRemoved: false, accountId: String(legacy.account_id) };
  writeMarker(storage, marker);
  const removed = storage.remove(LEGACY_WATCHLIST_CACHE_DONOR.from);
  marker.completed[id].oldRemoved = removed;
  writeMarker(storage, marker);

  return { state: 'merged', oldRemoved: removed };
}