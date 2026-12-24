const PLUGIN_NAME = 'Lampa Sync';
const INSTALL_HOST = 'twoulted5-netizen.github.io';
const INSTALL_PATH = '/lampa-sync/lampa-sync.js';

function isCurrentPluginUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return url.hostname.toLowerCase() === INSTALL_HOST &&
      url.pathname.toLowerCase() === INSTALL_PATH;
  } catch {
    return false;
  }
}

// Lampa's manual Add plugin flow stores only { url, status }; it does not
// read @name from the JS header. Restore the display name in its own registry.
export function setInstalledPluginName(Lampa) {
  const pluginsApi = Lampa?.Plugins;
  let installed = null;
  let usePluginsApi = false;

  if (typeof pluginsApi?.get === 'function') {
    installed = pluginsApi.get();
    usePluginsApi = Array.isArray(installed);
  }
  if (!Array.isArray(installed)) {
    installed = Lampa?.Storage?.get?.('plugins', []);
    usePluginsApi = false;
  }
  if (!Array.isArray(installed)) return { matched: false, changed: false };

  let matched = false;
  let changed = false;
  for (const item of installed) {
    if (!item || typeof item !== 'object') continue;
    if (!isCurrentPluginUrl(item.url || item.link)) continue;
    matched = true;
    if (item.name !== PLUGIN_NAME) {
      item.name = PLUGIN_NAME;
      changed = true;
    }
  }

  if (changed) {
    if (usePluginsApi && typeof pluginsApi?.save === 'function') pluginsApi.save();
    else Lampa?.Storage?.set?.('plugins', installed);
  }

  return { matched, changed };
}
