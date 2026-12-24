export const ITEM_COLLECTIONS = Object.freeze(['movies', 'shows', 'anime']);
export const SIMKL_STATUSES = Object.freeze(['watching', 'plantowatch', 'hold', 'completed', 'dropped']);

export function assertProvider(provider) {
  if (!provider || typeof provider.id !== 'string' || !provider.id) throw new TypeError('Provider id is required');
  if (!provider.capabilities || typeof provider.request !== 'function') {
    throw new TypeError('Provider must expose capabilities and request()');
  }
  return provider;
}

export function supportsStatus(provider, collection, status) {
  const allowed = provider.capabilities.statuses?.[collection] || [];
  return allowed.includes(status);
}