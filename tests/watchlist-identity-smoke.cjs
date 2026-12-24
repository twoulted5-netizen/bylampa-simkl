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
    'simklEntryCollection', 'simklCardCollection', 'simklIdsMatch',
    'normalizeSimklMatchTitle', 'simklTitleYearMatches', 'simklWatchlistEntryMatches'
];
const context = {
    isObject: value => Boolean(value && typeof value === 'object' && !Array.isArray(value)),
    parseInteger: value => {
        const number = parseInt(value, 10);
        return Number.isFinite(number) ? number : null;
    }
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

assert.equal(context.simklCardCollection({ id: 14092, title: 'The Alan Titchmarsh Show', first_air_date: '2007-09-03' }), 'shows');
assert.equal(context.simklCardCollection({ id: 14092, title: 'Ghost in the Shell 2.0', release_date: '2008-07-12' }), 'movies');

console.log('Watchlist identity tests passed: TMDB Movie/TV namespaces, unknown namespace rejection, collection isolation, and Ghost/Alan collision.');
