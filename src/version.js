import packageJson from '../package.json' with { type: 'json' };

// package.json is the single source of truth for the plugin version.
export const LAMPA_SYNC_VERSION = packageJson.version;
