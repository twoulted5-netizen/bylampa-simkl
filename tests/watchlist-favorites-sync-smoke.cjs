'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(process.argv[2]), 'utf8');

async function flush() {
    for (let i = 0; i < 12; i++) {
        await new Promise(resolve => setImmediate(resolve));
    }
}

async function runScenario(locale, namespaceCollision = false) {
    const header = source.match(/@version\s+([^\s*]+)/);
    const runtime = source.match(/var VERSION = '([^']+)';/);
    assert.ok(header && runtime, 'Watchlist version metadata is missing');
    assert.equal(header[1], runtime[1]);

    let now = 1_800_000_000_000;
    const RealDate = Date;
    class FakeDate extends RealDate {
        constructor(...args) {
            super(...(args.length ? args : [now]));
        }
        static now() { return now; }
    }

    const store = new Map();
    store.set('language', locale);
    store.set('bylampa_simkl_account_status', {
        account_id: 42,
        plan: 'pro',
        checked_at: new RealDate(now).toISOString()
    });
    store.set('bylampa_simkl_favorites_sync_v1', {
        account_id: '42',
        // Simulate the v0.3.9 bug: the ID-less PUB alias overwrote the correct TMDB card link.
        links: {
            'movies:754698': {
                collection: 'movies',
                ids: { simkl: 754698, tmdb: 497828 },
                lampa_id: 85039,
                imported: false
            }
        },
        suppressed: [],
        initial_sync_completed_at: '2026-12-22T00:00:00.000Z',
        initial_sync_account_id: '42'
    });

    const activitySnapshot = {
        all: '2026-12-23T00:05:00Z',
        tv_shows: {
            all: '2026-12-23T00:00:00Z',
            plantowatch: '2026-12-23T00:01:00Z',
            watching: null,
            completed: null,
            hold: null,
            dropped: null,
            removed_from_list: null
        },
        movies: {
            all: '2026-12-23T00:02:00Z',
            plantowatch: '2026-12-23T00:03:00Z',
            watching: null,
            completed: null,
            hold: null,
            dropped: null,
            removed_from_list: null
        },
        anime: {
            all: '2026-12-23T00:04:00Z',
            plantowatch: null,
            watching: null,
            completed: null,
            hold: null,
            dropped: null,
            removed_from_list: null
        }
    };

    const showEntry = {
        show: { ids: { simkl: 501, tmdb: 1501 }, title: 'Imported Show', year: 2020 },
        status: 'plantowatch'
    };
    const ministryEntry = {
        show: { ids: { simkl: 502, tmdb: 62099 }, title: 'The Ministry of Time', year: 2015 },
        status: 'plantowatch'
    };
    const conflictShowEntry = {
        show: { ids: { simkl: 503, tmdb: 1503 }, title: 'Conflict Show', year: 2014 },
        status: 'watching'
    };
    const existingMovieEntry = {
        movie: { ids: { simkl: 601, tmdb: 1601 }, title: 'Existing Movie', year: 2022 },
        status: 'plantowatch'
    };
    const hiddenMovieEntry = {
        movie: { ids: { simkl: 602, imdb: 'tt0000602' }, title: 'Hidden Movie', year: 2021 },
        status: 'plantowatch'
    };
    const conflictMovieEntry = {
        movie: { ids: { simkl: 603, tmdb: 1603 }, title: 'Conflict Movie', year: 2009 },
        status: 'completed'
    };
    const triangleMovieEntry = {
        movie: { ids: { simkl: 754698, tmdb: 497828 }, title: 'Triangle of Sadness', original_title: 'Triangle of Sadness', year: 2022 },
        status: 'plantowatch'
    };
    const snowQueenEntry = {
        movie: { ids: { simkl: 1778517, tmdb: 898230 }, title: 'The Snow Queen and the Princess', original_title: 'Снежная Королева: Разморозка', year: 2022 },
        status: 'plantowatch'
    };
    const lists = {
        shows: [showEntry, ministryEntry, conflictShowEntry],
        movies: [existingMovieEntry, hiddenMovieEntry, conflictMovieEntry, triangleMovieEntry, snowQueenEntry],
        anime: []
    };

    if (namespaceCollision) {
        lists.shows.push({
            show: { ids: { simkl: 39957, tmdb: 14092 }, title: 'The Alan Titchmarsh Show', year: 2007 },
            status: 'plantowatch'
        });
        lists.anime.push({
            anime: { ids: { simkl: 39956, tmdb: 14092, imdb: 'tt1260502' }, title: 'Ghost in the Shell', year: 2008, anime_type: 'movie' },
            status: 'plantowatch'
        });
    }

    const apiCalls = [];
    const tmdbCalls = [];
    const notifications = [];
    const modalCalls = [];
    let modalCloseCount = 0;
    let copiedDiagnostics = '';
    let copiedSyncReport = '';
    const pluginRegistry = [];
    const settingsParams = [];
    let activeController = 'settings_component';
    const controllerToggles = [];
    const favoriteCards = [{
        id: 1601,
        source: 'tmdb',
        media_type: 'movie',
        title: 'Existing Movie',
        original_title: 'Existing Movie',
        release_date: '2022-05-01',
        ids: { tmdb: 1601 }
    }, {
        id: 1701,
        source: 'tmdb',
        media_type: 'movie',
        title: 'Lampa-only Movie',
        original_title: 'Lampa-only Movie',
        release_date: '2023-03-03',
        year: 2023,
        ids: { tmdb: 1701 }
    }, {
        id: 1702,
        source: 'tmdb',
        media_type: 'movie',
        title: 'Resolved Lampa-only Movie',
        original_title: 'Resolved Lampa-only Movie',
        release_date: '2023-05-01',
        year: 2023,
        ids: { tmdb: 1702 }
    }, {
        id: 1503,
        source: 'tmdb',
        media_type: 'tv',
        name: 'Conflict Show',
        original_name: 'Conflict Show',
        first_air_date: '2014-01-01'
    }, {
        id: 1603,
        source: 'tmdb',
        media_type: 'movie',
        title: 'Conflict Movie',
        original_title: 'Conflict Movie',
        release_date: '2009-05-01'
    }, {
        id: 62099,
        source: 'cub',
        name: 'The Ministry of Time',
        original_name: 'The Ministry of Time',
        first_air_date: '2015-02-24'
    }, {
        id: 1888,
        source: 'local',
        media_type: 'movie',
        title: 'Local Card Without External IDs',
        original_title: 'Local Card Without External IDs'
    }, {
        id: 497828,
        source: 'tmdb',
        media_type: 'movie',
        title: 'Triangle of Sadness',
        original_title: 'Triangle of Sadness',
        release_date: '2022-09-18',
        ids: { tmdb: 497828 }
    }, {
        id: 85039,
        source: 'pub',
        media_type: 'movie',
        title: 'Треугольник печали ',
        original_title: ' Triangle of Sadness',
        release_date: '2022',
        year: 2022
    }, {
        id: 1067207,
        source: 'tmdb',
        media_type: 'movie',
        title: 'Снежная Королева: Разморозка',
        original_title: 'Снежная Королева: Разморозка',
        release_date: '2023-02-16',
        year: 2023,
        ids: { tmdb: 1067207 }
    }];

    if (namespaceCollision) {
        favoriteCards.push({
            id: 14092,
            source: 'tmdb',
            media_type: 'tv',
            name: 'The Alan Titchmarsh Show',
            original_name: 'The Alan Titchmarsh Show',
            first_air_date: '2007-09-03',
            ids: { tmdb: 14092 }
        });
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

    const listener = bus();
    const favoriteListener = bus();

    const Favorite = {
        listener: favoriteListener,
        get(params) {
            return params.type === 'wath' ? favoriteCards.slice() : [];
        },
        add(type, card) {
            assert.equal(type, 'wath');
            const exists = favoriteCards.some(item => String(item.id) === String(card.id));
            if (!exists) favoriteCards.unshift(card);
            favoriteListener.send(exists ? 'added' : 'add', { where: type, card });
            listener.send('state:changed', {
                target: 'favorite',
                reason: 'update',
                method: exists ? 'added' : 'add',
                type,
                card
            });
        },
        remove(type, card) {
            assert.equal(type, 'wath');
            const index = favoriteCards.findIndex(item => String(item.id) === String(card.id));
            if (index >= 0) favoriteCards.splice(index, 1);
            favoriteListener.send('remove', { where: type, card, method: 'id' });
            listener.send('state:changed', {
                target: 'favorite',
                reason: 'update',
                method: 'remove',
                type,
                card
            });
        }
    };

    const Lampa = {
        Storage: {
            get(key, fallback) {
                return store.has(key) ? store.get(key) : fallback;
            },
            set(key, value) {
                store.set(key, value);
            }
        },
        Utils: {
            copyTextToClipboard(value, onSuccess) {
                if (String(value).indexOf('Lampa Simkl Watchlist v') === 0) copiedSyncReport = value;
                else copiedDiagnostics = value;
                if (typeof onSuccess === 'function') onSuccess();
            }
        },
        SettingsApi: {
            removeComponent() {},
            addComponent() {},
            addParam(value) { settingsParams.push(value); }
        },
        Manifest: { plugins: pluginRegistry },
        Listener: listener,
        Favorite,
        Activity: {
            active() {
                return { component: 'favorite', type: 'wath' };
            }
        },
        Controller: {
            enabled() { return { name: activeController }; },
            toggle(name) { activeController = name; controllerToggles.push(name); },
            back() { activeController = 'settings'; }
        },
        Api: {
            sources: {
                tmdb: {
                    get(method, params, oncomplete, onerror) {
                        tmdbCalls.push(method);
                        if (method.indexOf('find/tt0000602?') === 0) {
                            oncomplete({
                                movie_results: [{
                                    id: 1602,
                                    title: 'Hidden Movie',
                                    release_date: '2021-02-03'
                                }],
                                tv_results: []
                            });
                            return;
                        }
                        if (method === 'tv/1501') {
                            oncomplete({
                                id: 1501,
                                source: 'tmdb',
                                name: 'Imported Show',
                                original_name: 'Imported Show',
                                first_air_date: '2020-01-01',
                                number_of_seasons: 2
                            });
                            return;
                        }
                        if (method === 'movie/1602') {
                            oncomplete({
                                id: 1602,
                                source: 'tmdb',
                                title: 'Hidden Movie',
                                original_title: 'Hidden Movie',
                                release_date: '2021-02-03'
                            });
                            return;
                        }
                        if (method === 'movie/14092') {
                            oncomplete({
                                id: 14092,
                                source: 'tmdb',
                                media_type: 'movie',
                                title: 'Ghost in the Shell 2.0',
                                original_title: 'Ghost in the Shell 2.0',
                                release_date: '2008-07-12',
                                imdb_id: 'tt1260502'
                            });
                            return;
                        }
                        if (method === 'tv/14092') {
                            oncomplete({
                                id: 14092,
                                source: 'tmdb',
                                media_type: 'tv',
                                name: 'The Alan Titchmarsh Show',
                                original_name: 'The Alan Titchmarsh Show',
                                first_air_date: '2007-09-03'
                            });
                            return;
                        }
                        onerror(new Error('Unexpected TMDB request: ' + method));
                    }
                }
            }
        },
        Noty: {
            show(message) { notifications.push(message); }
        },
        Select: { show() {} },
        Modal: {
            open(options) { modalCalls.push(options); },
            close() { modalCloseCount++; }
        }
    };

    const mainPlugin = {
        api: {
            version: 2,
            isConnected() { return true; },
            search(apiPath) {
                apiCalls.push({ method: 'GET', path: apiPath, search: true });
                if (apiPath.indexOf('/search/movie?') === 0) {
                    const encoded = apiPath.split('q=')[1].split('&')[0];
                    const query = decodeURIComponent(encoded.replace(/\\+/g, ' ')).toLowerCase();
                    if (query.includes('треугольник')) {
                        return Promise.resolve([{
                            title: 'Triangle of Sadness', year: 2022, endpoint_type: 'movies',
                            ids: { simkl_id: 754698, slug: 'triangle-of-sadness', tmdb: '497828' },
                            all_titles: ['Треугольник печали']
                        }]);
                    }
                    if (query.includes('снежная')) {
                        return Promise.resolve([{
                            title: 'The Snow Queen and the Princess', year: 2022, endpoint_type: 'movies',
                            ids: { simkl_id: 1778517, slug: 'the-snow-queen-and-the-princess', tmdb: '898230' },
                            all_titles: ['Снежная Королева: Разморозка']
                        }]);
                    }
                    return Promise.resolve([]);
                }
                return Promise.resolve([]);
            },
            request(method, apiPath, body) {
                apiCalls.push({ method, path: apiPath, body });
                if (method === 'GET' && apiPath === '/sync/activities') {
                    return Promise.resolve(JSON.parse(JSON.stringify(activitySnapshot)));
                }
                if (method === 'GET' && apiPath.indexOf('/sync/all-items/') === 0) {
                    const pathType = apiPath.split('/').pop().split('?')[0];
                    if (apiPath.indexOf('extended=simkl_ids_only') >= 0) {
                        return Promise.resolve({
                            [pathType]: lists[pathType].map(item => {
                                const media = item.movie || item.show || item.anime;
                                return { [item.movie ? 'movie' : item.show ? 'show' : 'anime']: { ids: { simkl: media.ids.simkl } } };
                            })
                        });
                    }
                    return Promise.resolve({ [pathType]: JSON.parse(JSON.stringify(lists[pathType])) });
                }
                if (method === 'POST' && apiPath === '/sync/add-to-list') {
                    const movies = Array.isArray(body.movies) ? body.movies : [];
                    const shows = Array.isArray(body.shows) ? body.shows : [];
                    const addedMovies = movies.filter(item => item.ids && item.ids.tmdb === 1702);
                    const addedShows = shows.filter(item => item.ids && item.ids.tmdb === 1503);
                    addedMovies.forEach(item => {
                        const existing = lists.movies.find(entry => (entry.movie || {}).ids && String(entry.movie.ids.tmdb) === String(item.ids.tmdb));
                        if (existing) existing.status = item.to;
                        else lists.movies.push({ movie: { ids: item.ids, title: item.title, year: item.year }, status: item.to });
                    });
                    addedShows.forEach(item => {
                        const existing = lists.shows.find(entry => (entry.show || {}).ids && String(entry.show.ids.tmdb) === String(item.ids.tmdb));
                        if (existing) existing.status = item.to;
                    });
                    return Promise.resolve({
                        added: {
                            movies: addedMovies.map(item => ({ ids: item.ids, to: item.to, type: 'movie' })),
                            shows: addedShows.map(item => ({ ids: item.ids, to: item.to, type: 'show' })),
                            anime: []
                        },
                        not_found: {
                            movies: movies.filter(item => item.ids && item.ids.tmdb === 1701),
                            shows: [],
                            anime: []
                        }
                    });
                }
                return Promise.reject(new Error('Unexpected Simkl request: ' + method + ' ' + apiPath));
            }
        }
    };

    const window = {
        Lampa,
        __bylampaSimkl: mainPlugin,
        appready: true,
        console,
        addEventListener() {}
    };

    function jqueryStub(markup) {
        return {
            markup,
            text(value) {
                this.textValue = value;
                return this;
            },
            find() {
                return {
                    toggleClass() { return this; },
                    text(value) { this.textValue = value; return this; }
                };
            }
        };
    }

    const context = {
        window,
        Lampa,
        $: jqueryStub,
        console,
        Date: FakeDate,
        setTimeout,
        clearTimeout
    };

    vm.runInNewContext(source, context, { timeout: 3000 });
    await new Promise(resolve => setTimeout(resolve, 950));
    assert.equal(window.__bylampa_simkl_watchlist_plugin.state, 'initialized');

    assert.equal(
        apiCalls.filter(call => call.method === 'GET' && call.path.indexOf('/sync/all-items/') === 0).length,
        0,
        'Plugin startup must not start a full Watch Later sync'
    );

    const initialAction = settingsParams.find(item =>
        item.param && item.param.name === 'bylampa_simkl_watchlist_initial_sync');
    assert.ok(initialAction, 'Manual initial-sync action was not registered');
    initialAction.onChange(true);
    await flush();

    assert.equal(modalCalls.length, 1, 'Status conflicts must be shown before any sync mutation');
    const conflictModal = modalCalls[0];
    assert.match(conflictModal.title, /2/);
    assert.match(conflictModal.html.markup, /Conflict Show/);
    assert.match(conflictModal.html.markup, /Conflict Movie/);
    assert.match(conflictModal.html.markup, locale === 'ru_RU' ? /Simkl: Смотрю/ : /Simkl: Watching/);
    assert.match(conflictModal.html.markup, locale === 'ru_RU' ? /Simkl: Просмотрено/ : /Simkl: Completed/);
    assert.match(conflictModal.html.markup, /bylampa-simkl-conflict-card/);
    assert.match(conflictModal.html.markup, /bylampa-simkl-conflict-choice-effect/);
    assert.match(conflictModal.html.markup, /data-sync-action="bulk"/);
    assert.doesNotMatch(conflictModal.html.markup, /data-sync-action="apply"/);
    const uiItem = attributes => ({ attr(name) { return attributes[name] || ''; } });
    conflictModal.onSelect(uiItem({ 'data-sync-action': 'bulk', 'data-choice': 'simkl' }));
    conflictModal.onSelect(uiItem({ 'data-sync-action': 'choice', 'data-conflict-index': '0', 'data-choice': 'lampa' }));
    conflictModal.buttons[0].onSelect();
    await flush();

    if (namespaceCollision) {
        assert.equal(modalCalls.length, 2, 'A Movie/TV namespace collision must open a separate explicit resolution dialog');
        const idCollisionModal = modalCalls[1];
        assert.equal(idCollisionModal.title, locale === 'ru_RU' ? 'Конфликт ID карточек Lampa' : 'Lampa card ID conflict');
        assert.match(idCollisionModal.html.markup, /The Alan Titchmarsh Show/);
        assert.match(idCollisionModal.html.markup, /Ghost in the Shell 2\.0/);
        idCollisionModal.buttons[0].onSelect();
        await flush();
        assert.equal(favoriteCards.filter(card => String(card.id) === '14092').length, 1,
            'Replacing a Movie/TV collision must leave only one card with the shared numeric ID');
        assert.equal(favoriteCards.find(card => String(card.id) === '14092').title, 'Ghost in the Shell 2.0',
            'The explicit replacement must leave the correct Ghost movie in Watch Later');
        assert.ok(store.get('bylampa_simkl_watchlist_diagnostics_v1', []).some(item =>
            item.event === 'favorites.initial_sync_id_collision_replaced'),
            'The initial-sync collision replacement must be recorded');
    }

    const importedShow = favoriteCards.find(card => card.id === 1501);
    const importedMovie = favoriteCards.find(card => card.id === 1602);
    assert.ok(importedShow, 'Simkl Plan to Watch show was not imported into Lampa wath');
    assert.ok(importedMovie, 'Simkl Plan to Watch movie was not imported into Lampa wath');
    assert.equal(favoriteCards.filter(card => card.id === 62099).length, 1,
        'The CUB Watch Later card must match its TMDB-backed Simkl item without re-importing');
    assert.equal(favoriteCards.find(card => card.id === 62099).source, 'cub',
        'The original CUB bookmark must be preserved instead of replaced by a duplicate TMDB card');

    const diagnosticsKey = 'bylampa_simkl_watchlist_diagnostics_v1';
    const skippedCardEvent = store.get(diagnosticsKey, []).find(item =>
        item.event === 'favorites.initial_sync_local_item_skipped' &&
        item.details.card && item.details.card.lampa_id === 1888);
    assert.ok(skippedCardEvent, 'Skipped local card diagnostics were not recorded');
    assert.equal(
        skippedCardEvent.details.card.title,
        'Local Card Without External IDs',
        'Skipped local card title was not recorded'
    );
    assert.equal(skippedCardEvent.details.card.year, 'undefined', 'A card without a release year must remain unsupported');
    assert.equal(
        skippedCardEvent.details.card.has_supported_external_ids,
        false,
        'Skipped local card must be marked as missing supported external IDs'
    );

    const exportAction = settingsParams.find(item =>
        item.param && item.param.name === 'bylampa_simkl_watchlist_export_diagnostics');
    assert.ok(exportAction, 'Diagnostics export action was not registered');
    const animeDiagnosticAction = settingsParams.find(item =>
        item.param && item.param.name === 'bylampa_simkl_watchlist_anime_response_diagnostic');
    assert.ok(animeDiagnosticAction, 'Anime response diagnostic action was not registered');
    exportAction.onChange(true);
    const exportedDiagnostics = JSON.parse(copiedDiagnostics);
    assert.equal(
        exportedDiagnostics.watch_later_snapshot.count,
        favoriteCards.length,
        'Diagnostics export must include the current complete Watch Later list'
    );
    const exportedCubCard = exportedDiagnostics.watch_later_snapshot.entries.find(item => item.lampa_id === 62099);
    assert.ok(exportedCubCard, 'CUB Watch Later card was omitted from diagnostics');
    assert.equal(exportedCubCard.ids.tmdb, 62099, 'CUB card ID was not normalized as a TMDB ID');
    assert.equal(exportedCubCard.has_supported_external_ids, true);
    const exportedNoIdCard = exportedDiagnostics.watch_later_snapshot.entries.find(item => item.lampa_id === 1888);
    assert.ok(exportedNoIdCard, 'Watch Later snapshot omitted the card without external IDs');
    assert.equal(exportedNoIdCard.title, 'Local Card Without External IDs');
    assert.equal(exportedNoIdCard.media_type, 'movie');
    assert.equal(exportedNoIdCard.year, undefined, 'Export omits a missing release year');
    assert.deepEqual(JSON.parse(JSON.stringify(exportedNoIdCard.ids)), {});
    assert.equal(
        exportedDiagnostics.watch_later_snapshot.without_supported_external_ids,
        2,
        'Snapshot summary must count cards without supported external IDs'
    );

    assert.ok(favoriteCards.some(card => card.id === 1601), 'Pre-existing Lampa Watch Later entry was not preserved');
    assert.ok(favoriteCards.some(card => card.id === 1701), 'Lampa-only card was removed during initial sync');
    assert.equal(favoriteCards.filter(card => card.id === 1601).length, 1, 'Pre-existing Lampa entry was duplicated');
    assert.ok(tmdbCalls.includes('find/tt0000602?external_source=imdb_id'), 'TMDB external-ID lookup was not used');
    const initialUploads = apiCalls.filter(call => call.method === 'POST' && call.path === '/sync/add-to-list');
    assert.equal(initialUploads.length, 1,
        'Initial sync must use one batch request, without echoing Simkl imports');
    assert.deepEqual(
        JSON.parse(JSON.stringify(initialUploads[0].body.movies.map(item => item.ids.tmdb).sort())),
        [1701, 1702],
        'Initial sync batch must include both Lampa-only cards'
    );
    assert.equal(initialUploads[0].body.movies.some(item => item.ids && item.ids.tmdb === 1067207), false,
        'The stale Snow Queen TMDB ID must not be uploaded after successful resolution');
    assert.deepEqual(JSON.parse(JSON.stringify(initialUploads[0].body.shows.map(item => item.ids.tmdb))), [1503],
        'Choosing Lampa must update the existing Simkl conflict to Plan to Watch');
    assert.equal(favoriteCards.some(card => card.id === 1503), true,
        'Choosing Lampa must keep the card in Lampa Watch Later');
    assert.equal(favoriteCards.some(card => card.id === 1603), false,
        'Choosing Simkl must remove only the conflicting card from Lampa Watch Later');
    assert.equal(lists.shows.find(item => item.show.ids.tmdb === 1503).status, 'plantowatch',
        'The Simkl side of a Lampa-authoritative conflict was not updated');
    assert.equal(lists.movies.find(item => item.movie.ids.tmdb === 1603).status, 'completed',
        'A Simkl-authoritative completed status must remain unchanged');
    const uploadResult = store.get(diagnosticsKey, []).find(item =>
        item.event === 'favorites.initial_sync_upload_result');
    assert.ok(uploadResult, 'Batched Simkl result was not recorded');
    assert.equal(uploadResult.details.added, 2, 'The batch should add one local-only item and update one conflicting status');
    assert.equal(uploadResult.details.not_found, 1, 'Simkl not_found item was not detected');
    const baseModalCount = namespaceCollision ? 3 : 2;
    assert.equal(modalCalls.length, baseModalCount, 'Initial sync must show the expected conflict resolver(s) and then the result modal');
    const modal = modalCalls[baseModalCount - 1];
    assert.equal(modal.title, locale === 'ru_RU'
        ? 'Синхронизация завершена с пропусками'
        : 'Sync completed with skipped items');
    assert.equal(modal.buttons[0].name, locale === 'ru_RU' ? 'Скопировать отчёт' : 'Copy report');
    assert.equal(modal.buttons[1].name, locale === 'ru_RU' ? 'Закрыть' : 'Close');
    assert.equal(typeof modal.onBack, 'function', 'Sync result modal must close through Lampa Back');
    assert.match(modal.html.markup, /Lampa-only Movie/);
    assert.match(modal.html.markup, /Local Card Without External IDs/);
    const ministryMatch = store.get(diagnosticsKey, []).find(item =>
        item.event === 'favorites.initial_sync_local_matched' &&
        item.details.local_card && item.details.local_card.lampa_id === 62099);
    assert.ok(ministryMatch, 'The CUB Watch Later card was not matched to the existing Simkl show');
    assert.equal(ministryMatch.details.collection, 'shows');
    const titleSearchCalls = apiCalls.filter(call => call.search && call.path.indexOf('/search/movie?') === 0);
    assert.ok(titleSearchCalls.length >= 1, 'Snow Queen with stale TMDB ID must use Simkl title search');
    const requestedTitles = titleSearchCalls.map(call =>
        decodeURIComponent(call.path.split('q=')[1].split('&')[0]).toLowerCase()
    );
    assert.ok(requestedTitles.some(title => title.includes('снежная королева')),
        'Snow Queen with a stale TMDB ID must be searched by its Russian title');
    assert.ok(requestedTitles.some(title => title.includes('снежная королева') && !title.includes('2023')),
        'Snow Queen search must not require Lampa\'s year in the Simkl query');
    assert.equal(favoriteCards.filter(card => card.id === 85039).length, 1,
        'The PUB card must remain as a single Lampa Watch Later entry');
    assert.equal(favoriteCards.filter(card => card.id === 1067207).length, 1,
        'The Snow Queen card must remain as a single Lampa Watch Later entry');
    modal.buttons[0].onSelect();
    assert.match(copiedSyncReport, new RegExp('Lampa Simkl Watchlist v' + runtime[1].replace(/\./g, '\\.') + '\\b'));
    assert.match(copiedSyncReport, /Lampa-only Movie/);
    assert.match(copiedSyncReport, /Local Card Without External IDs/);
    assert.match(copiedSyncReport, locale === 'ru_RU'
        ? /Simkl не нашёл соответствие\./
        : /Simkl could not resolve this title/);
    assert.equal(modalCloseCount, namespaceCollision ? 2 : 1, 'Copying the report must leave the result modal open after closing the conflict resolver(s)');
    if (locale === 'ru_RU') modal.onBack();
    else modal.buttons[1].onSelect();
    assert.equal(modalCloseCount, namespaceCollision ? 3 : 2, 'Back or the explicit result close must close the result modal');
    assert.equal(activeController, 'content', 'Closing the sync result must restore the content controller');
    assert.ok(controllerToggles.includes('content'), 'Starting initial sync must close the Settings screen');

    const syncStateKey = 'bylampa_simkl_favorites_sync_v1';
    const simklCache = store.get('bylampa_simkl_watchlist_cache_v1');
    assert.equal(simklCache.movies.length, 5,
        'Initial sync must preserve the five movies pulled before initial-sync uploads');
    assert.equal(simklCache.shows.length, lists.shows.length,
        'Initial sync must preserve the full show list for incremental reverse sync');
    assert.equal(simklCache.anime.length, lists.anime.length,
        'Initial sync must preserve the full anime list for incremental reverse sync');
    const remoteSyncCache = store.get('bylampa_simkl_remote_watchlist_sync_v1');
    assert.equal(remoteSyncCache.account_id, '42');
    assert.equal(remoteSyncCache.remote_activity_snapshot.all, activitySnapshot.all,
        'Initial sync must persist an independent global activity snapshot for the reverse-sync poller');
    assert.equal(remoteSyncCache.movies.length, 5);
    assert.equal(remoteSyncCache.shows.length, lists.shows.length);
    assert.equal(remoteSyncCache.anime.length, lists.anime.length);
    assert.equal(simklCache.activity_movies.plantowatch, activitySnapshot.movies.plantowatch,
        'Initial sync must persist the movie activity snapshot');
    assert.deepEqual(JSON.parse(JSON.stringify(simklCache.activity_anime)),
        JSON.parse(JSON.stringify(activitySnapshot.anime)),
        'Initial sync must persist the anime activity snapshot');
    assert.equal(apiCalls.filter(call => call.method === 'GET' && call.path === '/sync/activities').length, 1,
        'Initial sync must obtain one global activities snapshot before all three full collection pulls');
    assert.deepEqual(
        apiCalls.filter(call => call.method === 'GET' && call.path.indexOf('/sync/all-items/') === 0)
            .map(call => call.path),
        ['/sync/all-items/shows', '/sync/all-items/movies', '/sync/all-items/anime'],
        'Initial full collection pulls must run sequentially in documented order');
    assert.deepEqual(
        apiCalls.filter(call => call.method === 'GET' &&
            (call.path === '/sync/activities' || /^\/sync\/all-items\/(shows|movies|anime)$/.test(call.path)))
            .map(call => call.path),
        ['/sync/activities', '/sync/all-items/shows', '/sync/all-items/movies', '/sync/all-items/anime'],
        'The initial activity snapshot must be taken before the sequential full pulls');

    const linkState = store.get(syncStateKey);
    assert.equal(linkState.account_id, '42');
    assert.equal(linkState.links['shows:501'].imported, true, 'Imported show ownership was not recorded');
    assert.equal(linkState.links['movies:601'].imported, false, 'Existing Lampa card was not marked as pre-existing');
    assert.equal(linkState.links['movies:602'].imported, true, 'Imported movie ownership was not recorded');
    assert.ok(linkState.initial_sync_completed_at, 'Successful initial sync was not persisted');
    assert.equal(linkState.initial_sync_account_id, '42');
    assert.equal(linkState.initial_sync_revision, 5, 'Corrective initial sync revision was not persisted');
    assert.ok(store.get(diagnosticsKey, []).some(item =>
        item.event === 'favorites.initial_sync_revision_reset'),
        'The previous completion marker was not invalidated for the corrective sync');
    assert.equal(linkState.links['shows:502'].imported, false,
        'The existing CUB bookmark must be linked as pre-existing, not recorded as a new import');
    assert.equal(linkState.links['movies:754698'].lampa_id, 497828,
        'The ID-backed Triangle card must remain the primary Simkl link');
    assert.equal(linkState.links['movies:754698'].imported, false,
        'The existing Triangle of Sadness entry must not be re-imported');
    const pubTriangleMatch = store.get(diagnosticsKey, []).find(item =>
        item.event === 'favorites.initial_sync_local_matched' &&
        item.details.local_card && item.details.local_card.lampa_id === 85039);
    assert.ok(pubTriangleMatch, 'The ID-less PUB Triangle alias card must be matched');
    assert.equal(String(pubTriangleMatch.details.simkl_item.simkl_id), '754698');
    assert.equal(linkState.links['movies:1778517'].lampa_id, 1067207,
        'The Snow Queen card with stale TMDB ID must be linked through Search');
    assert.equal(linkState.links['movies:1778517'].imported, false);
    assert.equal(linkState.links['movies:1778517'].ids.tmdb, 898230,
        'Canonical TMDB ID must replace the stale local ID');
    assert.equal(favoriteCards.filter(card => card.id === 1067207).length, 1,
        'The existing Snow Queen Lampa card must be preserved once');

    const manualCard = {
        id: 1777,
        source: 'tmdb',
        media_type: 'movie',
        title: 'Manually Added Movie',
        original_title: 'Manually Added Movie',
        release_date: '2024-04-04',
        year: 2024,
        ids: { tmdb: 1777 }
    };
    Favorite.add('wath', manualCard);
    await flush();
    const addCalls = apiCalls.filter(call => call.method === 'POST' && call.path === '/sync/add-to-list');
    assert.equal(addCalls.length, 2, 'Initial upload and incremental Lampa addition must each be sent exactly once');
    assert.deepEqual(JSON.parse(JSON.stringify(addCalls[1].body)), {
        movies: [{
            ids: { tmdb: 1777 },
            title: 'Manually Added Movie',
            year: 2024,
            to: 'plantowatch'
        }]
    });

    Favorite.remove('wath', importedMovie);
    await flush();
    let persistedState = store.get(syncStateKey);
    assert.ok(
        persistedState.suppressed.some(record => record.active &&
            record.ids && String(record.ids.imdb) === 'tt0000602'),
        'Local removal did not create an active hide record for the Simkl Plan to Watch item'
    );

    now += 30000;
    listener.send('activity', {
        component: 'favorite',
        type: 'archive',
        object: { component: 'favorite', type: 'wath' }
    });
    listener.send('activity', {
        component: 'favorite',
        type: 'start',
        object: { component: 'favorite', type: 'wath' }
    });
    await flush();
    assert.equal(favoriteCards.some(card => card.id === 1602), false, 'Locally hidden item was re-imported by an activity event');
    assert.equal(favoriteCards.some(card => card.id === 1601), true, 'Pre-existing Lampa item disappeared after an activity event');
    assert.equal(favoriteCards.some(card => card.id === 1501), true, 'Simkl status changes must not trigger automatic Lampa removals');
    assert.equal(
        apiCalls.filter(call => call.method === 'GET' && call.path.indexOf('/sync/all-items/') === 0).length,
        3,
        'Activity navigation must not trigger another full list scan'
    );

    const secondInitialAction = settingsParams.find(item =>
        item.param && item.param.name === 'bylampa_simkl_watchlist_initial_sync');
    secondInitialAction.onChange(true);
    await flush();
    assert.equal(
        apiCalls.filter(call => call.method === 'GET' && call.path.indexOf('/sync/all-items/') === 0).length,
        3,
        'Completed initial sync must not be repeated for the same account'
    );
    assert.equal(favoriteCards.some(card => card.id === 1601), true, 'Pre-existing Lampa Watch Later entry was removed by Simkl sync');
    assert.equal(
        apiCalls.some(call => call.method === 'POST' && call.path === '/sync/history/remove'),
        false,
        'Watch Later reconciliation must not delete Simkl library/history records'
    );

    const diagnostics = store.get('bylampa_simkl_watchlist_diagnostics_v1', []);
    assert.equal(
        diagnostics.some(item => item.event === 'simkl.watchlist.cache_reset'),
        false,
        'Media item cache and activity snapshot keys must remain separate across syncs'
    );

    const resetAction = settingsParams.find(item =>
        item.param && item.param.name === 'bylampa_simkl_watchlist_reset_initial_sync');
    assert.ok(resetAction, 'Reset initial-sync flag action was not registered');
    assert.equal(resetAction.param.type, 'button', 'Reset action must be a button, not a toggle');
    const stateBeforeReset = JSON.parse(JSON.stringify(store.get(syncStateKey)));
    const linksBeforeReset = JSON.parse(JSON.stringify(stateBeforeReset.links));
    const suppressedBeforeReset = JSON.parse(JSON.stringify(stateBeforeReset.suppressed));

    activeController = 'settings_component';
    resetAction.onChange(true);
    assert.equal(modalCalls.length, baseModalCount + 1, 'Reset action must open a confirmation dialog after the conflict and result dialogs');
    const cancelResetModal = modalCalls[baseModalCount];
    assert.equal(cancelResetModal.title, locale === 'ru_RU'
        ? '⚠️ ОПАСНО: сброс начальной синхронизации'
        : '⚠️ DANGER: reset initial sync');
    assert.match(cancelResetModal.html.textValue, locale === 'ru_RU'
        ? /НА СВОЙ СТРАХ И РИСК/
        : /AT YOUR OWN RISK/);
    assert.equal(cancelResetModal.buttons[0].name, locale === 'ru_RU' ? 'Отмена' : 'Cancel');
    assert.equal(cancelResetModal.buttons[1].name, locale === 'ru_RU' ? 'Да, сбросить флаг' : 'Yes, reset the flag');
    assert.equal(typeof cancelResetModal.onBack, 'function', 'Reset confirmation must close through Lampa Back');
    if (locale === 'ru_RU') cancelResetModal.onBack();
    else cancelResetModal.buttons[0].onSelect();
    assert.equal(modalCloseCount, namespaceCollision ? 4 : 3, 'Back or Cancel must close reset confirmation');
    assert.equal(activeController, 'settings_component', 'Closing reset confirmation must return to Settings');
    assert.equal(store.get(syncStateKey).initial_sync_completed_at, stateBeforeReset.initial_sync_completed_at,
        'Cancelling reset must leave the completion marker intact');

    resetAction.onChange(true);
    assert.equal(modalCalls.length, baseModalCount + 2, 'Reset confirmation should be available again after cancellation');
    const confirmResetModal = modalCalls[baseModalCount + 1];
    confirmResetModal.buttons[1].onSelect();
    assert.equal(modalCloseCount, namespaceCollision ? 5 : 4, 'Confirming reset must close the warning');
    const clearedState = store.get(syncStateKey);
    assert.equal(clearedState.initial_sync_completed_at, '', 'Reset did not clear the completion marker');
    assert.equal(clearedState.initial_sync_account_id, '', 'Reset did not clear the completed account marker');
    assert.equal(clearedState.initial_sync_revision, 5, 'Reset must retain the sync revision');
    assert.deepEqual(JSON.parse(JSON.stringify(clearedState.links)), linksBeforeReset,
        'Reset must preserve existing Lampa-Simkl links');
    assert.deepEqual(JSON.parse(JSON.stringify(clearedState.suppressed)), suppressedBeforeReset,
        'Reset must preserve locally hidden Simkl items');
    assert.ok(notifications.includes(locale === 'ru_RU'
        ? 'Отметка сброшена. Теперь можно запустить начальную синхронизацию повторно.'
        : 'The completion marker was cleared. You can run the initial sync again.'),
        'Successful reset notification was not localized');
    assert.ok(store.get(diagnosticsKey, []).some(item =>
        item.event === 'favorites.initial_sync_reset_by_user'),
        'Manual reset was not recorded in diagnostics');

    const scansBeforeRepeat = apiCalls.filter(call => call.method === 'GET' && call.path.indexOf('/sync/all-items/') === 0).length;
    const startsBeforeRepeat = store.get(diagnosticsKey, []).filter(item =>
        item.event === 'favorites.initial_sync_started').length;
    initialAction.onChange(true);
    await flush();
    const scansAfterRepeat = apiCalls.filter(call => call.method === 'GET' && call.path.indexOf('/sync/all-items/') === 0).length;
    const startsAfterRepeat = store.get(diagnosticsKey, []).filter(item =>
        item.event === 'favorites.initial_sync_started').length;
    assert.equal(startsAfterRepeat, startsBeforeRepeat + 1,
        'Clearing the flag must allow initial synchronization to start again');
    assert.equal(scansAfterRepeat, scansBeforeRepeat + 3,
        'Repeated initial sync must perform a fresh read of movies, shows and anime');

    return {
        locale,
        version: runtime[1],
        imported: 2,
        cubBookmarkMatched: true,
        batchUploadAndNotFound: true,
        resultModal: true,
        conflictResolutionWithBulkAndOverrides: true,
        copyableResultReport: true,
        preservedPreExisting: true,
        externalIdResolution: true,
        manualAddSyncedToSimkl: true,
        localHideWithoutSimklDelete: true,
        noAutomaticRescan: true,
        initialSyncOneTimePerAccount: true
    };
}

(async function main() {
    const results = await Promise.all([
        runScenario('en-US'),
        runScenario('ru_RU'),
        runScenario('en-US', true),
        runScenario('ru_RU', true)
    ]);
    process.stdout.write(
        'Watchlist Favorites sync smoke tests passed: ' +
        results.map(item => item.locale).join(', ') +
        '. Manual Phase 1 snapshot, sequential full pulls, one-time account guard, initial-sync Movie/TV collision replacement in RU/EN, incremental Lampa add, and local hide without Simkl deletion verified.\n'
    );
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
