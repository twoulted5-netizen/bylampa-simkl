/*
 * @name ByLampa Timeline Diagnostics
 * @description Read-only inspection of Lampa timeline history and runtime events.
 * @version 0.1.1
 */
(function () {
    'use strict';

    var VERSION = '0.1.1';
    var READY_FLAG = '__bylampa_timeline_diagnostics_instance';
    var APP_COMPONENT = 'bylampa_timeline_diagnostics_v010';
    var EVENTS_STORAGE_KEY = 'bylampa_timeline_diagnostics_events';
    var PLUGIN_REPO_MARKER = 'twoulted5-netizen.github.io/bylampa-simkl';
    var PLUGIN_FILE_MARKER = 'bylampa-timeline-diagnostics.js';
    var MAX_EVENTS = 300;
    var MAX_HISTORY_ENTRIES = 10000;
    var EVENT_SAMPLE_INTERVAL_MS = 3000;
    var PLUGIN_NAME = 'ByLampa Timeline Diagnostics';

    var existing = window[READY_FLAG];
    if (existing && existing.version === VERSION) return;
    window[READY_FLAG] = { version: VERSION, state: 'loading' };

    var events = [];
    var timelineListenerAttached = false;
    var storageListenerAttached = false;
    var stateListenerAttached = false;
    var playerListenerAttached = false;
    var lastTimelineEventAt = {};
    var lastRuntimeError = null;

    function isObject(value) {
        return value !== null && typeof value === 'object' && !Array.isArray(value);
    }

    function cleanString(value, maxLength) {
        if (value === null || typeof value === 'undefined') return value;
        var result = String(value);
        result = result.replace(/https?:\/\/\S+/gi, '[URL_REDACTED]');
        result = result.replace(/(Bearer\s+)[A-Za-z0-9._~+\/-]+=*/gi, '$1[REDACTED]');
        result = result.replace(/(access_token|refresh_token|client_secret|authorization|password|cookie)(\s*[:=]\s*)[^,;\s]+/gi, '$1$2[REDACTED]');
        if (maxLength && result.length > maxLength) result = result.slice(0, maxLength) + '…';
        return result;
    }

    function safeCall(callback, fallback) {
        try {
            return callback();
        }
        catch (error) {
            return fallback;
        }
    }

    function pick(source, keys) {
        if (!isObject(source)) return undefined;
        var result = {};
        keys.forEach(function (key) {
            var value = source[key];
            if (typeof value === 'string') result[key] = cleanString(value, 300);
            else if (typeof value === 'number' && isFinite(value)) result[key] = value;
            else if (typeof value === 'boolean') result[key] = value;
        });
        return Object.keys(result).length ? result : undefined;
    }

    function safeIds(ids) {
        if (!isObject(ids)) return undefined;
        return pick(ids, ['tmdb', 'imdb', 'tvdb', 'simkl', 'anidb', 'mal', 'kitsu']);
    }

    function safeCard(data) {
        if (!isObject(data)) return undefined;
        var card = data.card || data.movie || data.object || data;
        if (!isObject(card)) return undefined;

        var result = pick(card, [
            'id', 'source', 'type', 'media_type', 'title', 'name',
            'original_title', 'original_name', 'year', 'release_date',
            'first_air_date', 'season', 'episode', 'number_of_seasons'
        ]) || {};

        var ids = safeIds(card.ids);
        if (ids) result.ids = ids;

        var directIds = pick(card, ['tmdb_id', 'imdb_id', 'tvdb_id']);
        if (directIds) result.direct_ids = directIds;

        return Object.keys(result).length ? result : undefined;
    }

    function safePlayData(data) {
        if (!isObject(data)) return { available: false };

        var result = {
            available: true,
            keys: Object.keys(data).filter(function (key) {
                return !/url|path|token|secret|authorization|torrent_hash|hash/i.test(key);
            }).sort()
        };

        var fields = pick(data, [
            'title', 'name', 'first_title', 'type', 'media_type',
            'season', 'episode', 'year', 'id', 'source', 'iptv'
        ]);
        if (fields) result.fields = fields;

        var card = safeCard(data);
        if (card) result.card = card;

        if (isObject(data.timeline)) {
            result.timeline = pick(data.timeline, [
                'hash', 'percent', 'time', 'duration', 'updated',
                'card', 'season', 'episode'
            ]);
        }

        return result;
    }

    function safeActivityContext() {
        var active = safeCall(function () {
            return Lampa.Activity && typeof Lampa.Activity.active === 'function'
                ? Lampa.Activity.active()
                : null;
        }, null);

        if (!isObject(active)) return { available: false };

        var result = { available: true };
        var fields = pick(active, ['component', 'title', 'method', 'id', 'source', 'type']);
        if (fields) result.fields = fields;

        var movie = safeCard(active.movie);
        if (movie) result.movie = movie;

        var card = safeCard(active.card);
        if (card) result.card = card;

        return result;
    }

    function getCurrentPlayData() {
        return safeCall(function () {
            return Lampa.Player && typeof Lampa.Player.playdata === 'function'
                ? Lampa.Player.playdata()
                : null;
        }, null);
    }

    function currentContext() {
        return {
            activity: safeActivityContext(),
            playdata: safePlayData(getCurrentPlayData())
        };
    }

    function normalizeStorageKey(key) {
        var value = String(key || '');
        if (value === 'file_view') return 'file_view';
        if (/^file_view_/.test(value)) return 'file_view_<profile>';
        return '[unknown]';
    }

    function listTimelineStorageKeys() {
        var keys = safeCall(function () {
            return Lampa.Storage && typeof Lampa.Storage.keys === 'function'
                ? Lampa.Storage.keys()
                : null;
        }, null);

        if (!Array.isArray(keys)) {
            keys = safeCall(function () {
                var result = [];
                if (!window.localStorage) return result;
                for (var i = 0; i < window.localStorage.length; i++) {
                    result.push(window.localStorage.key(i));
                }
                return result;
            }, []);
        }

        return keys.filter(function (key) {
            return typeof key === 'string' && /^file_view(?:_|$)/.test(key);
        });
    }

    function getActiveTimelineKey(keys) {
        var timeline = Lampa.Timeline;
        if (timeline && typeof timeline.filename === 'function') {
            var activeKey = safeCall(function () { return timeline.filename(); }, '');
            if (typeof activeKey === 'string' && /^file_view(?:_|$)/.test(activeKey)) {
                return { key: activeKey, source: 'Lampa.Timeline.filename()', ambiguous: false };
            }
        }

        if (keys.length === 1) {
            return { key: keys[0], source: 'single_storage_candidate', ambiguous: false };
        }

        if (keys.length > 1) {
            return { key: null, source: 'unresolved_multiple_candidates', ambiguous: true };
        }

        return { key: 'file_view', source: 'default_fallback', ambiguous: false };
    }

    function readTimelineStorage(key) {
        var value = safeCall(function () {
            return Lampa.Storage && typeof Lampa.Storage.get === 'function'
                ? Lampa.Storage.get(key, null)
                : null;
        }, null);

        if (typeof value === 'string') {
            var parsed = safeCall(function () { return JSON.parse(value); }, null);
            if (parsed !== null) value = parsed;
        }

        if (value === null || typeof value === 'undefined') {
            var raw = safeCall(function () {
                return window.localStorage ? window.localStorage.getItem(key) : null;
            }, null);
            if (typeof raw === 'string') {
                value = safeCall(function () { return JSON.parse(raw); }, raw);
            }
        }

        return value;
    }

    function safeHistoryRecord(hash, value) {
        var record = {
            hash: cleanString(hash, 180),
            value_type: Array.isArray(value) ? 'array' : typeof value
        };

        if (typeof value === 'number' && isFinite(value)) {
            record.format = 'legacy_percent_number';
            record.percent = value;
            return record;
        }

        if (!isObject(value)) {
            record.format = 'unknown';
            return record;
        }

        record.format = 'timeline_object';
        record.keys = Object.keys(value).sort();

        var fields = pick(value, [
            'percent', 'time', 'duration', 'profile', 'updated',
            'card', 'season', 'episode'
        ]);
        if (fields) record.fields = fields;

        var known = ['percent', 'time', 'duration', 'profile', 'updated', 'card', 'season', 'episode'];
        record.extra_keys = record.keys.filter(function (key) {
            return known.indexOf(key) < 0;
        });

        return record;
    }

    function summarizeTimeline(value) {
        if (!isObject(value)) {
            return {
                available: false,
                value_type: Array.isArray(value) ? 'array' : typeof value,
                entry_count: 0,
                records: []
            };
        }

        var hashes = Object.keys(value);
        var records = hashes.slice(0, MAX_HISTORY_ENTRIES).map(function (hash) {
            return safeHistoryRecord(hash, value[hash]);
        });

        var summary = {
            available: true,
            entry_count: hashes.length,
            exported_entry_count: records.length,
            truncated: hashes.length > records.length,
            object_records: 0,
            legacy_number_records: 0,
            records_with_card: 0,
            records_with_episode: 0,
            records: records
        };

        records.forEach(function (record) {
            if (record.format === 'timeline_object') summary.object_records++;
            if (record.format === 'legacy_percent_number') summary.legacy_number_records++;
            if (record.fields && record.fields.card) summary.records_with_card++;
            if (record.fields &&
                typeof record.fields.season === 'number' &&
                typeof record.fields.episode === 'number') summary.records_with_episode++;
        });

        return summary;
    }

    function timelineApiInfo() {
        var timeline = Lampa.Timeline;
        var methods = [
            'init', 'read', 'update', 'view', 'watched',
            'watchedEpisode', 'filename', 'link'
        ];
        var result = {
            available: Boolean(timeline),
            methods: {},
            listener_available: Boolean(timeline && timeline.listener),
            listener_follow: Boolean(timeline && timeline.listener && typeof timeline.listener.follow === 'function')
        };

        methods.forEach(function (name) {
            result.methods[name] = Boolean(timeline && typeof timeline[name] === 'function');
        });

        return result;
    }

    function storageApiInfo() {
        var storage = Lampa.Storage;
        return {
            available: Boolean(storage),
            get: Boolean(storage && typeof storage.get === 'function'),
            set: Boolean(storage && typeof storage.set === 'function'),
            keys: Boolean(storage && typeof storage.keys === 'function'),
            value: Boolean(storage && typeof storage.value === 'function'),
            listener: Boolean(storage && storage.listener),
            listener_follow: Boolean(storage && storage.listener && typeof storage.listener.follow === 'function')
        };
    }

    function collectSnapshot() {
        var keys = listTimelineStorageKeys();
        var active = getActiveTimelineKey(keys);
        var value = active.key && !active.ambiguous ? readTimelineStorage(active.key) : null;

        return {
            collected_at: new Date().toISOString(),
            runtime: {
                lampa_available: Boolean(window.Lampa),
                timeline: timelineApiInfo(),
                storage: storageApiInfo(),
                player_listener: Boolean(Lampa.Player && Lampa.Player.listener &&
                    typeof Lampa.Player.listener.follow === 'function'),
                activity_active: Boolean(Lampa.Activity && typeof Lampa.Activity.active === 'function')
            },
            storage: {
                active_key: active.key ? normalizeStorageKey(active.key) : null,
                key_source: active.source,
                ambiguous: active.ambiguous,
                timeline_key_count: keys.length,
                timeline_keys: keys.map(normalizeStorageKey)
            },
            timeline: summarizeTimeline(value),
            current_context: currentContext()
        };
    }

    function eventValue(event) {
        return isObject(event) && isObject(event.data) ? event.data : event;
    }

    function persistEvents() {
        try {
            if (Lampa.Storage && typeof Lampa.Storage.set === 'function') {
                Lampa.Storage.set(EVENTS_STORAGE_KEY, events);
                return true;
            }
        }
        catch (error) {}
        return false;
    }

    function appendEvent(type, details) {
        var entry = {
            timestamp: new Date().toISOString(),
            epoch_ms: Date.now(),
            type: type,
            details: details || {}
        };

        events.push(entry);
        if (events.length > MAX_EVENTS) events = events.slice(-MAX_EVENTS);
        persistEvents();
    }

    function safeStoredEvent(value) {
        if (!isObject(value)) return null;
        return {
            timestamp: cleanString(value.timestamp, 50),
            epoch_ms: typeof value.epoch_ms === 'number' ? value.epoch_ms : 0,
            type: cleanString(value.type, 100),
            details: isObject(value.details) ? value.details : {}
        };
    }

    function onTimelineUpdate(event) {
        var data = eventValue(event) || {};
        if (!isObject(data)) return;

        var hash = typeof data.hash === 'undefined' ? '' : String(data.hash);
        var now = Date.now();
        if (hash && lastTimelineEventAt[hash] && now - lastTimelineEventAt[hash] < EVENT_SAMPLE_INTERVAL_MS) {
            return;
        }
        if (hash) lastTimelineEventAt[hash] = now;

        appendEvent('timeline.update', {
            hash: cleanString(hash, 180),
            road: safeHistoryRecord(hash || '[missing_hash]', data.road),
            context: currentContext()
        });
    }

    function onStorageChange(event) {
        if (!isObject(event) || typeof event.name !== 'string') return;
        if (!/^file_view(?:_|$)/.test(event.name)) return;

        var value = event.value;
        appendEvent('storage.timeline_changed', {
            storage_key: normalizeStorageKey(event.name),
            entry_count: isObject(value) ? Object.keys(value).length : null,
            context: currentContext()
        });
    }

    function onStateChanged(event) {
        if (!isObject(event) || event.target !== 'timeline') return;
        appendEvent('timeline.state_changed', {
            reason: cleanString(event.reason, 80),
            data: isObject(event.data) ? {
                hash: cleanString(event.data.hash, 180),
                road: safeHistoryRecord(event.data.hash || '[missing_hash]', event.data.road)
            } : undefined,
            context: currentContext()
        });
    }

    function onPlayerEvent(type, data) {
        appendEvent('player.' + type, {
            playdata: safePlayData(data || getCurrentPlayData()),
            context: currentContext()
        });
    }

    function attachListeners() {
        var timeline = Lampa.Timeline;
        if (timeline && timeline.listener && typeof timeline.listener.follow === 'function') {
            timeline.listener.follow('update', onTimelineUpdate);
            timelineListenerAttached = true;
        }

        if (!timelineListenerAttached && Lampa.Listener && typeof Lampa.Listener.follow === 'function') {
            Lampa.Listener.follow('state:changed', onStateChanged);
            stateListenerAttached = true;
        }

        if (Lampa.Storage && Lampa.Storage.listener &&
            typeof Lampa.Storage.listener.follow === 'function') {
            Lampa.Storage.listener.follow('change', onStorageChange);
            storageListenerAttached = true;
        }

        if (Lampa.Player && Lampa.Player.listener &&
            typeof Lampa.Player.listener.follow === 'function') {
            ['start', 'ready', 'destroy', 'close'].forEach(function (type) {
                Lampa.Player.listener.follow(type, function (data) {
                    onPlayerEvent(type, data);
                });
            });
            playerListenerAttached = true;
        }
    }

    function notify(message) {
        if (Lampa.Noty && typeof Lampa.Noty.show === 'function') Lampa.Noty.show(message);
        else if (window.console && typeof console.log === 'function') console.log('[ByLampa-Timeline-Diagnostics]', message);
    }

    function setInstalledPluginName() {
        try {
            var installed = Lampa.Plugins && typeof Lampa.Plugins.get === 'function'
                ? Lampa.Plugins.get()
                : Lampa.Storage && typeof Lampa.Storage.get === 'function'
                    ? Lampa.Storage.get('plugins', [])
                    : [];

            if (!Array.isArray(installed)) return false;

            var matched = false;
            var changed = false;

            installed.forEach(function (item) {
                var url = String(item && (item.url || item.link) || '').toLowerCase();
                var ownPlugin = url.indexOf(PLUGIN_REPO_MARKER) >= 0 &&
                    url.indexOf(PLUGIN_FILE_MARKER) >= 0;

                if (!ownPlugin || !isObject(item)) return;

                matched = true;
                if (item.name !== PLUGIN_NAME) {
                    item.name = PLUGIN_NAME;
                    changed = true;
                }
            });

            if (changed) {
                var saved = false;

                if (Lampa.Plugins && typeof Lampa.Plugins.save === 'function') {
                    Lampa.Plugins.save();
                    saved = true;
                }

                if (!saved && Lampa.Storage && typeof Lampa.Storage.set === 'function') {
                    Lampa.Storage.set('plugins', installed);
                }
            }

            return matched;
        }
        catch (error) {
            return false;
        }
    }

    function downloadJson(payload) {
        var blob = new Blob([JSON.stringify(payload, null, 2)], {
            type: 'application/json;charset=utf-8'
        });
        var url = URL.createObjectURL(blob);
        var link = document.createElement('a');
        var stamp = new Date().toISOString().replace(/[:.]/g, '-');

        link.href = url;
        link.download = 'bylampa-timeline-diagnostics-' + stamp + '.json';
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
    }

    function exportData() {
        try {
            var snapshot = collectSnapshot();
            var payload = {
                plugin: 'ByLampa Timeline Diagnostics',
                version: VERSION,
                exported_at: new Date().toISOString(),
                read_only: true,
                note: 'Сборщик читает активную историю Timeline и наблюдает за её событиями. Данные истории Lampa не изменяются.',
                runtime: snapshot.runtime,
                storage: snapshot.storage,
                timeline: snapshot.timeline,
                current_context: snapshot.current_context,
                observations: {
                    count: events.length,
                    max_entries: MAX_EVENTS,
                    entries: events.slice()
                }
            };

            downloadJson(payload);
            notify('Диагностика Timeline экспортирована. Записей истории: ' +
                snapshot.timeline.entry_count + '; событий: ' + events.length + '.');
        }
        catch (error) {
            lastRuntimeError = cleanString(error && error.message, 300);
            notify('Не удалось экспортировать Timeline: ' + (lastRuntimeError || 'неизвестная ошибка'));
        }
    }

    function clearEvents() {
        events = [];
        lastTimelineEventAt = {};
        persistEvents();
        notify('Журнал наблюдений очищен. История просмотров Lampa не изменена.');
    }

    function resetSettingsComponent() {
        var api = Lampa.SettingsApi;
        if (!api || typeof api.removeComponent !== 'function') return;
        ['bylampa_timeline_diag', 'bylampa_timeline_diag_v009', APP_COMPONENT].forEach(function (id) {
            safeCall(function () { api.removeComponent(id); }, null);
        });
    }

    function installSettings() {
        if (!Lampa.SettingsApi || typeof Lampa.SettingsApi.addComponent !== 'function' ||
            typeof Lampa.SettingsApi.addParam !== 'function') {
            throw new Error('SettingsApi unavailable');
        }

        resetSettingsComponent();
        setInstalledPluginName();

        Lampa.SettingsApi.addComponent({
            component: APP_COMPONENT,
            name: PLUGIN_NAME,
            icon: ''
        });

        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: { name: 'bylampa_timeline_diag_export', type: 'trigger', default: false },
            field: {
                name: 'Экспортировать историю и наблюдения',
                description: 'Скачать активную историю Lampa Timeline, доступные API и события, собранные после установки этого плагина.'
            },
            onChange: function (value) {
                Lampa.Storage.set('bylampa_timeline_diag_export', false);
                if (value === true || value === 'true') exportData();
            }
        });

        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: { name: 'bylampa_timeline_diag_clear', type: 'trigger', default: false },
            field: {
                name: 'Очистить журнал наблюдений',
                description: 'Удалить только события, собранные этим плагином. История просмотров Lampa не затрагивается.'
            },
            onChange: function (value) {
                Lampa.Storage.set('bylampa_timeline_diag_clear', false);
                if (value === true || value === 'true') clearEvents();
            }
        });

        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: { name: 'bylampa_timeline_diag_status', type: 'trigger', default: false },
            field: {
                name: 'Показать состояние Timeline',
                description: 'Краткая проверка доступности API и количества записей активной истории.'
            },
            onChange: function (value) {
                Lampa.Storage.set('bylampa_timeline_diag_status', false);
                if (value === true || value === 'true') {
                    var snapshot = collectSnapshot();
                    notify('Timeline API: ' + (snapshot.runtime.timeline.available ? 'доступен' : 'не найден') +
                        '; активных записей: ' + snapshot.timeline.entry_count +
                        '; наблюдений: ' + events.length + '.');
                }
            }
        });
    }

    function loadEvents() {
        var stored = safeCall(function () {
            return Lampa.Storage && typeof Lampa.Storage.get === 'function'
                ? Lampa.Storage.get(EVENTS_STORAGE_KEY, [])
                : [];
        }, []);

        if (Array.isArray(stored)) {
            events = stored.map(safeStoredEvent).filter(Boolean).slice(-MAX_EVENTS);
        }
    }

    function captureError(source, error) {
        lastRuntimeError = {
            source: source,
            message: cleanString(error && error.message ? error.message : error, 300),
            stack: cleanString(error && error.stack ? error.stack : '', 1500)
        };
        appendEvent('runtime.error', lastRuntimeError);
        notify('Ошибка Timeline Diagnostics: ' + (lastRuntimeError.message || 'без текста'));
    }

    function init() {
        loadEvents();
        attachListeners();
        installSettings();

        var snapshot = collectSnapshot();
        appendEvent('plugin.initialized', {
            version: VERSION,
            timeline_api: snapshot.runtime.timeline,
            storage_api: snapshot.runtime.storage,
            active_storage_key: snapshot.storage.active_key,
            active_history_entries: snapshot.timeline.entry_count,
            listeners: {
                timeline: timelineListenerAttached,
                storage: storageListenerAttached,
                state_changed: stateListenerAttached,
                player: playerListenerAttached
            }
        });

        window.__bylampaTimelineDiagnostics = {
            version: VERSION,
            exportData: exportData,
            clearEvents: clearEvents,
            collectSnapshot: collectSnapshot,
            getEvents: function () { return events.slice(); },
            getLastError: function () { return lastRuntimeError; }
        };
    }

    function safeInit() {
        try {
            init();
            window[READY_FLAG] = { version: VERSION, state: 'initialized' };
        }
        catch (error) {
            window[READY_FLAG] = { version: VERSION, state: 'failed' };
            captureError('plugin.init', error);
        }
    }

    function scheduleInit() {
        setTimeout(safeInit, 1200);
    }

    if (window.appready) scheduleInit();
    else Lampa.Listener.follow('app', function (event) {
        if (event.type === 'ready') scheduleInit();
    });
})();
