'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(process.argv[2] || 'Lampa-Simkl-Watchlist.js'), 'utf8');

function extractFunction(name) {
    const marker = 'function ' + name + '(';
    const start = source.indexOf(marker);
    assert.notEqual(start, -1, 'Missing ' + marker);
    const brace = source.indexOf('{', start);
    let depth = 0;
    let quote = null;
    let escaped = false;
    for (let i = brace; i < source.length; i++) {
        const ch = source[i];
        if (quote) {
            if (escaped) escaped = false;
            else if (ch === '\\\\') escaped = true;
            else if (ch === quote) quote = null;
            continue;
        }
        if (ch === "'" || ch === '"' || ch === '`') { quote = ch; continue; }
        if (ch === '{') depth++;
        if (ch === '}' && --depth === 0) return source.slice(start, i + 1);
    }
    throw new Error('Unclosed function: ' + name);
}

const names = [
    'simklCanonicalId', 'simklItemKey', 'simklEntryCollection', 'simklCardCollection', 'lampaFavoriteCollection', 'simklIdsMatch',
    'normalizeSimklMatchTitle', 'simklTitleYearMatches', 'simklWatchlistEntryMatches',
    'favoriteTitleAliases', 'favoriteTitleKeysForLink', 'favoriteTitlesMatchKeys', 'simklFavoriteLinkMatchesCard', 'simklFavoriteLinkForCard', 'findSimklFavoriteCardByLink',
    'simklWatchlistTarget', 'restoreFullCardPosterFromFavorites', 'simklStatusFromItems', 'simklExternalIdMatchesCard', 'mediaYear', 'cardIds',
    'simklAnimeResponseDiagnostic'
];
const context = {
    isObject: value => Boolean(value && typeof value === 'object' && !Array.isArray(value)),
    cleanString: (value, maxLength) => String(value == null ? '' : value).slice(0, maxLength || 1000),
    parseInteger: value => {
        const number = parseInt(value, 10);
        return Number.isFinite(number) ? number : null;
    },
    simklFavoritesState: () => ({ links: {} }),
    cardIds: card => {
        const ids = Object.assign({}, card && card.ids || {});
        const source = String(card && card.source || '').toLowerCase();
        if ((source === 'tmdb' || source === 'cub') && card.id != null && !ids.tmdb) ids.tmdb = card.id;
        return ids;
    },
    mediaYear: card => {
        if (!card || typeof card !== 'object') return undefined;
        const year = parseInt(card.year, 10);
        if (Number.isFinite(year)) return year;
        const date = String(card.first_air_date || card.release_date || '');
        const match = date.match(/^(\d{4})/);
        return match ? parseInt(match[1], 10) : undefined;
    },
    sanitizeDiagnosticValue: value => JSON.parse(JSON.stringify(value))
};
vm.runInNewContext(names.map(extractFunction).join('\n'), context);

assert.equal(context.simklIdsMatch({ tmdb: 14092 }, { tmdb: 14092 }, 'movies', 'shows'), false,
    'TMDB Movie and TV IDs must never be treated as the same identity');
assert.equal(context.simklIdsMatch({ tmdb: 14092 }, { tmdb: 14092 }, 'movies', 'movies'), true,
    'The same TMDB Movie ID should match within the Movie namespace');
assert.equal(context.simklIdsMatch({ tmdb: 14092 }, { tmdb: 14092 }, 'shows', 'shows'), true,
    'The same TMDB TV ID should match within the TV namespace');
assert.equal(context.simklIdsMatch({ tmdb: 14092 }, { tmdb: 14092 }), false,
    'A TMDB ID without media namespace context is ambiguous');
assert.equal(context.simklIdsMatch({ imdb: 'tt1260502' }, { imdb: 'tt1260502' }, 'movies', 'shows'), false,
    'Different Simkl collections must not be conflated');

assert.equal(context.simklCanonicalId({ simkl: 39956 }), '39956',
    'The canonical Simkl ID key must be readable');
assert.equal(context.simklCanonicalId({ simkl_id: 39956 }), '39956',
    'The documented simkl_id alias must normalize to the canonical Simkl ID');
assert.equal(context.simklCanonicalId({ simkl: null, simkl_id: 39956 }), '39956',
    'A null simkl key must fall back to simkl_id');
assert.equal(context.simklIdsMatch({ simkl: 39956 }, { simkl_id: 39956 }, 'anime', 'anime'), true,
    'A link stored with ids.simkl must match an Anime response using ids.simkl_id');
assert.equal(context.simklIdsMatch({ simkl_id: 39956 }, { simkl: 39956 }, 'anime', 'anime'), true,
    'An Anime response using ids.simkl_id must match a link stored with ids.simkl');
assert.equal(context.simklIdsMatch(
    { simkl: 39956, tmdb: 14092, imdb: 'tt1260502' },
    { simkl_id: 39957, tmdb: 14092, imdb: 'tt1260502' },
    'movies', 'movies'
), false, 'Different canonical Simkl IDs must not be merged through shared external IDs');
assert.equal(context.simklItemKey({ anime: { ids: { simkl_id: 39956 } } }), '39956',
    'Delta/cache item keys must support ids.simkl_id');

const ghostTarget = {
    collection: 'anime',
    item: { ids: { tmdb: 14092 }, title: 'Ghost in the Shell', year: 2008 },
    alternateTitles: ['Ghost in the Shell']
};
const alanEntry = {
    show: { ids: { tmdb: 14092 }, title: 'The Alan Titchmarsh Show', year: 2007 },
    status: 'plantowatch'
};
assert.equal(context.simklWatchlistEntryMatches(alanEntry, ghostTarget), false,
    'A TV entry with the same numeric TMDB ID must not match an anime/movie target');

const ghostEntry = {
    movie: { ids: { tmdb: 14092 }, title: 'Ghost in the Shell', year: 2008 },
    status: 'plantowatch'
};
const ghostMovieTarget = Object.assign({}, ghostTarget, { collection: 'movies' });
assert.equal(context.simklWatchlistEntryMatches(ghostEntry, ghostMovieTarget), true,
    'The same Movie ID and media type should match');
const animeEntry = {
    anime: { ids: { simkl: 39956, tmdb: 14092 }, title: 'Ghost in the Shell 2.0', year: 2008 },
    status: 'plantowatch'
};
const animeStatusTarget = {
    collection: 'anime',
    item: { ids: { simkl: 39956, tmdb: 14092 }, title: 'Ghost in the Shell 2.0', year: 2008 },
    alternateTitles: ['Ghost in the Shell 2.0']
};
assert.equal(context.simklStatusFromItems([animeEntry], animeStatusTarget), 'plantowatch',
    'The full-card status resolver must read the status from Simkl Anime collection entries');

const animeEntryWithSimklIdAlias = {
    anime: { ids: { simkl_id: 39956, tmdb: '14092' }, title: 'A different localized title', year: 2008 },
    status: 'plantowatch'
};
assert.equal(context.simklStatusFromItems([animeEntryWithSimklIdAlias], animeStatusTarget), 'plantowatch',
    'The full-card resolver must match status when Simkl returns ids.simkl_id instead of ids.simkl');

const runtimeAnimeEntry = {
    status: 'completed',
    show: { title: 'Ghost in the Shell 2.0', year: 2008, ids: { simkl: 39956, tmdb: '14092' } },
    anime_type: 'movie'
};
assert.equal(context.simklEntryCollection(runtimeAnimeEntry), 'anime',
    'A Simkl Anime row with show plus anime_type must use the Anime namespace');
assert.equal(context.simklStatusFromItems([runtimeAnimeEntry], animeStatusTarget), 'completed',
    'The resolver must read top-level status from the factual Anime row shape');

const ghostOriginalCompleted = {
    status: 'completed',
    movie: { title: 'Ghost in the Shell', year: 2008, ids: { simkl: 39955, tmdb: '14092', imdb: 'tt1260502' } }
};
const ghost20PlanToWatch = {
    status: 'plantowatch',
    movie: { title: 'Ghost in the Shell 2.0', year: 2008, ids: { simkl: 39956, tmdb: '14092', imdb: 'tt1260502' } }
};
const ghost20Target = {
    collection: 'movies',
    item: { ids: { simkl: 39956, tmdb: '14092', imdb: 'tt1260502' }, title: 'Ghost in the Shell 2.0', year: 2008 },
    alternateTitles: ['Ghost in the Shell 2.0', 'Ghost in the Shell']
};
assert.equal(context.simklWatchlistEntryMatches(ghostOriginalCompleted, ghost20Target), false,
    'A different Simkl record must not match even when TMDB, IMDb, title/year aliases overlap');
assert.equal(context.simklWatchlistEntryMatches(ghost20PlanToWatch, ghost20Target), true,
    'The exact Ghost in the Shell 2.0 Simkl ID must match');
assert.equal(context.simklStatusFromItems([ghostOriginalCompleted, ghost20PlanToWatch], ghost20Target), 'plantowatch',
    'Ghost in the Shell 2.0 must use its own Plan to Watch status, not the original entry completed status');

assert.equal(context.simklEntryCollection({
    show: { ids: { simkl: 39957, tmdb: '14092' }, title: 'The Alan Titchmarsh Show', year: 2007 },
    status: 'plantowatch'
}), 'shows', 'A TV show row without anime_type must remain in the Shows namespace');

const diagnostic = context.simklAnimeResponseDiagnostic({
    anime: [{ anime: { ids: { simkl_id: 39956, tmdb: 14092 }, title: 'must not be exported' }, status: 'plantowatch' }],
    shows: []
}, animeStatusTarget, { had_cached_items: true, cached_item_count: 10 }, { path: '/sync/all-items/anime' });
assert.equal(JSON.stringify(diagnostic.response_arrays), JSON.stringify([
    { name: 'anime', count: 1 },
    { name: 'shows', count: 0 }
]), 'Anime response diagnostics must report wrapper arrays and counts');
assert.equal(JSON.stringify(diagnostic.candidate.ids), JSON.stringify({ simkl_id: 39956, tmdb: 14092 }),
    'Anime response diagnostics must include only bounded candidate IDs');
assert.equal(diagnostic.candidate.status_location, 'top_level');
assert.equal(diagnostic.identity_comparison.simkl_id_match, true);
assert.equal(diagnostic.identity_comparison.resolver_match, true);
assert.equal(diagnostic.identity_comparison.resolved_status, 'plantowatch');
assert.equal(diagnostic.candidate.media_keys.includes('title'), true,
    'Candidate keys should reveal shape without exporting title values');
assert.equal(JSON.stringify(diagnostic).includes('must not be exported'), false,
    'Anime response diagnostics must not export titles');

const runtimeDiagnostic = context.simklAnimeResponseDiagnostic({
    anime: [runtimeAnimeEntry]
}, animeStatusTarget, {}, { path: '/sync/all-items/anime' });
assert.equal(runtimeDiagnostic.candidate.media_key, 'show');
assert.equal(JSON.stringify(runtimeDiagnostic.candidate.ids), JSON.stringify({ simkl: 39956, tmdb: '14092' }));
assert.equal(runtimeDiagnostic.identity_comparison.resolver_match, true);
assert.equal(runtimeDiagnostic.identity_comparison.resolved_status, 'completed');

const titleMatchedDiagnostic = context.simklAnimeResponseDiagnostic({
    anime: [
        { anime: { ids: { simkl: 70001 }, title: 'Unrelated entry', year: 1999 }, status: 'completed' },
        { anime: { ids: { simkl: 39956 }, title: 'Ghost in the Shell 2.0', year: 2008 }, status: 'plantowatch' }
    ]
}, {
    collection: 'anime',
    item: { ids: { tmdb: 14092 }, title: 'Ghost in the Shell 2.0', year: 2008 },
    alternateTitles: ['Ghost in the Shell 2.0']
}, {}, {});
assert.equal(titleMatchedDiagnostic.candidate.index, 1,
    'Anime response diagnostics must select the resolver-matched row, not an unrelated first row');
assert.equal(titleMatchedDiagnostic.identity_comparison.resolver_match, true);
assert.equal(titleMatchedDiagnostic.identity_comparison.resolved_status, 'plantowatch');

assert.equal(context.simklCardCollection({ id: 14092, title: 'The Alan Titchmarsh Show', first_air_date: '2007-09-03' }), 'shows');
assert.equal(context.simklCardCollection({ id: 14092, title: 'Ghost in the Shell 2.0', release_date: '2008-07-12' }), 'movies');


const normalizedAnimeMovie = {
    id: 14092,
    source: 'tmdb',
    title: 'Ghost in the Shell 2.0',
    original_title: 'Ghost in the Shell 2.0',
    release_date: '2008-07-12'
};
const combinedTitleKeys = context.favoriteTitleKeysForLink(
    { title: 'Ghost in the Shell' },
    { title: 'Ghost in the Shell 2.0' }
);
assert.ok(combinedTitleKeys.includes('ghostintheshell') && combinedTitleKeys.includes('ghostintheshell20'),
    'A saved link must retain both Simkl and TMDB card title aliases');

const savedAnimeLink = {
    collection: 'anime',
    ids: { simkl: 39956, tmdb: 14092, imdb: 'tt1260502' },
    title_keys: ['ghostintheshell', 'ghostintheshell20'],
    year: 2008,
    lampa_collection: 'movies',
    lampa_id: 14092,
    imported: true
};
assert.equal(context.simklFavoriteLinkForCard(normalizedAnimeMovie, { 'anime:39956': savedAnimeLink }), savedAnimeLink,
    'A CUB-normalized Movie card should recover its saved Simkl Anime link by Lampa ID plus title/year');
assert.equal(context.findSimklFavoriteCardByLink(savedAnimeLink, [normalizedAnimeMovie]), normalizedAnimeMovie,
    'Reverse sync must recognize a normalized Lampa Movie card through a saved Simkl Anime link');

const refreshedFullCard = {
    id: 14092,
    source: 'cub',
    title: 'Ghost in the Shell 2.0',
    original_title: 'Ghost in the Shell 2.0',
    release_date: '2008-07-12',
    imdb_id: 'tt1260502'
};
const linkWithDifferentSavedCardId = Object.assign({}, savedAnimeLink, { lampa_id: 987654 });
assert.equal(context.simklFavoriteLinkForCard(refreshedFullCard, { 'anime:39956': linkWithDifferentSavedCardId }, true), linkWithDifferentSavedCardId,
    'A full-detail card with a refreshed Lampa ID must recover its Anime link through IMDb + namespace + year');
const refreshedAnimeCardWithoutExternalIds = Object.assign({}, refreshedFullCard, { imdb_id: undefined });
assert.equal(context.simklFavoriteLinkForCard(refreshedAnimeCardWithoutExternalIds,
    { 'anime:39956': linkWithDifferentSavedCardId }, true), linkWithDifferentSavedCardId,
    'A full-detail Anime card without IMDb/TVDB fields must recover its link through TMDB ID + Lampa namespace + exact year');
const mismatchedRefreshedCard = Object.assign({}, refreshedFullCard, { imdb_id: 'tt9999999', release_date: '2015-01-01' });
assert.equal(context.simklFavoriteLinkForCard(mismatchedRefreshedCard, { 'anime:39956': linkWithDifferentSavedCardId }, true), null,
    'A refreshed card must not attach through a mismatched external ID and year');

const legacyAnimeCard = Object.assign({}, normalizedAnimeMovie, {
    imdb_id: 'tt1260502'
});
const legacyAnimeLink = {
    collection: 'anime',
    ids: { simkl: 39956, tmdb: 14092, imdb: 'tt1260502' },
    title_keys: ['ghostintheshell'],
    year: 2008,
    lampa_id: 14092,
    imported: true
};
assert.equal(context.simklFavoriteLinkForCard(legacyAnimeCard, { 'anime:39956': legacyAnimeLink }), legacyAnimeLink,
    'A v0.4.13 link with only the Simkl title alias must still match via the retained IMDb ID');
assert.equal(context.findSimklFavoriteCardByLink(legacyAnimeLink, [legacyAnimeCard]), legacyAnimeCard,
    'Reverse sync must support v0.4.13 Anime links whose Lampa Movie type differs from Simkl collection');
const legacyAnimeExpectedMedia = {
    title: 'Ghost in the Shell',
    year: 2008,
    ids: { tmdb: 14092, imdb: 'tt1260502' }
};
const legacyWrongNamespaceCard = {
    id: 14092,
    source: 'tmdb',
    name: 'The Alan Titchmarsh Show',
    original_name: 'The Alan Titchmarsh Show',
    first_air_date: '2007-09-03'
};
assert.equal(context.findSimklFavoriteCardByLink(legacyAnimeLink,
    [legacyWrongNamespaceCard], legacyAnimeExpectedMedia), null,
    'A legacy Anime link must not resolve a same-ID TV card without a saved Lampa namespace');
context.simklFavoritesState = () => ({ links: { 'anime:39956': savedAnimeLink } });
const normalizedAnimeTarget = context.simklWatchlistTarget(normalizedAnimeMovie);
assert.equal(normalizedAnimeTarget.collection, 'anime',
    'A CUB-normalized Anime movie must still query the Simkl Anime collection');
assert.equal(normalizedAnimeTarget.item.ids.simkl, 39956,
    'The saved Simkl ID must restore identity when CUB stripped the card IDs');
assert.equal(normalizedAnimeTarget.item.ids.imdb, 'tt1260502',
    'The saved external identifiers must survive CUB normalization');
assert.equal(normalizedAnimeTarget.isMovie, false,
    'An Anime collection item must retain Simkl Anime status options after CUB normalization');
const rebasedAnimeTarget = context.simklWatchlistTarget(refreshedFullCard, true);
assert.equal(rebasedAnimeTarget.collection, 'anime',
    'The full-detail status button must continue querying Simkl Anime when the Lampa card ID changed');
assert.equal(rebasedAnimeTarget.item.ids.simkl, 39956,
    'The rebased full-detail target must restore the Simkl ID from the saved Anime link');
const wrongNamespaceCard = Object.assign({}, refreshedFullCard, {
    name: 'The Alan Titchmarsh Show', original_name: 'The Alan Titchmarsh Show',
    first_air_date: '2007-09-03', release_date: undefined
});
assert.equal(context.simklFavoriteLinkForCard(wrongNamespaceCard,
    { 'anime:39956': linkWithDifferentSavedCardId }, true), null,
    'A rebased link must not cross the Lampa Movie/TV namespace boundary');
const fullCardWithoutPoster = {
    id: 12429, source: 'tmdb', title: '5 Centimeters per Second',
    original_title: '秒速5センチメートル', release_date: '2007-03-03'
};
const savedPosterCard = {
    id: 12429, source: 'cub', title: '5 Centimeters per Second',
    original_title: '秒速5センチメートル', release_date: '2007-03-03',
    poster_path: '/saved-five-centimeters.jpg', backdrop_path: '/saved-backdrop.jpg'
};
const restoredPoster = context.restoreFullCardPosterFromFavorites(fullCardWithoutPoster, [savedPosterCard]);
assert.equal(restoredPoster.poster_path, '/saved-five-centimeters.jpg',
    'A full-detail card with no poster must inherit poster_path from its saved Watch Later card');
assert.equal(fullCardWithoutPoster.backdrop_path, '/saved-backdrop.jpg',
    'A missing backdrop must also be restored from the same unambiguous saved card');
assert.equal(context.restoreFullCardPosterFromFavorites(
    { id: 12429, source: 'tmdb', title: 'X', release_date: '2007-01-01' },
    [savedPosterCard, savedPosterCard]), null,
    'Poster restoration must refuse ambiguous duplicate candidates');
const animeStatusEntry = {
    anime: {
        ids: { simkl: 39956, tmdb: 14092, imdb: 'tt1260502' },
        title: 'Ghost in the Shell',
        year: 2008
    },
    status: 'plantowatch'
};
assert.equal(context.simklStatusFromItems([animeStatusEntry], normalizedAnimeTarget), 'plantowatch',
    'A CUB-normalized card must read its Plan to Watch status from Simkl Anime');

const wrongTitleCard = Object.assign({}, normalizedAnimeMovie, {
    title: 'The Alan Titchmarsh Show',
    original_title: 'The Alan Titchmarsh Show',
    release_date: '2007-09-03'
});
assert.equal(context.simklFavoriteLinkForCard(wrongTitleCard, { 'anime:39956': savedAnimeLink }), null,
    'A reused Lampa numeric ID must not attach an unrelated card to the saved Simkl Anime link');

console.log('Watchlist identity tests passed: TMDB Movie/TV namespaces, CUB Anime link recovery, and card identity collisions.');