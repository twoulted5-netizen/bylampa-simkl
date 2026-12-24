'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(process.argv[2]), 'utf8');
const realSetTimeout = setTimeout;

async function flush() {
    for (let i = 0; i < 20; i++) await new Promise(resolve => setImmediate(resolve));
}

// Mirror the fields retained by Lampa's Utils.clearCard() before CUB writes
// and after CUB reads. In particular, media_type, type and ids are not kept.
function cubClearCard(card) {
    const fields = [
        'poster_path', 'overview', 'release_date', 'genre_ids', 'id',
        'original_title', 'original_language', 'title', 'backdrop_path',
        'popularity', 'vote_count', 'vote_average', 'imdb_id', 'kinopoisk_id',
        'original_name', 'name', 'first_air_date', 'origin_country', 'status',
        'runtime', 'pg', 'release_quality', 'imdb_rating', 'kp_rating',
        'number_of_seasons', 'number_of_episodes', 'next_episode_to_air',
        'img', 'poster', 'background_image', 'source'
    ];
    const result = {};
    for (const key of fields) {
        if (typeof card[key] !== 'undefined') result[key] = card[key];
    }
    return result;
}

function bus() {
    const handlers = Object.create(null);
    return {
        follow(types, callback) {
            String(types).split(',').forEach(type => {
                (handlers[type] || (handlers[type] = [])).push(callback);
            });
        },
        send(type, event) {
            (handlers[type] || []).slice().forEach(callback => callback(event));
        }
    };
}

async function runScenario(locale, legacyUpgrade, cubSync, cubFailure, retryCache, cubLimited, idCollision, identityMismatch, cubStaleUpdate, replaceFailure, animeExistingMatch, animePosterRepair, animeStaleRetry, animeStatusTransition) {
    const versionHeader = source.match(/@version\s+([^\s*]+)/);
    const versionRuntime = source.match(/var VERSION = '([^']+)';/);
    assert.ok(versionHeader && versionRuntime, 'Version metadata is missing');
    assert.equal(versionHeader[1], versionRuntime[1]);

    const values = new Map();
    const storageGetCounts = new Map();
    const storageSetCounts = new Map();
    values.set('language', locale);
    values.set('bylampa_simkl_account_status', { account_id: 42, plan: 'pro' });
    values.set('bylampa_simkl_favorites_sync_v1', {
        account_id: '42',
        links: {},
        suppressed: [{ collection: 'movies', ids: { simkl: 9003, tmdb: 9004 }, active: true }],
        initial_sync_completed_at: '2026-12-20T12:00:00.000Z',
        initial_sync_account_id: '42',
        initial_sync_revision: 5
    });

    let activities = {
        all: '2026-12-23T10:00:00Z',
        tv_shows: { all: '2026-12-23T09:00:00Z', watching: null, plantowatch: null, hold: null, completed: null, dropped: null, removed_from_list: null },
        movies: { all: '2026-12-23T09:30:00Z', watching: null, plantowatch: '2026-12-23T09:30:00Z', hold: null, completed: null, dropped: null, removed_from_list: null },
        anime: { all: '2026-12-23T09:00:00Z', watching: null, plantowatch: null, hold: null, completed: null, dropped: null, removed_from_list: null }
    };
    const previousActivities = JSON.parse(JSON.stringify(activities));
    if (!retryCache && !animeStaleRetry) {
        activities.all = '2026-12-23T11:00:00Z';
        activities.movies.plantowatch = '2026-12-23T11:00:00Z';
    }

    const animeTransitionEntry = {
        status: 'plantowatch',
        show: {
            ids: { simkl: 37317, tmdb: 12429, imdb: 'tt0876563' },
            title: 'Ponyo',
            original_title: '崖の上のポニョ',
            year: 2008
        },
        anime_type: 'movie'
    };

    const ghostAnimeEntry = {
        status: 'plantowatch',
        show: {
            ids: { simkl: 39956, tmdb: 14092, imdb: 'tt1260502' },
            title: 'Ghost in the Shell',
            original_title: 'Ghost in the Shell',
            year: 2008
        },
        anime_type: 'movie'
    };

    const movie = {
        movie: {
            ids: { simkl: 9001, tmdb: 9002 },
            title: 'Remote Planned Movie',
            original_title: 'Remote Planned Movie',
            year: 2024
        },
        status: 'plantowatch'
    };
    const hiddenMovie = {
        movie: {
            ids: { simkl: 9003, tmdb: 9004 },
            title: 'Locally Hidden Movie',
            original_title: 'Locally Hidden Movie',
            year: 2023
        },
        status: 'plantowatch'
    };
    let deltaItems = { shows: [], movies: [movie, hiddenMovie], anime: [] };
    values.set('bylampa_simkl_watchlist_cache_v1', {
        remote_activity_snapshot: previousActivities,
        activity_tv_shows: previousActivities.tv_shows,
        activity_movies: previousActivities.movies,
        activity_anime: previousActivities.anime,
        shows: [], movies: [], anime: []
    });
    {
        values.set('bylampa_simkl_remote_watchlist_sync_v1', {
            account_id: legacyUpgrade ? '99' : '42',
            remote_activity_snapshot: previousActivities,
            shows: [], movies: legacyUpgrade ? [{ movie: { ids: { simkl: 999999 }, status: 'plantowatch' } }] : [], anime: []
        });
    }
    if (retryCache) {
        values.get('bylampa_simkl_favorites_sync_v1').links['movies:9001'] = {
            collection: 'movies',
            ids: { simkl: 9001, tmdb: 9002 },
            lampa_id: 9002,
            imported: true
        };
        values.get('bylampa_simkl_remote_watchlist_sync_v1').movies = [movie];
    }
    if (animeStaleRetry) {
        const state = values.get('bylampa_simkl_favorites_sync_v1');
        state.links['anime:39956'] = {
            collection: 'anime',
            ids: { simkl: 39956, tmdb: 14092, imdb: 'tt1260502' },
            lampa_collection: 'movies',
            lampa_id: 14092,
            imported: true
        };
        const legacyRemoteCache = values.get('bylampa_simkl_remote_watchlist_sync_v1');
        legacyRemoteCache.anime = [ghostAnimeEntry];
        // The primary cache is newer for Anime but lacks Movies/activity metadata.
        // Migration must preserve Completed while filling only the missing fields.
        legacyRemoteCache.movies = [hiddenMovie];
        legacyRemoteCache.activity_movies = previousActivities.movies;
        legacyRemoteCache.activity_anime = previousActivities.anime;
        values.set('bylampa_simkl_watchlist_cache_v1', {
            account_id: '42',
            shows: [],
            anime: [{
                status: 'completed',
                show: ghostAnimeEntry.show,
                anime_type: 'movie'
            }]
        });
        deltaItems.anime = [{
            status: 'completed',
            show: ghostAnimeEntry.show,
            anime_type: 'movie'
        }];
        deltaItems.shows = [];
        deltaItems.movies = [];
    }
    if (animeStatusTransition) {
        activities.anime.plantowatch = '2026-12-23T11:00:00Z';
        deltaItems.anime = [animeTransitionEntry];
    }

    let now = Date.parse('2026-12-23T20:00:00Z');
    class FakeDate extends Date {
        constructor(...args) { super(...(args.length ? args : [now])); }
        static now() { return now; }
    }

    const apiCalls = [];
    const tmdbCalls = [];
    const laterCards = [];
    const cubApiCalls = [];
    let pendingCubCard = null;
    let cubTrackerRow = {
        key: 'account_bookmarks_sync',
        value: { version: 1, time: now },
        time: now
    };
    if (idCollision) {
        laterCards.push({ id: 9002, source: 'tmdb', title: 'Unrelated Existing Movie', original_title: 'Unrelated Existing Movie', release_date: '2021-04-01' });
    }
    if (identityMismatch) {
        laterCards.push({
            id: 14092,
            source: 'tmdb',
            title: 'The Alan Titchmarsh Show',
            original_title: 'The Alan Titchmarsh Show',
            first_air_date: '2007-09-03'
        });
        deltaItems = {
            shows: [],
            movies: [],
            anime: [{
                anime: {
                    ids: { simkl: 39956, tmdb: 14092, imdb: 'tt1260502' },
                    title: 'Ghost in the Shell',
                    original_title: 'Ghost in the Shell',
                    year: 2008
                },
                status: 'plantowatch'
            }]
        };
    }
    if (animeExistingMatch) {
        laterCards.push({
            id: 12429,
            source: 'tmdb',
            title: 'Ponyo',
            original_title: '崖の上のポニョ',
            release_date: '2008-07-19'
        });
        deltaItems = {
            shows: [],
            movies: [],
            anime: [{
                anime: {
                    ids: { simkl: 37317, tmdb: 12429, imdb: 'tt0876563' },
                    title: 'Ponyo',
                    original_title: '崖の上のポニョ',
                    year: 2008
                },
                status: 'plantowatch'
            }]
        };
    }
    if (animePosterRepair) {
        laterCards.push({
            id: 12429, source: 'tmdb', title: 'Ponyo',
            original_title: '崖の上のポニョ', release_date: '2008-07-19',
            poster_path: '/old-poster.jpg'
        });
        values.get('bylampa_simkl_favorites_sync_v1').links['anime:37317'] = {
            collection: 'anime', ids: { simkl: 37317, tmdb: 12429, imdb: 'tt0876563' },
            title_keys: ['gake no ue no ponyo'], year: 2008,
            lampa_collection: 'movies', lampa_id: 12429, imported: true,
            poster_path: '/old-poster.jpg', poster_checked_at: 0
        };
        deltaItems = {
            shows: [], movies: [],
            anime: [{ anime: { ids: { simkl: 37317, tmdb: 12429, imdb: 'tt0876563' },
                title: 'Gake no Ue no Ponyo', original_title: '崖の上のポニョ', year: 2008, anime_type: 'movie' }, status: 'plantowatch' }]
        };
    }
    if (animeStaleRetry) {
        laterCards.push({
            id: 14092,
            source: 'tmdb',
            title: 'Ghost in the Shell 2.0',
            original_title: 'Ghost in the Shell 2.0',
            release_date: '2008-07-12'
        });
        laterCards.push({
            id: 14092,
            source: 'tmdb',
            name: 'The Alan Titchmarsh Show',
            original_name: 'The Alan Titchmarsh Show',
            first_air_date: '2007-09-03'
        });
        laterCards.push({
            id: 99999,
            source: 'tmdb',
            title: 'User-owned Later card',
            original_title: 'User-owned Later card',
            release_date: '2020-01-01'
        });
    }
    const favoriteListener = bus();
    const appListener = bus();
    const playerListener = bus();
    const scheduled = [];
    const settingsParams = [];
    let playerData = null;
    let favoriteAddCount = 0;
    let favoriteRemoveCount = 0;
    let failGhostAddOnce = Boolean(identityMismatch && replaceFailure);

    function testSetTimeout(callback, delay) {
        if (delay === 1200000 || delay === 1800 || delay === 5000 || delay === 15000) {
            const timer = { callback, delay, unref() {} };
            scheduled.push(timer);
            return timer;
        }
        return realSetTimeout(callback, delay);
    }

    const accountApi = {
        load(path, params, post) {
            cubApiCalls.push({ path, post });
            if (path === 'bookmarks/remove') {
                if (cubFailure) return Promise.reject(Object.assign(new Error('Simulated CUB bookmark removal failure'), { status: 403, decode_code: 403 }));
                return Promise.resolve({ secuses: true });
            }
            if (path === 'bookmarks/add') {
                if (cubFailure) return Promise.reject(Object.assign(new Error('Simulated CUB bookmark write failure'), { status: 403, decode_code: 403 }));
                if (cubLimited) return Promise.resolve({ limited: true, message: 'Premium required' });
                try { pendingCubCard = JSON.parse(post && post.data || '{}'); }
                catch (error) { pendingCubCard = null; }
                return Promise.resolve({
                    secuses: true,
                    bookmark: {
                        id: 7001,
                        type: post && post.type || 'wath',
                        card_id: post && post.card_id || 0,
                        data: post && post.data || '{}'
                    },
                    write: cubStaleUpdate ? 'update' : 'insert'
                });
            }
            if (String(path).indexOf('bookmarks/changelog') === 0) {
                if (cubStaleUpdate) return Promise.resolve({
                    changelog: [{
                        action: 'update',
                        entity_id: 7001,
                        updated_at: '2026-12-23T20:00:00Z',
                        type: 'wath',
                        data: JSON.stringify(pendingCubCard || {})
                    }],
                    version: 2
                });
                return Promise.resolve({ changelog: [], version: 1 });
            }
            if (path === 'bookmarks/dump' && cubStaleUpdate) {
                return Promise.resolve(JSON.stringify({
                    bookmarks: [{
                        id: 7001,
                        type: 'wath',
                        card_id: pendingCubCard && pendingCubCard.id,
                        data: JSON.stringify(pendingCubCard || {})
                    }],
                    version: 2
                }));
            }
            return Promise.resolve({});
        }
    };

    if (cubSync) {
        // Simulate Lampa's internal Account.Bookmarks subscriber. It receives the
        // Favorite.listener event, sends bookmarks/add, then refreshes local cache.
        favoriteListener.follow('add,added', event => {
            if (!event || event.where !== 'wath') return;
            const storedCard = cubClearCard(event.card);
            const post = {
                type: event.where,
                data: JSON.stringify(storedCard),
                card_id: event.card.id,
                id: 0
            };
            accountApi.load('bookmarks/add', {}, post).then(response => {
                if (response && response.limited) return;
                setImmediate(() => {
                    if (cubStaleUpdate) {
                        accountApi.load('bookmarks/changelog?since=1').then(() => {
                            // Lampa's changelog handler ignores action=update when the
                            // bookmark is absent from its local cache.
                            appListener.send('state:changed', {
                                target: 'favorite', reason: 'update', method: 'add', type: event.where, card: storedCard
                            });
                        });
                        return;
                    }
                    const current = laterCards.find(item => String(item.id) === String(storedCard.id));
                    if (!current) {
                        laterCards.push(storedCard);
                        favoriteAddCount++;
                    }
                    else Object.assign(current, storedCard);
                    appListener.send('state:changed', {
                        target: 'favorite', reason: 'update', method: 'add', type: event.where, card: storedCard
                    });
                });
            }).catch(() => {});
        });
        favoriteListener.follow('remove', event => {
            if (!event || event.where !== 'wath' || event.method !== 'id') return;
            accountApi.load('bookmarks/remove', {}, {
                type: 'wath', card_id: event.card && event.card.id, id: 7001
            }).then(() => {
                setImmediate(() => {
                    const index = laterCards.findIndex(item => String(item.id) === String(event.card && event.card.id));
                    if (index >= 0) {
                        laterCards.splice(index, 1);
                        favoriteRemoveCount++;
                    }
                    appListener.send('state:changed', {
                        target: 'favorite', reason: 'update', method: 'remove', type: event.where, card: event.card
                    });
                });
            }).catch(() => {});
        });
    }

    function fakeIndexedDb() {
        return {
            open(name) {
                assert.equal(name, 'lampa_cache');
                const request = {};
                setImmediate(() => {
                    const db = {
                        objectStoreNames: { contains(store) { return store === 'other'; } },
                        transaction(stores, mode) {
                            assert.equal(Array.from(stores).join(','), 'other');
                            assert.equal(mode, 'readwrite');
                            let pending = 0;
                            let ready = false;
                            let completed = false;
                            const tx = {};
                            function maybeComplete() {
                                if (!ready || pending || completed) return;
                                completed = true;
                                setImmediate(() => tx.oncomplete && tx.oncomplete({ target: tx }));
                            }
                            const store = {
                                get(key) {
                                    assert.equal(key, 'account_bookmarks_sync');
                                    const getRequest = {};
                                    pending++;
                                    setImmediate(() => {
                                        getRequest.result = cubTrackerRow;
                                        if (getRequest.onsuccess) getRequest.onsuccess({ target: { result: cubTrackerRow } });
                                        pending--;
                                        maybeComplete();
                                    });
                                    return getRequest;
                                },
                                put(row) {
                                    const putRequest = {};
                                    pending++;
                                    setImmediate(() => {
                                        cubTrackerRow = row;
                                        if (putRequest.onsuccess) putRequest.onsuccess({ target: { result: row } });
                                        pending--;
                                        maybeComplete();
                                    });
                                    return putRequest;
                                }
                            };
                            tx.objectStore = function (name) {
                                assert.equal(name, 'other');
                                return store;
                            };
                            setImmediate(() => {
                                ready = true;
                                maybeComplete();
                            });
                            return tx;
                        },
                        close() {}
                    };
                    request.result = db;
                    if (request.onsuccess) request.onsuccess({ target: { result: db } });
                });
                return request;
            }
        };
    }

    const Favorite = {
        listener: favoriteListener,
        get(params) {
            return params && params.type === 'wath' ? laterCards.slice() : [];
        },
        add(type, card) {
            assert.equal(type, 'wath');
            if (failGhostAddOnce && card && card.title === 'Ghost in the Shell 2.0') {
                failGhostAddOnce = false;
                throw new Error('Simulated Lampa add failure for rollback test');
            }
            favoriteListener.send('add', { where: type, card });
            if (!cubSync) {
                if (!laterCards.some(item => String(item.id) === String(card.id))) {
                    laterCards.push(card);
                    favoriteAddCount++;
                }
                appListener.send('state:changed', {
                    target: 'favorite', reason: 'update', method: 'add', type, card
                });
            }
        },
        remove(type, card) {
            assert.equal(type, 'wath');
            if (!cubSync) {
                const index = laterCards.findIndex(item => String(item.id) === String(card.id));
                if (index >= 0) {
                    laterCards.splice(index, 1);
                    favoriteRemoveCount++;
                }
                appListener.send('state:changed', {
                    target: 'favorite', reason: 'update', method: 'remove', type, card
                });
            }
            favoriteListener.send('remove', { where: type, method: 'id', card });
        }
    };

    const Lampa = {
        Storage: {
            get(key, fallback) {
                storageGetCounts.set(key, (storageGetCounts.get(key) || 0) + 1);
                return values.has(key) ? values.get(key) : fallback;
            },
            set(key, value) {
                storageSetCounts.set(key, (storageSetCounts.get(key) || 0) + 1);
                values.set(key, value);
            }
        },
        SettingsApi: {
            removeComponent() {},
            addComponent() {},
            addParam(param) { settingsParams.push(param); },
            getParam() { return []; }
        },
        Manifest: { plugins: [] },
        Listener: appListener,
        Favorite,
        Account: cubSync ? {
            Permit: { sync: true },
            Api: accountApi,
            hasPremium() { return 0; },
            Bookmarks: {
                update(callback) {
                    if (cubStaleUpdate && Number(cubTrackerRow && cubTrackerRow.value && cubTrackerRow.value.time) === 0) {
                        accountApi.load('bookmarks/dump', { dataType: 'text' }).then(raw => {
                            const dump = JSON.parse(raw);
                            (dump.bookmarks || []).forEach(row => {
                                if (row.type !== 'wath') return;
                                let card = row.data;
                                if (typeof card === 'string') card = JSON.parse(card);
                                if (!card || card.id === null || typeof card.id === 'undefined') return;
                                const current = laterCards.find(item => String(item.id) === String(card.id));
                                if (!current) {
                                    laterCards.push(card);
                                    favoriteAddCount++;
                                }
                                else Object.assign(current, card);
                            });
                            cubTrackerRow.value.time = Date.now();
                            cubTrackerRow.value.version = dump.version;
                            if (callback) callback();
                        }, () => { if (callback) callback(); });
                        return;
                    }
                    accountApi.load('bookmarks/changelog?since=0').then(result => {
                        if (cubStaleUpdate) {
                            (result.changelog || []).forEach(change => {
                                if (change.action !== 'update') return;
                                const current = laterCards.find(item => String(item.id) === String(change.card_id));
                                if (current && change.data) Object.assign(current, JSON.parse(change.data));
                            });
                        }
                        if (callback) callback();
                    }, () => { if (callback) callback(); });
                }
            }
        } : undefined,
        Player: {
            listener: playerListener,
            playdata() { return playerData; }
        },
        Activity: { active() { return null; } },
        Api: {
            sources: {
                tmdb: {
                    get(method, params, oncomplete, onerror) {
                        tmdbCalls.push(method);
                        if (method === 'movie/12429') {
                            oncomplete({
                                id: 12429,
                                source: 'tmdb',
                                media_type: 'movie',
                                title: 'Ponyo',
                                original_title: '崖の上のポニョ',
                                release_date: '2008-07-19',
                                poster_path: '/new-poster.jpg',
                                imdb_id: 'tt0876563'
                            });
                        }
                        else if (method === 'movie/9002') {
                            oncomplete({
                                id: 9002,
                                source: 'tmdb',
                                media_type: 'movie',
                                title: 'Remote Planned Movie',
                                original_title: 'Remote Planned Movie',
                                release_date: '2024-06-01'
                            });
                        }
                        else if (method === 'tv/14092') {
                            oncomplete({
                                id: 14092,
                                source: 'tmdb',
                                media_type: 'tv',
                                name: 'The Alan Titchmarsh Show',
                                original_name: 'The Alan Titchmarsh Show',
                                first_air_date: '2007-09-03'
                            });
                        }
                        else if (method === 'movie/14092') {
                            oncomplete({
                                id: 14092,
                                source: 'tmdb',
                                media_type: 'movie',
                                title: 'Ghost in the Shell 2.0',
                                original_title: 'Ghost in the Shell 2.0',
                                release_date: '2008-07-12',
                                imdb_id: 'tt1260502'
                            });
                        }
                        else onerror(new Error('Unexpected TMDB request: ' + method));
                    }
                }
            }
        },
        Noty: { show() {} },
        Select: { show() {} },
        Controller: { enabled() { return { name: 'content' }; }, toggle() {} },
        Modal: {
            open(options) {
                const wanted = identityMismatch ? 'replace' : (idCollision ? 'keep' : 'later');
                const labels = locale === 'ru_RU'
                    ? { replace: 'Заменить текущую', keep: 'Оставить текущую', later: 'Позже' }
                    : { replace: 'Replace current card', keep: 'Keep current card', later: 'Later' };
                const button = (options && options.buttons || []).find(item => item.name === labels[wanted]);
                if (button) button.onSelect();
                else if (options && typeof options.onBack === 'function') options.onBack();
            },
            close() {}
        }
    };

    const mainPlugin = {
        api: {
            version: 2,
            isConnected() { return true; },
            search() { return Promise.resolve([]); },
            request(method, apiPath) {
                apiCalls.push({ method, path: apiPath });
                if (method === 'GET' && apiPath === '/sync/activities') {
                    return Promise.resolve(JSON.parse(JSON.stringify(activities)));
                }
                if (method === 'GET' && /^\/sync\/all-items\/(shows|movies|anime)$/.test(apiPath)) {
                    const type = apiPath.split('/').pop();
                    return Promise.resolve({ [type]: JSON.parse(JSON.stringify(deltaItems[type])) });
                }
                if (method === 'GET' && apiPath.indexOf('/sync/all-items?date_from=') === 0) {
                    return Promise.resolve(JSON.parse(JSON.stringify(deltaItems)));
                }
                if (method === 'GET' && apiPath === '/sync/all-items?extended=simkl_ids_only') {
                    const ids = {};
                    Object.keys(deltaItems).forEach(type => {
                        ids[type] = deltaItems[type].map(entry => {
                            const media = entry.movie || entry.show || entry.anime;
                            return { [entry.movie ? 'movie' : entry.show ? 'show' : 'anime']: { ids: { simkl: media.ids.simkl } } };
                        });
                    });
                    return Promise.resolve(ids);
                }
                return Promise.reject(new Error('Unexpected Simkl request: ' + method + ' ' + apiPath));
            }
        }
    };

    const quietConsole = { log() {}, warn() {}, error() {} };
    const window = {
        Lampa,
        indexedDB: cubStaleUpdate ? fakeIndexedDb() : undefined,
        __bylampaSimkl: mainPlugin,
        appready: true,
        console: quietConsole,
        addEventListener() {}
    };
    const context = {
        window,
        Lampa,
        $: function () { return { text() { return this; } }; },
        console: quietConsole,
        Date: FakeDate,
        setTimeout: testSetTimeout,
        clearTimeout() {}
    };

    vm.runInNewContext(source, context, { timeout: 3000 });
    await new Promise(resolve => realSetTimeout(resolve, 950));
    assert.equal(window.__bylampa_simkl_watchlist_plugin.state, 'initialized');

    const pollTimer = scheduled.find(timer => timer.delay === 1200000);
    assert.ok(pollTimer, '20-minute remote activity poll was not scheduled');
    if (animeStaleRetry) {
        const retrySetting = settingsParams.find(item => item.param && item.param.name === 'bylampa_simkl_watchlist_remote_retry');
        assert.ok(retrySetting && typeof retrySetting.onChange === 'function', 'Manual remote retry setting was not registered');
        retrySetting.onChange();
        const migratedCache = values.get('bylampa_simkl_watchlist_cache_v1');
        assert.equal(migratedCache.anime[0].status, 'completed',
            'Same-account migration must preserve the newer canonical Anime status');
        assert.equal(migratedCache.movies[0].movie.ids.simkl, 9003,
            'Same-account migration must fill a missing canonical collection from legacy data');
        assert.equal(migratedCache.remote_activity_snapshot.all, previousActivities.all,
            'Same-account migration must restore the global activity snapshot');
        assert.deepEqual(migratedCache.activity_movies, previousActivities.movies,
            'Same-account migration must restore per-collection activity metadata');
        assert.equal(migratedCache.legacy_remote_watchlist_migrated_account_id, '42',
            'Migration marker must be scoped to the active account');
        assert.equal(storageGetCounts.get('bylampa_simkl_remote_watchlist_sync_v1'), 1,
            'The legacy cache must be read only once for this account');
        assert.equal(storageSetCounts.get('bylampa_simkl_remote_watchlist_sync_v1') || 0, 0,
            'The plugin must never write to the legacy cache');
        await flush();
        assert.deepEqual(apiCalls.map(call => call.path), [
            '/sync/activities',
            '/sync/all-items/shows',
            '/sync/all-items/movies',
            '/sync/all-items/anime'
        ], 'Manual retry must force a complete Simkl pull when activity timestamps are unchanged');
        assert.equal(values.get('bylampa_simkl_watchlist_cache_v1').anime[0].status, 'completed',
            'Manual retry must replace the canonical Anime data with the full response');
        if (cubFailure) {
            scheduled.filter(timer => timer.delay === 15000).forEach(timer => timer.callback());
            await flush();
            assert.equal(favoriteRemoveCount, 0, 'An unconfirmed CUB remove must not count as successful');
            assert.equal(laterCards.length, 3, 'The linked, wrong-namespace, and unlinked Later cards must remain after remove failure');
            assert.ok(laterCards.some(card => card.id === 14092 && card.title === 'Ghost in the Shell 2.0'));
            assert.ok(laterCards.some(card => card.first_air_date), 'A same-ID card in the wrong namespace must remain untouched');
            assert.ok(laterCards.some(card => card.id === 99999), 'An unlinked Later card must remain untouched');
            assert.ok(values.get('bylampa_simkl_favorites_sync_v1').links['anime:39956'],
                'The Ghost in the Shell link must remain after an unconfirmed CUB remove');
            const failureEvents = values.get('bylampa_simkl_watchlist_diagnostics_v1') || [];
            assert.ok(failureEvents.some(item => item.event === 'favorites.remote_lampa_remove_unconfirmed'),
                'The failed removal must be recorded as retryable');
            return { locale, version: versionRuntime[1], cubRemoveFailurePreservesLink: true };
        }
        assert.equal(favoriteRemoveCount, 1, 'Fresh completed Anime item must remove its linked Later card');
        assert.equal(laterCards.length, 2, 'Only the linked Anime Movie must be removed from Later');
        assert.ok(laterCards.some(card => card.id === 99999), 'An unlinked pre-existing Later card must remain untouched');
        assert.ok(laterCards.some(card => card.first_air_date), 'A same-ID card in the wrong namespace must remain untouched');
        assert.equal(values.get('bylampa_simkl_favorites_sync_v1').links['anime:39956'], undefined,
            'The Ghost in the Shell Simkl link must be removed after confirmed reconciliation');
        assert.ok(laterCards.every(card => card.id !== 14092 || card.first_air_date),
            'The same-ID TV namespace card must remain while the linked Movie card is removed');
        const legacyReadCount = storageGetCounts.get('bylampa_simkl_remote_watchlist_sync_v1');
        retrySetting.onChange();
        assert.equal(storageGetCounts.get('bylampa_simkl_remote_watchlist_sync_v1'), legacyReadCount,
            'After migration the legacy cache must remain inert and must not be read again');
        await flush();
        return { locale, version: versionRuntime[1], cachedAnimeStatusRetryRemovedLinkedCard: true, sameAccountCacheMigration: true };
    }
    playerData = { title: 'Currently Playing' };
    playerListener.send('start', {});
    pollTimer.callback();
    await flush();

    assert.deepEqual(
        apiCalls.map(call => call.path),
        ['/sync/activities'],
        'During playback the plugin must issue only the light activity request'
    );
    assert.equal(tmdbCalls.length, 0, 'TMDB resolution must not run during playback');
    assert.equal(laterCards.length, idCollision || identityMismatch || animeExistingMatch || animePosterRepair
        ? 1 : (animeStaleRetry ? 2 : 0), 'Lampa Later must not be modified during playback');

    playerData = null;
    playerListener.send('destroy', {});
    const resumeTimer = scheduled.filter(timer => timer.delay === 1800).pop();
    assert.ok(resumeTimer, 'Player close must schedule deferred reconciliation');
    resumeTimer.callback();
    await flush();

    if (animePosterRepair) {
        assert.deepEqual(tmdbCalls, ['movie/12429', 'tv/12429'],
            'A saved Anime card with an unverified poster must be checked against the cached TMDB card once');
        assert.equal(favoriteRemoveCount, 1, 'Stale CUB card must be removed before replacement');
        assert.equal(favoriteAddCount, 1, 'The resolved TMDB card must be reinserted after CUB confirms removal');
        assert.deepEqual(cubApiCalls.map(call => call.path).filter(path => path === 'bookmarks/remove' || path === 'bookmarks/add'),
            ['bookmarks/remove', 'bookmarks/add'],
            'Poster repair must force a CUB remove followed by an insert, not update the stale bookmark');
        assert.equal(laterCards.length, 1);
        assert.equal(laterCards[0].poster_path, '/new-poster.jpg');
        assert.equal(laterCards[0].title, 'Ponyo');
        const repairedLink = values.get('bylampa_simkl_favorites_sync_v1').links['anime:37317'];
        assert.equal(repairedLink.poster_path, '/new-poster.jpg');
        assert.ok(repairedLink.poster_checked_at > 0, 'Poster verification timestamp must be persisted');
        const repairEvents = values.get('bylampa_simkl_watchlist_diagnostics_v1') || [];
        assert.ok(repairEvents.some(item => item.event === 'favorites.remote_anime_poster_repaired'));
        return { locale, version: versionRuntime[1], cubAnimePosterRepairByRemoveAndInsert: true };
    }

    if (animeExistingMatch) {
        assert.deepEqual(tmdbCalls, [],
            'An Anime item already present as the same Lampa Movie card must match without TMDB resolution');
        assert.equal(favoriteAddCount, 0, 'An already-present Anime Movie must not be duplicated');
        assert.equal(favoriteRemoveCount, 0, 'Matching an existing Anime Movie must not replace the local card');
        assert.equal(laterCards.length, 1);
        assert.equal(laterCards[0].title, 'Ponyo');
        const events = values.get('bylampa_simkl_watchlist_diagnostics_v1') || [];
        assert.equal(events.some(item => item.event === 'favorites.remote_plan_to_watch_id_collision'), false,
            'A matching Anime Movie must not be reported as an ID collision');
        assert.equal(events.some(item => item.event === 'favorites.remote_plan_to_watch_imported'), false,
            'A matching Anime Movie must not be re-imported');
        return { locale, version: versionRuntime[1], existingAnimeMovieMatchedByTitleAndYear: true };
    }

    if (retryCache) {
        assert.deepEqual(apiCalls.map(call => call.path), ['/sync/activities'],
            'A missing local card must be retried from the cached Simkl list even when activity timestamps are unchanged');
        assert.deepEqual(tmdbCalls, ['movie/9002']);
        assert.equal(favoriteAddCount, 1, 'Cached Plan to Watch item was not retried exactly once');
        assert.equal(laterCards.length, 1);
        assert.equal(laterCards[0].id, 9002);
        assert.equal(values.get('bylampa_simkl_favorites_sync_v1').links['movies:9001'].imported, true);
        return { locale, version: versionRuntime[1], cachedImportRetriedWithoutActivityChange: true };
    }

    if (legacyUpgrade) {
        assert.deepEqual(apiCalls.filter(call => /^\/sync\/all-items\/(shows|movies|anime)$/.test(call.path))
            .map(call => call.path),
            ['/sync/all-items/shows', '/sync/all-items/movies', '/sync/all-items/anime'],
            'An account upgraded from v0.4.4 must create one full baseline after playback');
        assert.equal(apiCalls.some(call => call.path.indexOf('/sync/all-items?date_from=') === 0), false,
            'The upgrade baseline must not also request a delta');
    }
    else {
        assert.ok(apiCalls.some(call => call.path === '/sync/all-items?date_from=2026-12-23T10%3A00%3A00Z'),
            'After playback the plugin must request the global multi-type delta from the saved timestamp');
        assert.equal(apiCalls.some(call => /^\/sync\/all-items\/(shows|movies|anime)$/.test(call.path)), false,
            'Delta sync must not download three separate full collection lists');
    }
    if (identityMismatch && replaceFailure) {
        assert.equal(tmdbCalls.join(','), 'movie/14092,tv/14092');
        assert.equal(favoriteAddCount, 1, 'A failed replacement must attempt to restore the previous Lampa card');
        assert.equal(favoriteRemoveCount, 1, 'The conflicting card must be removed before replacement');
        assert.equal(laterCards.length, 1);
        assert.equal(laterCards[0].title, 'The Alan Titchmarsh Show',
            'When adding the Simkl card fails, the original Lampa card must be restored');
        const mismatchEvents = values.get('bylampa_simkl_watchlist_diagnostics_v1') || [];
        const failedReplacement = mismatchEvents.find(item => item.event === 'favorites.remote_plan_to_watch_collision_replace_failed');
        assert.ok(failedReplacement, 'The failed replacement must be logged');
        assert.equal(failedReplacement.details.replacement_restored, true);
        assert.equal(failedReplacement.details.rollback_failed, false);
        return { locale, version: versionRuntime[1], collisionReplacementRollbackVerified: true };
    }

    if (identityMismatch) {
        assert.equal(tmdbCalls.join(','), 'movie/14092,tv/14092');
        assert.equal(favoriteAddCount, 1, 'Choosing replacement must add the resolved Ghost in the Shell card');
        assert.equal(favoriteRemoveCount, 1, 'Choosing replacement must remove only the conflicting Lampa card first');
        assert.equal(laterCards.length, 1, 'Watch Later must contain exactly one card for the colliding numeric ID');
        assert.equal(laterCards[0].title, 'Ghost in the Shell 2.0');
        if (cubSync) {
            assert.ok(cubApiCalls.some(call => call.path === 'bookmarks/add'),
                'The CUB replacement test must pass through the bookmarks API');
            assert.equal(Object.prototype.hasOwnProperty.call(laterCards[0], 'media_type'), false,
                'CUB readback must strip media_type as Lampa Utils.clearCard does');
            assert.equal(Object.prototype.hasOwnProperty.call(laterCards[0], 'ids'), false,
                'CUB readback must strip plugin-only external IDs');
        }
        else {
            assert.equal(cubApiCalls.length, 0, 'The local replacement test must not make CUB requests');
        }
        const mismatchEvents = values.get('bylampa_simkl_watchlist_diagnostics_v1') || [];
        const mismatchText = JSON.stringify(mismatchEvents);
        assert.ok(mismatchText.includes('favorites.remote_plan_to_watch_id_collision'),
            'A movie/TV numeric-ID collision must be recorded explicitly');
        assert.ok(mismatchText.includes('favorites.remote_plan_to_watch_collision_replaced'),
            'The explicit replacement choice must be recorded');
        assert.ok(mismatchText.includes('Ghost in the Shell 2.0'));
        assert.ok(mismatchText.includes('The Alan Titchmarsh Show'));
        assert.ok(mismatchText.includes('tt1260502'), 'The movie endpoint must be selected by the matching IMDb ID');
        return {
            locale,
            version: versionRuntime[1],
            animeMovieTvIdCollisionResolvedByExplicitReplacement: true,
            cubRoundTripStripsAnimeMetadata: Boolean(cubSync)
        };
    }

    if (idCollision) {
        assert.deepEqual(tmdbCalls, ['movie/9002']);
        assert.equal(favoriteAddCount, 0, 'An ID collision must not overwrite the existing Lampa card');
        assert.equal(laterCards.length, 1);
        assert.equal(laterCards[0].title, 'Unrelated Existing Movie');
        assert.equal(cubApiCalls.length, 0, 'Keeping the existing card must not write to CUB');
        const events = values.get('bylampa_simkl_watchlist_diagnostics_v1') || [];
        const eventText = JSON.stringify(events);
        assert.ok(eventText.includes('favorites.remote_plan_to_watch_id_collision'),
            'An ID collision must be recorded in diagnostics');
        assert.ok(eventText.includes('favorites.remote_plan_to_watch_collision_kept'),
            'The explicit keep choice must be recorded');
        const syncState = values.get('bylampa_simkl_favorites_sync_v1');
        assert.ok(syncState.suppressed.some(item => item.collection === 'movies' && String(item.ids.tmdb) === '9002'),
            'Keeping the current card must suppress repeated imports of this Simkl item');
        return { locale, version: versionRuntime[1], conflictingCardKeptAndImportSuppressed: true };
    }

    assert.deepEqual(tmdbCalls, animeStatusTransition
        ? ['movie/9002', 'movie/12429', 'tv/12429']
        : ['movie/9002']);
    if (cubSync && !cubFailure && !cubLimited) {
        const cubEvents = values.get('bylampa_simkl_watchlist_diagnostics_v1') || [];
        const cubText = JSON.stringify(cubEvents);
        assert.ok(cubText.includes('favorites.cub_bookmark_api_resolved'),
            'A successful CUB bookmark write must be recorded');
        assert.ok(cubText.includes('The Remote Planned Movie') || cubText.includes('Remote Planned Movie'),
            'The CUB response summary must include the returned bookmark card title');
        assert.ok(cubText.includes(cubStaleUpdate ? '"write":"update"' : '"write":"insert"'),
            'The CUB response summary must include the write result');
    }
    if (cubStaleUpdate) {
        const confirmationTimer = scheduled.filter(timer => timer.delay === 15000).pop();
        assert.ok(confirmationTimer, 'CUB write=update must wait for local confirmation');
        confirmationTimer.callback();
        await flush();
        assert.equal(favoriteAddCount, 1, 'A full Lampa bookmarks dump must recover the server-side existing bookmark');
        assert.equal(laterCards.length, 1);
        assert.equal(laterCards[0].id, 9002);
        assert.equal(values.get('bylampa_simkl_favorites_sync_v1').links['movies:9001'].imported, true);
        const recoveryEvents = values.get('bylampa_simkl_watchlist_diagnostics_v1') || [];
        const recoveryText = JSON.stringify(recoveryEvents);
        assert.ok(recoveryText.includes('favorites.cub_full_refresh_started'),
            'A CUB write=update absent from the local cache must trigger a full bookmarks refresh');
        assert.ok(recoveryText.includes('favorites.cub_full_refresh_completed'),
            'The full bookmarks refresh result must be logged');
        assert.ok(recoveryText.includes('bookmarks/dump'),
            'The recovery must use Lampa’s supported full bookmarks dump');
        assert.ok(Number(cubTrackerRow.value.time) > 0, 'The full dump must replace the forced-zero tracker timestamp');
        return { locale, version: versionRuntime[1], staleCubUpdateRecoveredByFullDump: true };
    }

    if (cubFailure || cubLimited) {
        const confirmationTimer = scheduled.filter(timer => timer.delay === 15000).pop();
        assert.ok(confirmationTimer, 'CUB write without a success event must wait for confirmation');
        confirmationTimer.callback();
        await flush();
        assert.equal(favoriteAddCount, 0, 'A failed CUB write must not be counted as imported');
        assert.equal(laterCards.length, 0, 'A failed CUB write must not appear in Later');
        assert.equal(values.get('bylampa_simkl_favorites_sync_v1').links['movies:9001'], undefined,
            'A failed CUB write must not persist an imported card link');
        const failedEvents = values.get('bylampa_simkl_watchlist_diagnostics_v1') || [];
        const failedText = JSON.stringify(failedEvents);
        assert.ok(failedText.includes('favorites.remote_plan_to_watch_add_unconfirmed'),
            'An unconfirmed CUB write must be visible in diagnostics');
        if (cubFailure) {
            assert.ok(failedText.includes('favorites.cub_bookmark_api_rejected'),
                'A rejected CUB API request must be captured');
            assert.ok(failedText.includes('403'), 'CUB API error status must be retained');
        }
        if (cubLimited) {
            assert.ok(failedText.includes('favorites.cub_bookmark_api_resolved'),
                'A resolved CUB API response must be captured');
            assert.ok(failedText.includes('limited'), 'CUB business-limit response must be retained');
        }
        return { locale, version: versionRuntime[1], cubFailureNotReportedAsImport: true };
    }
    assert.equal(favoriteAddCount, animeStatusTransition ? 2 : 1, 'New Simkl Plan to Watch item was not added exactly once');
    assert.equal(laterCards.length, animeStatusTransition ? 2 : 1);
    assert.equal(laterCards[0].id, 9002);
    assert.equal(tmdbCalls.includes('movie/9004'), false,
        'A locally suppressed Simkl item must not be resolved or re-imported');

    const syncState = values.get('bylampa_simkl_favorites_sync_v1');
    const canonicalCache = values.get('bylampa_simkl_watchlist_cache_v1');
    if (legacyUpgrade) {
        assert.equal(canonicalCache.movies.some(entry => entry && entry.movie && entry.movie.ids && String(entry.movie.ids.simkl) === '999999'), false,
            'A legacy cache for another account must not be imported');
    }
    assert.equal(canonicalCache.movies.length, 2, 'The canonical cache must contain the merged movie list');
    assert.equal(canonicalCache.remote_activity_snapshot.all, activities.all,
        'The global activity snapshot must advance only after the delta is committed');
    assert.equal(syncState.links['movies:9001'].lampa_id, 9002);
    assert.equal(syncState.links['movies:9001'].imported, true);
    assert.equal(apiCalls.some(call => call.method === 'POST'), false,
        'Reverse synchronization must not echo imported items back to Simkl');

    // Card-status reads and reverse reconciliation now share this canonical
    // collection state, so a local read cannot invalidate a second baseline.
    now += 16 * 60 * 1000;
    const unchangedPoll = scheduled.filter(timer => timer.delay === 1200000).pop();
    const callsBeforeUnchangedPoll = apiCalls.length;
    unchangedPoll.callback();
    await flush();
    const unchangedCalls = apiCalls.slice(callsBeforeUnchangedPoll);
    assert.deepEqual(unchangedCalls.map(call => call.path), ['/sync/activities'],
        'Unchanged Simkl state must not trigger a list pull, even when the legacy per-card cache is invalidated');

    activities = JSON.parse(JSON.stringify(activities));
    activities.all = '2026-12-23T12:00:00Z';
    activities.movies.plantowatch = '2026-12-23T12:00:00Z';
    activities.movies.completed = '2026-12-23T12:00:00Z';
    deltaItems = {
        shows: [],
        movies: [{
            movie: {
                ids: { simkl: 9001, tmdb: 9002 },
                title: 'Remote Planned Movie',
                original_title: 'Remote Planned Movie',
                year: 2024
            },
            status: 'completed'
        }, hiddenMovie],
        anime: []
    };
    if (animeStatusTransition) {
        activities.anime.completed = '2026-12-23T12:00:00Z';
        deltaItems.anime = [Object.assign({}, animeTransitionEntry, { status: 'completed' })];
    }
    now += 16 * 60 * 1000;
    const nextPoll = scheduled.filter(timer => timer.delay === 1200000).pop();
    assert.ok(nextPoll, 'Next periodic poll was not scheduled');
    nextPoll.callback();
    await flush();

    assert.equal(favoriteRemoveCount, animeStatusTransition ? 2 : 1, 'Leaving Plan to Watch on Simkl must remove the linked Lampa Later card');
    assert.equal(laterCards.length, 0);
    assert.equal(values.get('bylampa_simkl_favorites_sync_v1').links['movies:9001'], undefined,
        'The obsolete local link must be removed after Simkl status change');
    if (animeStatusTransition) {
        assert.equal(values.get('bylampa_simkl_favorites_sync_v1').links['anime:37317'], undefined,
            'Anime plantowatch→completed delta must remove its linked Later card');
    }

    activities = JSON.parse(JSON.stringify(activities));
    activities.all = '2026-12-23T13:00:00Z';
    activities.movies.plantowatch = '2026-12-23T13:00:00Z';
    deltaItems = { shows: [], movies: [movie, hiddenMovie], anime: [] };
    now += 16 * 60 * 1000;
    const replanPoll = scheduled.filter(timer => timer.delay === 1200000).pop();
    assert.ok(replanPoll);
    replanPoll.callback();
    await flush();
    assert.equal(favoriteAddCount, animeStatusTransition ? 3 : 2, 'Re-adding Plan to Watch remotely must import the item again');
    assert.equal(laterCards.length, 1);

    activities = JSON.parse(JSON.stringify(activities));
    activities.all = '2026-12-23T14:00:00Z';
    activities.movies.removed_from_list = '2026-12-23T14:00:00Z';
    deltaItems = { shows: [], movies: [], anime: [] };
    now += 16 * 60 * 1000;
    const deletePoll = scheduled.filter(timer => timer.delay === 1200000).pop();
    assert.ok(deletePoll);
    deletePoll.callback();
    await flush();
    assert.ok(apiCalls.some(call => call.path === '/sync/all-items?extended=simkl_ids_only'),
        'A changed removed_from_list marker must trigger an ID-only reconciliation request');
    assert.equal(favoriteRemoveCount, animeStatusTransition ? 3 : 2, 'Removing the item from the Simkl library must remove its linked Later card');
    assert.equal(laterCards.length, 0);
    assert.equal(values.get('bylampa_simkl_favorites_sync_v1').links['movies:9001'], undefined);
    assert.equal(apiCalls.some(call => call.method === 'POST'), false);

    return {
        locale,
        version: versionRuntime[1],
        activitiesOnlyDuringPlayback: true,
        deltaAppliedAfterPlayerClose: !legacyUpgrade,
        oneTimeUpgradeBootstrap: Boolean(legacyUpgrade),
        laterCardImported: true,
        remoteStatusChangeRemovesLater: true,
        remoteLibraryDeletionRemovesLater: true,
        localSuppressionPreserved: true,
        noEchoToSimkl: true
    };
}

(async function main() {
    const results = await Promise.all([
        runScenario('en-US'),
        runScenario('ru_RU'),
        runScenario('en-US', true),
        runScenario('en-US', false, true),
        runScenario('en-US', false, true, true),
        runScenario('en-US', false, false, false, true),
        runScenario('en-US', false, true, false, false, true),
        runScenario('en-US', false, false, false, false, false, true),
        runScenario('en-US', false, false, false, false, false, false, true),
        runScenario('ru_RU', false, false, false, false, false, false, true),
        runScenario('en-US', false, false, false, false, false, false, true, false, true),
        runScenario('en-US', false, true, false, false, false, false, false, true),
        runScenario('en-US', false, true, false, false, false, false, true),
        runScenario('en-US', false, false, false, false, false, false, false, false, false, true),
        runScenario('en-US', false, true, false, false, false, false, false, false, false, false, true),
        runScenario('en-US', false, true, false, false, false, false, false, false, false, false, false, true),
        runScenario('en-US', false, true, true, false, false, false, false, false, false, false, false, true),
        runScenario('en-US', false, false, false, false, false, false, false, false, false, false, false, false, true)
    ]);
    process.stdout.write('Watchlist remote sync smoke tests passed: ' +
        results.map(result => result.locale + ' v' + result.version + (result.oneTimeUpgradeBootstrap ? ' (upgrade bootstrap)' : '')).join(', ') +
        '. Activities-only polling during playback, deferred delta/import or one-time upgrade baseline, asynchronous CUB success/failure and limited-response diagnostics, response bookmark details, CUB stale-update recovery through a full Lampa dump, Movie/TV namespace collision detection, explicit replace/keep choices and rollback, CUB Anime link recovery, confirmed asynchronous remove/insert poster repair, cached import retry without activity changes, remote status changes, Simkl library deletion, local suppression, and no echo to Simkl verified.\n');
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});