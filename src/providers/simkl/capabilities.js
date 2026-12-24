export const SIMKL_CAPABILITIES = Object.freeze({
  collections: Object.freeze(['movies', 'shows', 'anime']),
  statuses: Object.freeze({
    movies: Object.freeze(['plantowatch', 'completed', 'dropped']),
    shows: Object.freeze(['watching', 'plantowatch', 'hold', 'completed', 'dropped']),
    anime: Object.freeze(['watching', 'plantowatch', 'hold', 'completed', 'dropped'])
  }),
  features: Object.freeze({
    scrobbling: true,
    watchlist: true,
    history: true,
    ratings: true,
    removeFromLibrary: true
  })
});

export function simklStatusesForCollection(collection) {
  return SIMKL_CAPABILITIES.statuses[collection] || [];
}