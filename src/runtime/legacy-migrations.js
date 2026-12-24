export const STORAGE_MIGRATION_VERSION = 1;
export const STORAGE_MIGRATION_MARKER = 'lampa_sync_storage_migration_v1';

const isNonEmptyString = (value) => typeof value === 'string' && value.trim().length > 0;
const isBoolean = (value) => typeof value === 'boolean';
const isNumber = (value) => Number.isFinite(value);
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isArray = Array.isArray;

export const LEGACY_STORAGE_MIGRATIONS = [
  { id: 'simkl-client-id', from: 'bylampa_simkl_client_id', to: 'lampa_sync_simkl_client_id', validate: isNonEmptyString },
  { id: 'simkl-auth-v2', from: 'bylampa_simkl_auth_v2', to: 'lampa_sync_simkl_auth_v2', validate: (v) => isObject(v) && isNonEmptyString(v.client_id) && isNonEmptyString(v.access_token) && isNonEmptyString(v.refresh_token) },
  { id: 'remember-auth', from: 'bylampa_simkl_remember_auth', to: 'lampa_sync_remember_auth', validate: isBoolean },
  { id: 'simkl-refresh-token', from: 'bylampa_simkl_remembered_refresh_v1', to: 'lampa_sync_simkl_refresh_token_v1', validate: (v) => isObject(v) && isNonEmptyString(v.client_id) && isNonEmptyString(v.refresh_token) },
  { id: 'scrobble-enabled', from: 'bylampa_simkl_scrobble_enabled', to: 'lampa_sync_scrobble_enabled', validate: isBoolean },
  { id: 'auto-add-watching', from: 'bylampa_simkl_auto_add_show_watching', to: 'lampa_sync_auto_add_show_watching', validate: isBoolean },
  { id: 'completion-threshold', from: 'bylampa_simkl_min_progress', to: 'lampa_sync_scrobble_completion_percent', validate: (v) => isNumber(v) && v >= 50 && v <= 100 },
  { id: 'provider-account-status', from: 'bylampa_simkl_account_status', to: 'lampa_sync_provider_account_status', validate: isObject },
  { id: 'main-diagnostics', from: 'bylampa_simkl_diag_logs', to: 'lampa_sync_diagnostics_logs', validate: isArray, optional: true },
  { id: 'debug-enabled', from: 'bylampa_simkl_debug_enabled', to: 'lampa_sync_debug_enabled', validate: isBoolean, optional: true },
  { id: 'watchlist-cache', from: 'bylampa_simkl_watchlist_cache_v1', to: 'lampa_sync_watchlist_cache_v1', validate: (v) => isObject(v) && (isNonEmptyString(String(v.account_id || '')) || Number(v.account_id) > 0) },
  { id: 'watchlater-sync', from: 'bylampa_simkl_favorites_sync_v1', to: 'lampa_sync_watchlater_sync_v1', validate: (v) => isObject(v) && (isNonEmptyString(String(v.account_id || '')) || Number(v.account_id) > 0) },
  { id: 'watchlist-diagnostics', from: 'bylampa_simkl_watchlist_diagnostics_v1', to: 'lampa_sync_watchlist_diagnostics_v1', validate: isArray, optional: true }
];

export const LEGACY_WATCHLIST_CACHE_DONOR = {
  from: 'bylampa_simkl_remote_watchlist_sync_v1',
  mergeInto: 'lampa_sync_watchlist_cache_v1'
};