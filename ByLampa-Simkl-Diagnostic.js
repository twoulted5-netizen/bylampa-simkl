/*
 * @name ByLampa ↔ Simkl
 * @description Диагностика событий и метаданных плеера ByLampa.
 * @version 0.1.6
 */
(function () {
    'use strict';

    var VERSION = '0.1.6';
    var READY_FLAG = '__bylampa_simkl_diag_' + VERSION.replace(/\./g, '_');
    var STORAGE_KEY = 'bylampa_simkl_diag_logs';
    var MAX_LOG_ENTRIES = 600;
    var TIMEUPDATE_INTERVAL_MS = 15000;
    var APP_COMPONENT = 'bylampa_simkl_diag';
    var PLUGIN_NAME = 'ByLampa ↔ Simkl';
    var PLUGIN_REPO_MARKER = 'twoulted5-netizen/bylampa-simkl';
    var PLUGIN_FILE_MARKER = 'bylampa-simkl-diagnostic.js';

    if (window[READY_FLAG]) return;
    window[READY_FLAG] = true;

    var logs = [];
    var currentSession = null;
    var playerListenersAttached = false;
    var storageAvailable = Boolean(window.Lampa && Lampa.Storage);

    function nowIso() {
        return new Date().toISOString();
    }

    function isObject(value) {
        return value !== null && typeof value === 'object' && !Array.isArray(value);
    }

    function cleanString(value, maxLength) {
        if (value === null || typeof value === 'undefined') return value;
        var result = String(value);
        result = result.replace(/https?:\/\/\S+/gi, '[URL_REDACTED]');
        result = result.replace(/(Bearer\s+)[A-Za-z0-9._~+\/-]+=*/gi, '$1[REDACTED]');
        result = result.replace(/(access_token|refresh_token|client_secret|authorization)(\s*[:=]\s*)[^,;\s]+/gi, '$1$2[REDACTED]');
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

    // Защита ранее сохранённых записей: при обновлении старые URL и токены
    // также очищаются перед повторной записью или экспортом.
    function sanitizeStoredValue(value, depth) {
        if (depth > 12) return '[MAX_DEPTH]';
        if (typeof value === 'string') return cleanString(value, 2000);
        if (value === null || typeof value === 'number' || typeof value === 'boolean') return value;
        if (Array.isArray(value)) {
            return value.map(function (item) { return sanitizeStoredValue(item, depth + 1); });
        }
        if (isObject(value)) {
            var result = {};
            Object.keys(value).forEach(function (key) {
                if (/^(access_token|refresh_token|client_secret|authorization)$/i.test(key)) {
                    result[key] = '[REDACTED]';
                }
                else {
                    result[key] = sanitizeStoredValue(value[key], depth + 1);
                }
            });
            return result;
        }
        return undefined;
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
            'id', 'source', 'type', 'media_type', 'title', 'name', 'original_title',
            'original_name', 'year', 'release_date', 'first_air_date',
            'number_of_seasons', 'season', 'episode', 'original_language'
        ]) || {};

        var ids = safeIds(card.ids);
        if (ids) result.ids = ids;

        // Некоторые каталоги кладут внешние ID непосредственно в поля карточки.
        var directIds = pick(card, ['tmdb_id', 'imdb_id', 'tvdb_id']);
        if (directIds) result.direct_ids = directIds;

        return Object.keys(result).length ? result : undefined;
    }

    function safeTimeline(data) {
        if (!isObject(data)) return undefined;
        var timeline = data.timeline;
        if (!isObject(timeline)) return undefined;
        return pick(timeline, ['hash', 'percent', 'time', 'duration', 'updated', 'card', 'season', 'episode']);
    }

    // Название и ID сериала обычно находятся в карточке активной страницы,
    // даже когда playdata содержит только название текущего эпизода.
    function safeActivityContext() {
        try {
            var active = Lampa.Activity && typeof Lampa.Activity.active === 'function'
                ? Lampa.Activity.active()
                : null;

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
        catch (error) {
            return { available: false, error: cleanString(error && error.message, 200) };
        }
    }

    function safePlayData(data) {
        if (!isObject(data)) return { available: false };

        var result = {
            available: true,
            keys: Object.keys(data).filter(function (key) {
                return !/url|path|token|secret|authorization|torrent_hash|hash/i.test(key);
            }).sort()
        };

        var scalar = pick(data, [
            'title', 'name', 'first_title', 'type', 'media_type', 'season', 'episode',
            'year', 'id', 'source', 'iptv'
        ]);
        if (scalar) result.fields = scalar;

        // quality в ряде источников — объект {720p: URL, 480p: URL}.
        // Сохраняем только названия вариантов качества, никогда их значения.
        if (isObject(data.quality)) {
            result.quality_options = Object.keys(data.quality).map(function (key) {
                return cleanString(key, 40);
            }).sort();
        }

        var card = safeCard(data);
        if (card) result.card = card;

        var timeline = safeTimeline(data);
        if (timeline) result.timeline = timeline;

        if (Array.isArray(data.playlist)) {
            result.playlist = {
                length: data.playlist.length,
                selected: data.playlist.filter(function (item) { return item && item.selected; }).length
            };
        }

        return result;
    }

    function safeVideoEvent(event) {
        var result = {};
        if (isObject(event)) {
            var values = pick(event, ['current', 'duration', 'percent', 'down', 'width', 'height', 'fatal']);
            if (values) result = values;
            if (event.error) result.error = cleanString(event.error, 300);
            if (event.code) result.error_code = cleanString(event.code, 80);
        }

        var video = Lampa.PlayerVideo && typeof Lampa.PlayerVideo.video === 'function' ? Lampa.PlayerVideo.video() : null;
        if (video) {
            if (typeof video.currentTime === 'number' && isFinite(video.currentTime)) result.currentTime = Math.round(video.currentTime * 10) / 10;
            if (typeof video.duration === 'number' && isFinite(video.duration)) result.videoDuration = Math.round(video.duration * 10) / 10;
            if (typeof video.paused === 'boolean') result.paused = video.paused;
            if (typeof video.ended === 'boolean') result.ended = video.ended;
            if (typeof video.seeking === 'boolean') result.seeking = video.seeking;
            if (typeof video.readyState === 'number') result.readyState = video.readyState;
            if (typeof video.networkState === 'number') result.networkState = video.networkState;
        }
        return result;
    }

    // Храним последнюю пригодную позицию из реального HTML5 video element.
    // На player.destroy ByLampa иногда уже сбрасывает элемент (currentTime=0,
    // readyState=0), поэтому одного чтения видео непосредственно в destroy
    // недостаточно для фиксации последнего прогресса.
    function rememberVideoState(eventName, details) {
        if (!currentSession || !isObject(details)) return;

        var currentTime = details.currentTime;
        var duration = details.videoDuration;
        var readyState = details.readyState;

        if (typeof currentTime !== 'number' || !isFinite(currentTime) || currentTime < 0 ||
            typeof duration !== 'number' || !isFinite(duration) || duration <= 0 ||
            typeof readyState !== 'number' || readyState < 2) return;

        var state = {
            event: eventName,
            observed_at: nowIso(),
            observed_at_epoch_ms: Date.now(),
            currentTime: currentTime,
            videoDuration: duration,
            percent: Math.round(currentTime / duration * 10000) / 100
        };

        ['paused', 'ended', 'seeking', 'readyState', 'networkState'].forEach(function (key) {
            if (typeof details[key] === 'boolean' || typeof details[key] === 'number') {
                state[key] = details[key];
            }
        });

        currentSession.latest_video_state = state;
    }

    function persist() {
        if (!storageAvailable) return false;
        try {
            Lampa.Storage.set(STORAGE_KEY, logs);
            return true;
        }
        catch (error) {
            storageAvailable = false;
            return false;
        }
    }

    function appendLog(level, eventName, details) {
        var entry = {
            timestamp: nowIso(),
            epoch_ms: Date.now(),
            level: level,
            event: eventName,
            session_id: currentSession ? currentSession.id : null,
            details: details || {}
        };

        logs.push(entry);
        if (logs.length > MAX_LOG_ENTRIES) logs = logs.slice(-MAX_LOG_ENTRIES);
        persist();

        if (window.console && typeof console.log === 'function') {
            console.log('[ByLampa-Simkl-Diag]', level, eventName, entry.details);
        }
    }

    function getCurrentPlayData() {
        try {
            return Lampa.Player && typeof Lampa.Player.playdata === 'function' ? Lampa.Player.playdata() : null;
        }
        catch (error) {
            return null;
        }
    }

    // Lampa при ручном добавлении URL создаёт запись только с url/status,
    // поэтому стандартный список показывает "Untitled". Имя из @name не читается.
    // Записываем имя в штатную запись установленного плагина через Lampa.Plugins API.
    function setInstalledPluginName() {
        try {
            if (!Lampa.Plugins ||
                typeof Lampa.Plugins.get !== 'function' ||
                typeof Lampa.Plugins.save !== 'function') return false;

            var installed = Lampa.Plugins.get();
            if (!Array.isArray(installed)) return false;

            var ownPlugin = installed.find(function (item) {
                var url = String(item && (item.url || item.link) || '').toLowerCase();
                return url.indexOf(PLUGIN_REPO_MARKER) >= 0 &&
                    url.indexOf(PLUGIN_FILE_MARKER) >= 0;
            });

            if (!ownPlugin) return false;

            if (ownPlugin.name !== PLUGIN_NAME) {
                ownPlugin.name = PLUGIN_NAME;
                Lampa.Plugins.save();
            }

            return true;
        }
        catch (error) {
            return false;
        }
    }

    function makeSession(data) {
        currentSession = {
            id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
            started_at: nowIso(),
            last_timeupdate_log: 0,
            playdata: safePlayData(data),
            latest_video_state: null
        };
    }

    function onVideoEvent(eventName, event) {
        var details = safeVideoEvent(event);
        rememberVideoState(eventName, details);

        if (eventName === 'timeupdate') {
            var now = Date.now();
            if (currentSession && now - currentSession.last_timeupdate_log < TIMEUPDATE_INTERVAL_MS) return;
            if (currentSession) currentSession.last_timeupdate_log = now;
            appendLog('DEBUG', 'video.timeupdate', details);
            return;
        }

        var level = eventName === 'error' ? 'ERROR' : 'INFO';
        appendLog(level, 'video.' + eventName, details);
    }

    function detachVideoListeners() {
        if (!playerListenersAttached || !Lampa.PlayerVideo || !Lampa.PlayerVideo.listener) return;
        ['play', 'pause', 'timeupdate', 'seeking', 'seeked', 'ended', 'error', 'loadeddata', 'canplay'].forEach(function (eventName) {
            Lampa.PlayerVideo.listener.remove(eventName, videoHandlers[eventName]);
        });
        playerListenersAttached = false;
    }

    var videoHandlers = {
        play: function (event) { onVideoEvent('play', event); },
        pause: function (event) { onVideoEvent('pause', event); },
        timeupdate: function (event) { onVideoEvent('timeupdate', event); },
        seeking: function (event) { onVideoEvent('seeking', event); },
        seeked: function (event) { onVideoEvent('seeked', event); },
        ended: function (event) { onVideoEvent('ended', event); },
        error: function (event) { onVideoEvent('error', event); },
        loadeddata: function (event) { onVideoEvent('loadeddata', event); },
        canplay: function (event) { onVideoEvent('canplay', event); }
    };

    function attachVideoListeners() {
        if (playerListenersAttached || !Lampa.PlayerVideo || !Lampa.PlayerVideo.listener) return;
        Object.keys(videoHandlers).forEach(function (eventName) {
            Lampa.PlayerVideo.listener.follow(eventName, videoHandlers[eventName]);
        });
        playerListenersAttached = true;
    }

    function onPlayerStart(data) {
        detachVideoListeners();
        makeSession(data);
        appendLog('INFO', 'player.start', {
            playdata: safePlayData(data),
            activity: safeActivityContext()
        });
        attachVideoListeners();
    }

    function onPlayerReady(data) {
        var playData = data || getCurrentPlayData();
        if (currentSession) currentSession.playdata = safePlayData(playData);
        appendLog('INFO', 'player.ready', {
            playdata: safePlayData(playData),
            activity: safeActivityContext()
        });
    }

    function onPlayerDestroy() {
        // Снимаем состояние до detach: destroy может быть единственным финальным
        // событием при закрытии плеера или автоматическом переходе к следующей серии.
        // final_video_state — моментальный снимок при destroy. Он может уже
        // отражать сброшенный currentTime, даже если readyState ещё не обнулён.
        // Не переносим его в last_observed_video_state: последнее поле обновляется
        // только реальными video events, включая seeking/seeked.
        var finalVideoState = safeVideoEvent(null);

        appendLog('INFO', 'player.destroy', {
            playdata: safePlayData(getCurrentPlayData()),
            last_known_playdata: currentSession ? currentSession.playdata : null,
            final_video_state: finalVideoState,
            last_observed_video_state: currentSession ? currentSession.latest_video_state : null,
            activity: safeActivityContext()
        });
        detachVideoListeners();
        currentSession = null;
    }

    function onPlayerClose(event) {
        var data = event && event.data ? event.data : null;
        appendLog('INFO', 'player.close', {
            playdata: safePlayData(data),
            activity: safeActivityContext()
        });
    }

    function onExternalPlayer(data) {
        appendLog('WARN', 'player.external', {
            playdata: safePlayData(data),
            note: 'Воспроизведение передано внешнему плееру; внутренние video events недоступны.'
        });
    }

    function exportLogs() {
        var payload = {
            plugin: 'ByLampa-Simkl-Diagnostic',
            version: VERSION,
            exported_at: nowIso(),
            entries: logs
        };

        try {
            var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
            var url = URL.createObjectURL(blob);
            var link = document.createElement('a');
            var stamp = nowIso().replace(/[:.]/g, '-');
            link.href = url;
            link.download = 'bylampa-simkl-diagnostic-' + stamp + '.json';
            link.style.display = 'none';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
            appendLog('INFO', 'diagnostic.export', { entries_exported: payload.entries.length });
            if (Lampa.Noty && Lampa.Noty.show) Lampa.Noty.show('Диагностический журнал экспортирован');
        }
        catch (error) {
            appendLog('ERROR', 'diagnostic.export_failed', { error: cleanString(error && error.message, 300) });
            if (Lampa.Noty && Lampa.Noty.show) Lampa.Noty.show('Не удалось экспортировать журнал. Проверьте поддержку загрузки файлов.');
        }
    }

    function clearLogs() {
        logs = [];
        persist();
        appendLog('INFO', 'diagnostic.cleared', { message: 'Журнал очищен пользователем' });
        if (Lampa.Noty && Lampa.Noty.show) Lampa.Noty.show('Диагностический журнал очищен');
    }

    function init() {
        var storedLogs = Lampa.Storage.get(STORAGE_KEY, []);
        logs = Array.isArray(storedLogs) ? storedLogs.map(function (entry) {
            return sanitizeStoredValue(entry, 0);
        }) : [];
        if (logs.length > MAX_LOG_ENTRIES) logs = logs.slice(-MAX_LOG_ENTRIES);
        persist();

        setInstalledPluginName();

        Lampa.SettingsApi.addComponent({
            component: APP_COMPONENT,
            name: 'ByLampa ↔ Simkl',
            icon: ''
        });

        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: { name: 'bylampa_simkl_diag_export', type: 'trigger', default: false },
            field: {
                name: 'Экспортировать журнал',
                description: 'Диагностика плеера v' + VERSION + '. URL потоков и авторизационные данные исключаются из журнала.'
            },
            onChange: function (value) {
                if (value) exportLogs();
                Lampa.Storage.set('bylampa_simkl_diag_export', false);
            }
        });

        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: { name: 'bylampa_simkl_diag_clear', type: 'trigger', default: false },
            field: {
                name: 'Очистить журнал',
                description: 'Удалить накопленные диагностические записи.'
            },
            onChange: function (value) {
                if (value) clearLogs();
                Lampa.Storage.set('bylampa_simkl_diag_clear', false);
            }
        });

        Lampa.Player.listener.follow('start', onPlayerStart);
        Lampa.Player.listener.follow('ready', onPlayerReady);
        Lampa.Player.listener.follow('destroy', onPlayerDestroy);
        Lampa.Player.listener.follow('close', onPlayerClose);
        Lampa.Player.listener.follow('external', onExternalPlayer);

        appendLog('INFO', 'diagnostic.initialized', {
            plugin_version: VERSION,
            max_entries: MAX_LOG_ENTRIES,
            timeupdate_interval_ms: TIMEUPDATE_INTERVAL_MS,
            persistent_storage: storageAvailable,
            note: 'Диагностический режим активен; сетевые запросы к Simkl не выполняются.'
        });

        window.__bylampaSimklDiag = {
            version: VERSION,
            getLogs: function () { return logs.slice(); },
            exportLogs: exportLogs,
            clearLogs: clearLogs
        };
    }

    if (window.appready) init();
    else Lampa.Listener.follow('app', function (event) {
        if (event.type === 'ready') init();
    });
})();