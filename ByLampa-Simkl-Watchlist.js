/*
 * @name ByLampa Simkl Watchlist
 * @description Управление статусами библиотеки Simkl из карточек ByLampa.
 * @version 0.1.5
 */
(function () {
    'use strict';

    var VERSION = '0.1.5';
    var READY_FLAG = '__bylampa_simkl_watchlist_plugin';
    var SIMKL_WATCHLIST_CACHE_KEY = 'bylampa_simkl_watchlist_cache_v1';
    var MAIN_PLUGIN_API = '__bylampaSimkl';
    var PLUGIN_ID = 'bylampa_simkl_watchlist';
    var PLUGIN_NAME = 'ByLampa Simkl Watchlist v' + VERSION;
    var PLUGIN_REPO_MARKER = 'twoulted5-netizen.github.io/bylampa-simkl';
    var PLUGIN_FILE_MARKER = 'bylampa-simkl-watchlist.js';
    var DIAGNOSTICS_KEY = 'bylampa_simkl_watchlist_diagnostics_v1';
    var DIAGNOSTICS_EXPORT_PARAM = 'bylampa_simkl_watchlist_export_diagnostics';
    var DIAGNOSTICS_CLEAR_PARAM = 'bylampa_simkl_watchlist_clear_diagnostics';
    var SETTINGS_COMPONENT = 'bylampa_simkl_watchlist_settings_v1';
    var MAX_DIAGNOSTIC_ENTRIES = 120;
    var diagnosticLogs = null;

    var existing = window[READY_FLAG];
    if (existing && existing.version === VERSION && existing.state === 'initialized') return;
    window[READY_FLAG] = { version: VERSION, state: 'loading' };

    function isObject(value) {
        return value !== null && typeof value === 'object' && !Array.isArray(value);
    }

    function cleanString(value, maxLength) {
        var result = String(value == null ? '' : value);
        result = result.replace(/https?:\/\/\S+/gi, '[URL_REDACTED]');
        result = result.replace(/(Bearer\s+)[A-Za-z0-9._~+\/-]+=*/gi, '$1[REDACTED]');
        if (maxLength && result.length > maxLength) result = result.slice(0, maxLength) + '…';
        return result;
    }

    function pick(source, keys) {
        if (!isObject(source)) return undefined;
        var result = {};
        keys.forEach(function (key) {
            var value = source[key];
            if (typeof value === 'string') result[key] = cleanString(value, 500);
            else if (typeof value === 'number' && isFinite(value)) result[key] = value;
            else if (typeof value === 'boolean') result[key] = value;
        });
        return Object.keys(result).length ? result : undefined;
    }

    function sanitizeDiagnosticValue(value, depth, key) {
        if (depth > 8) return '[MAX_DEPTH]';
        if (key && /(access.?token|refresh.?token|authorization|client.?secret|password)/i.test(key)) {
            return '[REDACTED]';
        }
        if (value === null || typeof value === 'number' || typeof value === 'boolean') return value;
        if (typeof value === 'string') {
            var result = value;
            result = result.replace(/Bearer\\s+[A-Za-z0-9._~+\\/-]+=*/gi, 'Bearer [REDACTED]');
            result = result.replace(/((?:access_token|refresh_token|client_secret|authorization)\\s*[:=]\\s*)[^,;\\s&]+/gi, '$1[REDACTED]');
            result = result.replace(/([?&](?:access_token|refresh_token|client_secret|authorization)=)[^&\\s]+/gi, '$1[REDACTED]');
            if (result.length > 1600) result = result.slice(0, 1600) + '…';
            return result;
        }
        if (Array.isArray(value)) {
            return value.slice(0, 30).map(function (item) {
                return sanitizeDiagnosticValue(item, depth + 1, '');
            });
        }
        if (isObject(value)) {
            var safe = {};
            Object.keys(value).slice(0, 50).forEach(function (name) {
                safe[name] = sanitizeDiagnosticValue(value[name], depth + 1, name);
            });
            return safe;
        }
        return String(value);
    }

    function getDiagnosticLogs() {
        if (Array.isArray(diagnosticLogs)) return diagnosticLogs;
        diagnosticLogs = [];
        try {
            var stored = Lampa.Storage && Lampa.Storage.get
                ? Lampa.Storage.get(DIAGNOSTICS_KEY, [])
                : [];
            if (Array.isArray(stored)) diagnosticLogs = stored.slice(-MAX_DIAGNOSTIC_ENTRIES);
        }
        catch (error) {}
        return diagnosticLogs;
    }

    function logEvent(level, event, details) {
        var entry = {
            timestamp: new Date().toISOString(),
            plugin_version: VERSION,
            level: level,
            event: event,
            details: sanitizeDiagnosticValue(details || {}, 0, '')
        };

        try {
            var logs = getDiagnosticLogs();
            logs.push(entry);
            if (logs.length > MAX_DIAGNOSTIC_ENTRIES) {
                logs.splice(0, logs.length - MAX_DIAGNOSTIC_ENTRIES);
            }
            if (Lampa.Storage && typeof Lampa.Storage.set === 'function') {
                Lampa.Storage.set(DIAGNOSTICS_KEY, logs);
            }
        }
        catch (error) {}

        try {
            var method = level === 'WARN' || level === 'ERROR' ? 'warn' : 'info';
            if (window.console && typeof console[method] === 'function') {
                console[method]('[ByLampa Simkl Watchlist]', event, entry.details);
            }
        } catch (error) {}
    }

    function errorDetails(error) {
        return {
            name: cleanString(error && error.name || 'Error', 100),
            message: cleanString(error && error.message || error || 'Unknown error', 1000),
            http_status: error && error.status || 0,
            api_code: cleanString(error && error.apiCode || '', 180),
            stack: cleanString(error && error.stack || '', 1800)
        };
    }

    function copyDiagnosticText(value) {
        var success = function () {
            notify('Диагностика Watchlist скопирована. Вставьте текст сюда в чат.');
        };
        var failure = function () {
            notify('Не удалось скопировать диагностику. Проверьте разрешение буфера обмена.');
        };

        try {
            if (Lampa.Utils && typeof Lampa.Utils.copyTextToClipboard === 'function') {
                Lampa.Utils.copyTextToClipboard(value, success, failure);
                return;
            }
        }
        catch (error) {}

        try {
            if (window.navigator && navigator.clipboard &&
                typeof navigator.clipboard.writeText === 'function') {
                navigator.clipboard.writeText(value).then(success).catch(failure);
                return;
            }
        }
        catch (error) {}

        failure();
    }

    function exportDiagnostics() {
        var payload = {
            plugin: 'ByLampa Simkl Watchlist',
            version: VERSION,
            exported_at: new Date().toISOString(),
            entries: getDiagnosticLogs()
        };
        copyDiagnosticText(JSON.stringify(payload, null, 2));
    }

    function clearDiagnostics() {
        diagnosticLogs = [];
        try {
            if (Lampa.Storage && typeof Lampa.Storage.set === 'function') {
                Lampa.Storage.set(DIAGNOSTICS_KEY, diagnosticLogs);
            }
            notify('Журнал Watchlist очищен.');
        }
        catch (error) {
            notify('Не удалось очистить журнал Watchlist.');
        }
    }

    function installSettings() {
        var api = Lampa.SettingsApi;
        if (!api || typeof api.addComponent !== 'function' ||
            typeof api.addParam !== 'function') {
            logEvent('WARN', 'settings.unavailable', {});
            return;
        }

        try {
            if (typeof api.removeComponent === 'function') {
                api.removeComponent(SETTINGS_COMPONENT);
            }
        }
        catch (error) {}

        api.addComponent({
            component: SETTINGS_COMPONENT,
            name: 'ByLampa Simkl Watchlist',
            icon: ''
        });

        api.addParam({
            component: SETTINGS_COMPONENT,
            param: { name: DIAGNOSTICS_EXPORT_PARAM, type: 'trigger', default: false },
            field: {
                name: 'Скопировать диагностику Watchlist',
                description: 'Скопировать журнал чтения и изменения статусов Simkl. При ошибке нажмите эту команду и отправьте скопированный текст в чат. Токены и авторизационные данные исключаются.'
            },
            onChange: function (value) {
                if (Lampa.Storage) Lampa.Storage.set(DIAGNOSTICS_EXPORT_PARAM, false);
                if (value === true || value === 'true') exportDiagnostics();
            }
        });

        api.addParam({
            component: SETTINGS_COMPONENT,
            param: { name: DIAGNOSTICS_CLEAR_PARAM, type: 'trigger', default: false },
            field: {
                name: 'Очистить диагностику Watchlist',
                description: 'Удалить накопленный журнал диагностики.'
            },
            onChange: function (value) {
                if (Lampa.Storage) Lampa.Storage.set(DIAGNOSTICS_CLEAR_PARAM, false);
                if (value === true || value === 'true') clearDiagnostics();
            }
        });

        logEvent('INFO', 'settings.registered', { component: SETTINGS_COMPONENT });
    }

    function notify(message) {
        if (Lampa.Noty && typeof Lampa.Noty.show === 'function') Lampa.Noty.show(message);
        else if (window.console && typeof console.log === 'function') console.log('[ByLampa Simkl Watchlist]', message);
    }

    function getMainApi() {
        var main = window[MAIN_PLUGIN_API];
        return main && main.api &&
            typeof main.api.isConnected === 'function' &&
            typeof main.api.request === 'function'
            ? main.api
            : null;
    }

    function parseInteger(value) {
        var number = parseInt(value, 10);
        return isFinite(number) ? number : null;
    }

    function cardIds(card) {
        var result = {};
        if (!isObject(card)) return result;
        var allowed = ['simkl', 'imdb', 'tmdb', 'tvdb', 'anidb', 'mal', 'anilist', 'kitsu', 'animeplanet', 'anisearch'];
        var ids = isObject(card.ids) ? card.ids : {};
        allowed.forEach(function (key) {
            if (ids[key] !== null && typeof ids[key] !== 'undefined' && ids[key] !== '') result[key] = ids[key];
        });
        var direct = isObject(card.direct_ids) ? card.direct_ids : {};
        if (direct.tmdb_id && !result.tmdb) result.tmdb = direct.tmdb_id;
        if (direct.imdb_id && !result.imdb) result.imdb = direct.imdb_id;
        if (direct.tvdb_id && !result.tvdb) result.tvdb = direct.tvdb_id;
        var source = String(card.source || '').toLowerCase();
        if (card.id !== null && typeof card.id !== 'undefined') {
            if (source === 'tmdb' && !result.tmdb) result.tmdb = card.id;
            else if (source === 'imdb' && !result.imdb) result.imdb = String(card.id);
            else if (source === 'tvdb' && !result.tvdb) result.tvdb = card.id;
        }
        return result;
    }

    function mediaYear(card) {
        if (!isObject(card)) return undefined;
        if (parseInteger(card.year)) return parseInteger(card.year);
        var date = String(card.first_air_date || card.release_date || '');
        var match = date.match(/^(\d{4})/);
        return match ? parseInt(match[1], 10) : undefined;
    }

    function simklApiRequest(method, path, body) {
        var api = getMainApi();
        if (!api) return Promise.reject(new Error('Основной плагин ByLampa ↔ Simkl не загружен или не предоставляет API.'));
        return api.request(method, path, body);
    }

    var simklApi = {
        isConnected: function () {
            var api = getMainApi();
            return Boolean(api && api.isConnected());
        },
        request: simklApiRequest
    };

function simklWatchlistTarget(card) {
        if (!isObject(card)) throw new Error('Не удалось получить карточку Lampa');

        var ids = cardIds(card);
        if (!Object.keys(ids).length) throw new Error('У карточки нет поддерживаемого внешнего ID');

        var mediaType = String(card.media_type || card.type || '').toLowerCase();
        var isAnime = mediaType.indexOf('anime') >= 0 || mediaType.indexOf('аниме') >= 0 ||
            !!(ids.anidb || ids.mal || ids.anilist || ids.kitsu || ids.animeplanet || ids.anisearch);
        var isMovie = mediaType.indexOf('movie') >= 0 || mediaType === 'film' ||
            (!card.name && !isAnime && mediaType !== 'tv' && mediaType !== 'series');

        var item = { ids: ids };
        var title = card.title || card.name || card.original_title || card.original_name;
        if (title) item.title = title;
        var year = mediaYear(card);
        if (year) item.year = year;

        return {
            collection: isAnime ? 'anime' : (isMovie ? 'movies' : 'shows'),
            isMovie: isMovie,
            item: item
        };
    }


function simklWatchlistBlock(type) {
        return type === 'shows' ? 'tv_shows' : type;
    }


function simklWatchlistCache() {
        var value = Lampa.Storage.get(SIMKL_WATCHLIST_CACHE_KEY, {});
        return isObject(value) ? value : {};
    }


function simklItemKey(entry) {
        var media = entry && (entry.movie || entry.show || entry.anime);
        var ids = media && media.ids ? media.ids : (entry && entry.ids ? entry.ids : null);
        return ids && ids.simkl !== undefined ? String(ids.simkl) : '';
    }


function simklIdsMatch(left, right) {
        if (!isObject(left) || !isObject(right)) return false;
        var keys = Object.keys(left);
        for (var i = 0; i < keys.length; i++) {
            var key = keys[i];
            if (right[key] !== undefined && right[key] !== null &&
                String(left[key]) === String(right[key])) return true;
        }
        return false;
    }


function simklWatchlistEntryMatches(entry, target) {
        var media = entry && (entry.movie || entry.show || entry.anime);
        return !!(media && simklIdsMatch(media.ids || {}, target.item.ids || {}));
    }


function simklWatchlistSync(target) {
        var type = target.collection;
        var block = simklWatchlistBlock(type);
        var cache = simklWatchlistCache();
        var cachedSnapshot = cache[block];
        var cachedItems = cache[type];
        var previous = isObject(cachedSnapshot) ? cachedSnapshot : null;
        var previousItems = Array.isArray(cachedItems) ? cachedItems : [];
        var nowSnapshot;

        // Older or malformed cache values must never enter the delta merge path.
        // Without both a valid activity snapshot and an item array, rebuild this media type.
        var hasCachedState = typeof cachedSnapshot !== 'undefined' || typeof cachedItems !== 'undefined';
        var cacheValid = isObject(cachedSnapshot) && Array.isArray(cachedItems);
        if (!cacheValid) {
            previous = null;
            if (hasCachedState) {
                logEvent('WARN', 'simkl.watchlist.cache_reset', {
                    collection: type,
                    activity_snapshot_type: Array.isArray(cachedSnapshot) ? 'array' : typeof cachedSnapshot,
                    items_type: Array.isArray(cachedItems) ? 'array' : typeof cachedItems,
                    reason: 'invalid_local_cache_shape'
                });
            }
        }

        return simklApi.request('GET', '/sync/activities').then(function (activities) {
            nowSnapshot = activities && activities[block] ? activities[block] : {};
            if (!previous) {
                return simklApi.request('GET', '/sync/all-items/' + type).then(function (response) {
                    var items = response && Array.isArray(response[type]) ? response[type] : [];
                    cache[type] = items;
                    cache[block] = nowSnapshot;
                    Lampa.Storage.set(SIMKL_WATCHLIST_CACHE_KEY, cache);
                    return items;
                });
            }

            var statusKeys = ['watching', 'plantowatch', 'hold', 'completed', 'dropped'];
            var listChanged = statusKeys.some(function (key) {
                return (nowSnapshot[key] || null) !== (previous[key] || null);
            });
            var removedChanged = (nowSnapshot.removed_from_list || null) !== (previous.removed_from_list || null);

            var deltaPath = '/sync/all-items/' + type + (previous.all ? '?date_from=' + encodeURIComponent(previous.all) : '');
            var update = listChanged
                ? simklApi.request('GET', deltaPath).then(function (response) {
                    var delta = response && Array.isArray(response[type]) ? response[type] : [];
                    var byId = {};
                    previousItems.forEach(function (entry) {
                        var key = simklItemKey(entry);
                        if (key) byId[key] = entry;
                    });
                    delta.forEach(function (entry) {
                        var key = simklItemKey(entry);
                        if (key) byId[key] = entry;
                    });
                    previousItems = Object.keys(byId).map(function (key) { return byId[key]; });
                })
                : Promise.resolve();

            return update.then(function () {
                if (!removedChanged) return previousItems;
                return simklApi.request('GET', '/sync/all-items/' + type + '?extended=simkl_ids_only').then(function (response) {
                    var ids = {};
                    var rows = response && Array.isArray(response[type]) ? response[type] : [];
                    rows.forEach(function (entry) {
                        var key = simklItemKey(entry);
                        if (key) ids[key] = true;
                    });
                    previousItems = previousItems.filter(function (entry) {
                        var key = simklItemKey(entry);
                        return key && ids[key];
                    });
                    return previousItems;
                });
            }).then(function (items) {
                cache[type] = items;
                cache[block] = nowSnapshot;
                Lampa.Storage.set(SIMKL_WATCHLIST_CACHE_KEY, cache);
                return items;
            });
        });
    }


function setSimklWatchlistStatus(card, status) {
        var target;

        try {
            target = simklWatchlistTarget(card);
        }
        catch (error) {
            notify(error.message);
            return;
        }

        if (!getMainApi() || !simklApi.isConnected()) {
            notify('Сначала подключите Simkl.');
            return;
        }

        if (target.isMovie && (status === 'watching' || status === 'hold')) {
            notify('Для фильмов Simkl не поддерживает статусы «Смотрю» и «Отложено».');
            return;
        }

        var item = {};
        Object.keys(target.item).forEach(function (key) { item[key] = target.item[key]; });
        item.to = status;

        var payload = {};
        payload[target.collection] = [item];

        logEvent('INFO', 'simkl.watchlist.update_started', {
            status: status,
            collection: target.collection,
            ids: target.item.ids
        });

        simklApi.request('POST', '/sync/add-to-list', payload).then(function (result) {
            logEvent('INFO', 'simkl.watchlist.update_succeeded', {
                status: status,
                collection: target.collection,
                result: pick(result, ['added', 'not_found', 'already_in_list'])
            });
            var labels = { watching: 'Смотрю', plantowatch: 'В планах', completed: 'Просмотрено', hold: 'Отложено', dropped: 'Брошено' };
            var cache = simklWatchlistCache();
            var block = simklWatchlistBlock(target.collection);
            delete cache[target.collection];
            delete cache[block];
            Lampa.Storage.set(SIMKL_WATCHLIST_CACHE_KEY, cache);
            notify('Статус Simkl изменён: ' + (labels[status] || status) + '.');
        }).catch(function (error) {
            logEvent('WARN', 'simkl.watchlist.update_failed', {
                status: status,
                collection: target.collection,
                http_status: error.status || 0,
                api_code: error.apiCode || '',
                message: cleanString(error && error.message, 180),
                error: errorDetails(error)
            });
            notify('Не удалось изменить статус в Simkl: ' + cleanString(error && error.message, 180));
        });
    }


function showSimklWatchlistMenu(card) {
        var target;
        try {
            target = simklWatchlistTarget(card);
        }
        catch (error) {
            notify(error.message);
            return;
        }

        if (!simklApi.isConnected()) {
            notify('Сначала подключите Simkl.');
            return;
        }

        notify('Получаю статус из Simkl…');
        simklWatchlistSync(target).then(function (items) {
            var current = null;
            for (var i = 0; i < items.length; i++) {
                if (simklWatchlistEntryMatches(items[i], target)) {
                    current = items[i].status || null;
                    break;
                }
            }

            var statuses = [
                { title: 'Смотрю', status: 'watching' },
                { title: 'В планах', status: 'plantowatch' },
                { title: 'Просмотрено', status: 'completed' },
                { title: 'Отложено', status: 'hold' },
                { title: 'Брошено', status: 'dropped' }
            ];

            if (target.isMovie) {
                statuses = statuses.filter(function (entry) {
                    return entry.status !== 'watching' && entry.status !== 'hold';
                });
            }

            var itemsMenu = statuses.map(function (entry) {
                var selected = current === entry.status;
                return {
                    title: (selected ? '✓ ' : '') + entry.title,
                    subtitle: selected ? 'Текущий статус Simkl' : '',
                    selected: selected,
                    onSelect: function () {
                        if (selected) {
                            notify('Этот статус уже установлен в Simkl.');
                            return;
                        }
                        setSimklWatchlistStatus(card, entry.status);
                    }
                };
            });

            Lampa.Select.show({
                title: 'Статус Simkl',
                items: itemsMenu
            });
        }).catch(function (error) {
            logEvent('WARN', 'simkl.watchlist.read_failed', {
                collection: target.collection,
                http_status: error.status || 0,
                api_code: error.apiCode || '',
                message: cleanString(error && error.message, 180),
                error: errorDetails(error)
            });
            notify('Не удалось получить статус Simkl: ' + cleanString(error && error.message, 180));
        });
    }



    function setInstalledPluginName() {
        var plugins = Lampa.Plugins;
        if (!plugins || typeof plugins.get !== 'function') return;

        var installed = null;
        try {
            installed = plugins.get();
        }
        catch (error) {
            return;
        }
        if (!Array.isArray(installed)) return;

        var changed = false;
        installed.forEach(function (item) {
            if (!item || typeof item.url !== 'string') return;
            var url = item.url.toLowerCase();
            if (url.indexOf(PLUGIN_REPO_MARKER) < 0 || url.indexOf(PLUGIN_FILE_MARKER) < 0) return;
            if (item.name !== PLUGIN_NAME) {
                item.name = PLUGIN_NAME;
                changed = true;
            }
        });

        if (changed) {
            if (typeof plugins.save === 'function') {
                try { plugins.save(); } catch (error) {}
            }
            else if (Lampa.Storage && typeof Lampa.Storage.set === 'function') {
                try { Lampa.Storage.set('plugins', installed); } catch (error) {}
            }
        }
    }

    function registerMenu() {
        if (!Lampa.Manifest || !Array.isArray(Lampa.Manifest.plugins)) {
            throw new Error('В этой сборке Lampa недоступна регистрация контекстных меню.');
        }

        for (var i = Lampa.Manifest.plugins.length - 1; i >= 0; i--) {
            if (Lampa.Manifest.plugins[i] && Lampa.Manifest.plugins[i].id === PLUGIN_ID) {
                Lampa.Manifest.plugins.splice(i, 1);
            }
        }

        Lampa.Manifest.plugins.push({
            id: PLUGIN_ID,
            type: 'video',
            name: 'Статус Simkl',
            onContextMenu: function () {
                return { title: 'Управление статусом Simkl' };
            },
            onContextLauch: function (card) {
                showSimklWatchlistMenu(card);
            }
        });
    }

    function init() {
        getDiagnosticLogs();
        setInstalledPluginName();
        installSettings();
        registerMenu();
        window[READY_FLAG] = {
            version: VERSION,
            state: 'initialized',
            getApiAvailable: function () { return Boolean(getMainApi()); }
        };
        logEvent('INFO', 'plugin.initialized', {
            plugin_version: VERSION,
            main_plugin_api_available: Boolean(getMainApi())
        });
    }

    function safeInit() {
        try {
            init();
        } catch (error) {
            window[READY_FLAG] = { version: VERSION, state: 'failed' };
            logEvent('ERROR', 'plugin.init_failed', { message: cleanString(error && error.message, 200) });
            notify('Не удалось инициализировать ByLampa Simkl Watchlist: ' + cleanString(error && error.message, 180));
        }
    }

    function scheduleInit() {
        setTimeout(safeInit, 900);
    }

    if (window.appready) scheduleInit();
    else Lampa.Listener.follow('app', function (event) {
        if (event.type === 'ready') scheduleInit();
    });
})();
