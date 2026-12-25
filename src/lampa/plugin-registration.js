const INSTALL_HOST = 'twoulted5-netizen.github.io';
const INSTALL_NAMES = new Map([
  ['/lampa-sync/lampa-sync.js', 'Lampa Sync'],
  ['/lampa-sync/lampa-sync-test.js', 'Lampa Sync Test']
]);

function installedPluginName(value) {
  try {
    const url = new URL(String(value || ''));
    if (url.hostname.toLowerCase() !== INSTALL_HOST) return null;
    return INSTALL_NAMES.get(url.pathname.toLowerCase()) || null;
  } catch {
    return null;
  }
}

// Lampa's manual Add plugin flow stores only { url, status }; it does not
// read @name from the JS header. Restore the appropriate channel name.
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
    const name = installedPluginName(item.url || item.link);
    if (!name) continue;
    matched = true;
    if (item.name !== name) {
      item.name = name;
      changed = true;
    }
  }

  if (changed) {
    if (usePluginsApi && typeof pluginsApi?.save === 'function') pluginsApi.save();
    else Lampa?.Storage?.set?.('plugins', installed);
  }

  return { matched, changed };
}