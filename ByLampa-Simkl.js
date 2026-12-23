/*
 * @name ByLampa ↔ Simkl
 * @description ByLampa ↔ Simkl integration: sends playback progress to Simkl.
 * @version 0.2.22
 */
(function () {
    'use strict';

    var VERSION = '0.2.22';
    var READY_FLAG = '__bylampa_simkl_instance';
    var STORAGE_KEY = 'bylampa_simkl_diag_logs';
    var DEBUG_LOGGING_KEY = 'bylampa_simkl_debug_enabled';
    var MAX_LOG_ENTRIES = 600;
    var TIMEUPDATE_INTERVAL_MS = 15000;
    var APP_COMPONENT = 'bylampa_simkl_v0213';
    var PLUGIN_NAME = 'ByLampa ↔ Simkl';
    var PLUGIN_REPO_MARKER = 'twoulted5-netizen.github.io/bylampa-simkl';
    var PLUGIN_FILE_MARKER = 'bylampa-simkl.js';
    var SIMKL_API_BASE = 'https://api.simkl.com';
    var SIMKL_APP_NAME = 'bylampa-simkl';
    var SIMKL_CLIENT_ID_KEY = 'bylampa_simkl_client_id';
    var SIMKL_AUTH_STORAGE_KEY = 'bylampa_simkl_auth_v2';
    var SIMKL_REMEMBER_AUTH_KEY = 'bylampa_simkl_remember_auth';
    var SIMKL_REMEMBERED_REFRESH_KEY = 'bylampa_simkl_remembered_refresh_v1';
    var SIMKL_REFRESH_TOKEN_LIFETIME_MS = 180 * 24 * 60 * 60 * 1000;
    var SIMKL_SCROBBLE_ENABLED_KEY = 'bylampa_simkl_scrobble_enabled';
    var SIMKL_AUTO_ADD_SHOW_WATCHING_KEY = 'bylampa_simkl_auto_add_show_watching';
    var SIMKL_MIN_PROGRESS_KEY = 'bylampa_simkl_min_progress';
    var SIMKL_ACCOUNT_STATUS_KEY = 'bylampa_simkl_account_status';

    var TEXT = {
        ru: {
            input_unavailable: 'В этой сборке Lampa недоступен текстовый ввод.',
            client_id_title: 'Simkl AUTH V2 Client ID',
            client_saved: 'Simkl Client ID сохранён.',
            client_cleared: 'Simkl Client ID очищен.',
            auth_wrong_client: 'Сохранённая авторизация Simkl относится к другому Client ID. Подключите аккаунт заново.',
            auth_expired: 'Срок сохранённой авторизации Simkl истёк. Подключите аккаунт заново.',
            auth_restored: 'Подключение Simkl восстановлено автоматически.',
            auth_restore_network: 'Не удалось восстановить Simkl сейчас. Повторная авторизация пока не требуется; проверьте подключение к сети.',
            auth_migrated_remember: 'Существующее подключение Simkl перенесено; refresh token сохранён на этом устройстве.',
            auth_migrated_memory: 'Существующее подключение Simkl перенесено в память. После перезапуска потребуется повторное подключение.',
            token_response_incomplete: 'Simkl вернул неполный набор токенов.',
            scope_missing: 'Токен Simkl не содержит media:write. Повторите авторизацию с правильным scope.',
            auth_storage_failed: 'Simkl подключён, но не удалось сохранить авторизацию. Проверьте свободное место в хранилище.',
            no_connection: 'Нет подключения Simkl.',
            not_connected_or_client_changed: 'Simkl не подключён или Client ID изменился.',
            client_id_required: 'Не задан Simkl AUTH V2 Client ID.',
            sync_endpoints_only: 'Разрешены только Simkl Sync API endpoints.',
            search_endpoints_only: 'Разрешены только поисковые endpoints Simkl Search API.',
            method_not_allowed: 'Метод Simkl API не разрешён.',
            auth_modal_unavailable: 'В этой сборке ByLampa недоступно модальное окно авторизации.',
            auth_intro: 'Откройте Simkl на этом или другом устройстве и подтвердите подключение.',
            auth_code: 'Код подключения',
            auth_expires: 'Код действует примерно {minutes} мин. Окно останется открытым, пока вы вводите код.',
            copy_code: 'Скопировать код',
            copy_link: 'Скопировать ссылку',
            open_simkl: 'Открыть Simkl',
            cancel: 'Отмена',
            browser_failed: 'Не удалось открыть браузер. Ссылка остаётся в окне авторизации.',
            auth_cancelled: 'Подключение Simkl отменено.',
            enter_client_id: 'Сначала укажите Simkl AUTH V2 Client ID в настройках плагина.',
            requesting_code: 'Запрашиваю код подключения Simkl…',
            device_code_missing: 'Simkl не вернул device_code/user_code.',
            auth_start_failed: 'Не удалось начать подключение Simkl: {error}',
            code_expired: 'Код Simkl истёк. Запустите подключение повторно.',
            connected_until_close: 'Simkl подключён до закрытия ByLampa. Включите «Отправлять прогресс в Simkl». После перезапуска потребуется повторное подтверждение.',
            auth_failed: 'Авторизация Simkl не завершена: {error}',
            auth_revoked_expired: 'Подключение Simkl истекло или отозвано. Подключите аккаунт повторно.',
            disconnect_local: 'Подключение Simkl удалено из памяти и постоянного хранилища.',
            disconnect_revoked: 'Подключение Simkl отключено; токен отозван.',
            disconnect_revoke_failed: 'Подключение удалено из памяти; Simkl не подтвердил отзыв токена.',
            card_metadata_missing: 'Не удалось получить карточку фильма/сериала и номера сезона/эпизода.',
            logs_exported: 'Журнал ByLampa ↔ Simkl экспортирован.',
            logs_export_failed: 'Не удалось экспортировать журнал. Проверьте поддержку загрузки файлов.',
            logs_cleared: 'Журнал очищен.',
            runtime_error: 'Перехвачена ошибка JavaScript: {message}{suffix}',
            no_runtime_errors: 'После запуска v{version} ошибки JavaScript ещё не перехватывались.',
            plugin_init_failed: 'Не удалось инициализировать ByLampa ↔ Simkl v{version}: {error}',
            settings_component: 'ByLampa ↔ Simkl',
            account_status_name: 'Подписка Simkl',
            account_status_not_connected: 'Подключите Simkl, чтобы проверить тариф.',
            account_status_unknown: 'Статус аккаунта ещё не проверен.',
            account_status_checking: 'Проверяю статус аккаунта…',
            account_status_checking_last: 'Проверяю статус… Последнее значение: {plan} · {date}',
            account_status_value: '{plan} · проверено: {date}',
            account_status_stale: 'Не удалось обновить. Последнее значение: {plan} · {date}',
            account_status_unavailable: 'Не удалось получить статус аккаунта Simkl.',
            account_refresh_name: 'Обновить статус аккаунта',
            account_refresh_success: 'Статус Simkl обновлён: {plan}.',
            account_refresh_not_connected: 'Сначала подключите Simkl.',
            account_refresh_failed: 'Не удалось обновить статус Simkl: {error}',
            account_plan_free: 'FREE',
            account_plan_pro: 'PRO',
            account_plan_vip: 'VIP',
            client_id_name: 'Simkl AUTH V2 Client ID',
            client_id_description: 'Нажмите, чтобы ввести или изменить публичный Client ID приложения Simkl AUTH V2.',
            client_id_not_set: 'Не задан',
            connect_name: 'Подключить Simkl',
            connect_description: 'Получить Device Code и подтвердить подключение на simkl.com/pin.',
            remember_name: 'Запоминать авторизацию на этом устройстве',
            remember_description: 'Сохранять только refresh token в Lampa Storage, чтобы восстанавливать подключение после перезапуска. ВНИМАНИЕ: другие JavaScript-плагины на этой странице могут прочитать этот токен. Включайте только на доверенном личном устройстве.',
            disconnect_name: 'Отключить Simkl',
            disconnect_description: 'Отозвать текущую сессию и удалить токены из памяти приложения.',
            scrobble_name: 'Отправлять прогресс в Simkl',
            auto_add_show_watching_name: 'Добавлять новые сериалы в Watching',
            auto_add_show_watching_description: 'При первом запуске сериала, которого ещё нет в библиотеке Simkl, автоматически добавлять его в Watching. Существующие статусы не изменяются.',
            scrobble_description: 'Отправлять start/pause/stop по событиям плеера. Запросы разнесены с учётом 20-секундного лимита Simkl; heartbeat нет.',
            connect_first: 'Сначала подключите Simkl.',
            threshold_name: 'Порог завершения в Simkl',
            threshold_description: 'Порог применяется только при остановке. Значение по умолчанию Simkl — 80%.',
            default_80: '80% (по умолчанию)',
            debug_name: 'DEBUG — подробный журнал',
            debug_description: 'По умолчанию включён. При отключении INFO/DEBUG-события не записываются; предупреждения и ошибки продолжают сохраняться.',
            debug_enabled: 'Подробный журнал DEBUG включён.',
            debug_disabled: 'DEBUG выключен. Предупреждения и ошибки продолжают записываться.',
            export_name: 'Экспортировать журнал',
            export_description: 'Подробный журнал событий плеера и Simkl v{version}. URL потоков и авторизационные данные исключаются из журнала.',
            clear_name: 'Очистить журнал',
            clear_description: 'Удалить накопленные записи журнала.',
            last_error_name: 'Показать последнюю ошибку JavaScript',
            last_error_description: 'Показывает последнюю ошибку, перехваченную после запуска плагина.',
            remember_saved: 'Авторизация Simkl сохранена на этом устройстве.',
            remember_save_failed: 'Не удалось сохранить refresh token в Lampa Storage.',
            remember_enabled: 'Настройка включена. Авторизация сохранится после следующего подключения Simkl.',
            remember_removed: 'Сохранённый refresh token удалён. Текущее подключение останется активным до закрытия ByLampa.',
            js_error_no_text: 'без текста',
            log_cleared_by_user: 'Журнал очищен пользователем.',
            copy_code_success: 'Код Simkl скопирован.',
            copy_code_failure: 'Не удалось скопировать код. Он остаётся на экране.',
            copy_link_success: 'Ссылка Simkl скопирована.',
            copy_link_failure: 'Не удалось скопировать ссылку.',
            line_suffix: ' (строка {line})',
            external_player_note: 'Воспроизведение передано внешнему плееру; события внутреннего видео недоступны.',
            log_note: 'ByLampa ↔ Simkl: AUTH V2 и scrobbling. Токены пользователя никогда не записываются в журнал.'
        },
        en: {
            input_unavailable: 'Text input is not available in this Lampa build.',
            client_id_title: 'Simkl AUTH V2 Client ID',
            client_saved: 'Simkl Client ID saved.',
            client_cleared: 'Simkl Client ID cleared.',
            auth_wrong_client: 'The saved Simkl authorization belongs to a different Client ID. Connect the account again.',
            auth_expired: 'The saved Simkl authorization has expired. Connect the account again.',
            auth_restored: 'Simkl connection restored automatically.',
            auth_restore_network: 'Simkl could not be restored right now. Re-authorization is not required yet; check the network connection.',
            auth_migrated_remember: 'The existing Simkl connection was migrated; the refresh token was saved on this device.',
            auth_migrated_memory: 'The existing Simkl connection was migrated to memory. Reconnect after restarting the app.',
            token_response_incomplete: 'Simkl returned an incomplete token response.',
            scope_missing: 'The Simkl token does not include media:write. Authorize again with the required scope.',
            auth_storage_failed: 'Simkl connected, but authorization could not be saved. Check available storage space.',
            no_connection: 'No Simkl connection.',
            not_connected_or_client_changed: 'Simkl is not connected or the Client ID has changed.',
            client_id_required: 'Simkl AUTH V2 Client ID is not configured.',
            sync_endpoints_only: 'Only Simkl Sync API endpoints are allowed.',
            search_endpoints_only: 'Only Simkl Search API media endpoints are allowed.',
            method_not_allowed: 'This Simkl API method is not allowed.',
            auth_modal_unavailable: 'The authorization dialog is not available in this ByLampa build.',
            auth_intro: 'Open Simkl on this device or another device and approve the connection.',
            auth_code: 'Authorization code',
            auth_expires: 'The code expires in about {minutes} min. Keep this window open while entering the code.',
            copy_code: 'Copy code',
            copy_link: 'Copy link',
            open_simkl: 'Open Simkl',
            cancel: 'Cancel',
            browser_failed: 'Could not open the browser. The link is still available in the authorization window.',
            auth_cancelled: 'Simkl connection cancelled.',
            enter_client_id: 'Enter the Simkl AUTH V2 Client ID in the plugin settings first.',
            requesting_code: 'Requesting a Simkl authorization code…',
            device_code_missing: 'Simkl did not return device_code/user_code.',
            auth_start_failed: 'Could not start Simkl authorization: {error}',
            code_expired: 'The Simkl code has expired. Start the connection again.',
            connected_until_close: 'Simkl is connected until ByLampa closes. Enable “Send progress to Simkl”. Re-authorization will be required after restarting the app.',
            auth_failed: 'Simkl authorization did not complete: {error}',
            auth_revoked_expired: 'The Simkl connection has expired or was revoked. Connect the account again.',
            disconnect_local: 'Simkl connection removed from memory and persistent storage.',
            disconnect_revoked: 'Simkl disconnected; the token was revoked.',
            disconnect_revoke_failed: 'The connection was removed from memory, but Simkl did not confirm token revocation.',
            card_metadata_missing: 'Could not get the movie/show card and season/episode numbers.',
            logs_exported: 'ByLampa ↔ Simkl log exported.',
            logs_export_failed: 'Could not export the log. Check whether file downloads are supported.',
            logs_cleared: 'Log cleared.',
            runtime_error: 'JavaScript error captured: {message}{suffix}',
            no_runtime_errors: 'No JavaScript errors have been captured since v{version} started.',
            plugin_init_failed: 'Could not initialize ByLampa ↔ Simkl v{version}: {error}',
            settings_component: 'ByLampa ↔ Simkl',
            account_status_name: 'Simkl subscription',
            account_status_not_connected: 'Connect Simkl to check the account plan.',
            account_status_unknown: 'The account plan has not been checked yet.',
            account_status_checking: 'Checking the Simkl account plan…',
            account_status_checking_last: 'Checking… Last known value: {plan} · {date}',
            account_status_value: '{plan} · checked: {date}',
            account_status_stale: 'Could not refresh. Last known value: {plan} · {date}',
            account_status_unavailable: 'Could not retrieve the Simkl account status.',
            account_refresh_name: 'Refresh account status',
            account_refresh_success: 'Simkl account status updated: {plan}.',
            account_refresh_not_connected: 'Connect Simkl first.',
            account_refresh_failed: 'Could not refresh the Simkl account status: {error}',
            account_plan_free: 'FREE',
            account_plan_pro: 'PRO',
            account_plan_vip: 'VIP',
            client_id_name: 'Simkl AUTH V2 Client ID',
            client_id_description: 'Select to enter or change the public Client ID for your Simkl AUTH V2 application.',
            client_id_not_set: 'Not set',
            connect_name: 'Connect Simkl',
            connect_description: 'Get a Device Code and approve the connection at simkl.com/pin.',
            remember_name: 'Remember authorization on this device',
            remember_description: 'Store only the refresh token in Lampa Storage to restore the connection after a restart. WARNING: other JavaScript plugins on this page may be able to read this token. Enable this only on a trusted personal device.',
            disconnect_name: 'Disconnect Simkl',
            disconnect_description: 'Revoke the current session and remove tokens from the application memory.',
            scrobble_name: 'Send progress to Simkl',
            auto_add_show_watching_name: 'Add new shows to Watching',
            auto_add_show_watching_description: 'When a show not yet in your Simkl library is played for the first time, automatically add it to Watching. Existing statuses are not changed.',
            scrobble_description: 'Send start/pause/stop on player events. Requests respect Simkl’s 20-second limit; no heartbeat requests are sent.',
            connect_first: 'Connect Simkl first.',
            threshold_name: 'Simkl completion threshold',
            threshold_description: 'The threshold is applied when playback stops. Simkl default is 80%.',
            default_80: '80% (default)',
            debug_name: 'DEBUG — detailed logging',
            debug_description: 'Enabled by default. When disabled, INFO/DEBUG events are skipped; warnings and errors continue to be stored.',
            debug_enabled: 'Detailed DEBUG logging enabled.',
            debug_disabled: 'DEBUG disabled. Warnings and errors will still be recorded.',
            export_name: 'Export log',
            export_description: 'Detailed player and Simkl event log v{version}. Stream URLs and authorization data are excluded.',
            clear_name: 'Clear log',
            clear_description: 'Delete stored log entries.',
            last_error_name: 'Show last JavaScript error',
            last_error_description: 'Shows the last error captured since the plugin started.',
            remember_saved: 'Simkl authorization saved on this device.',
            remember_save_failed: 'Could not save the refresh token in Lampa Storage.',
            remember_enabled: 'The option is enabled. Authorization will be saved after the next Simkl connection.',
            remember_removed: 'The stored refresh token was removed. The current connection remains active until ByLampa closes.',
            js_error_no_text: 'no message',
            log_cleared_by_user: 'Log cleared by user.',
            copy_code_success: 'Simkl code copied.',
            copy_code_failure: 'Could not copy the code. It remains visible in the dialog.',
            copy_link_success: 'Simkl link copied.',
            copy_link_failure: 'Could not copy the link.',
            line_suffix: ' (line {line})',
            external_player_note: 'Playback was handed off to an external player; internal video events are unavailable.',
            log_note: 'ByLampa ↔ Simkl: AUTH V2 and scrobbling. User tokens are never written to the log.'
        }
    };

    function language() {
        try {
            var storage = window.Lampa && window.Lampa.Storage;
            if (!storage || typeof storage.get !== 'function') return 'en';

            var configuredLanguage = storage.get('language', 'en');
            var code = String(configuredLanguage || 'en').toLowerCase().split(/[-_]/)[0];
            return code === 'ru' ? 'ru' : 'en';
        }
        catch (error) {
            return 'en';
        }
    }

    function tr(key, values) {
        var lang = language();
        var value = (TEXT[lang] && TEXT[lang][key]) || TEXT.en[key] || key;
        if (values) {
            Object.keys(values).forEach(function (name) {
                value = value.replace(new RegExp('\\{' + name + '\\}', 'g'), String(values[name]));
            });
        }
        return value;
    }


    var existingInstance = window[READY_FLAG];
    if (existingInstance && existingInstance.version === VERSION) return;
    window[READY_FLAG] = { version: VERSION, state: 'loading' };

    var logs = [];
    var currentSession = null;
    var playerListenersAttached = false;
    var storageAvailable = Boolean(window.Lampa && Lampa.Storage);
    var simklDevicePollTimer = null;
    var simklDevicePollState = null;
    var simklAuthModalState = null;
    var simklRefreshPromise = null;
    var simklAuthMemory = null;
    var simklLegacyStorageMigrated = false;
    var simklAccountStatus = null;
    var simklAccountStatusLoading = false;
    var simklAccountStatusError = false;
    var simklAccountStatusPromise = null;
    var simklAccountStatusRequestId = 0;
    var simklAccountStatusElements = [];
    var simklClientIdValueElement = null;
    var SIMKL_SCROBBLE_MIN_INTERVAL_MS = 21000;
    // Coalesce ByLampa's initial play/pause/play timeline-restore sequence into one start request.
    var SIMKL_START_SETTLE_MS = 3000;
    var simklScrobblePending = [];
    var simklScrobbleTimer = null;
    var simklScrobbleInFlight = null;
    var simklLastScrobbleRequestAt = 0;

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


    // Simkl AUTH V2 Device flow. The client_id is public; user tokens stay in
    // JavaScript memory only and are never added to DEBUG log entries.
    function getSetting(name, fallback) {
        try {
            var value = Lampa.Storage && typeof Lampa.Storage.field === 'function'
                ? Lampa.Storage.field(name)
                : undefined;
            if (typeof value !== 'undefined' && value !== null) return value;
        }
        catch (error) {}
        try {
            var stored = Lampa.Storage && typeof Lampa.Storage.get === 'function'
                ? Lampa.Storage.get(name, fallback)
                : fallback;
            return typeof stored === 'undefined' || stored === null ? fallback : stored;
        }
        catch (error) {
            return fallback;
        }
    }

    function debugLoggingEnabled() {
        var value = getSetting(DEBUG_LOGGING_KEY, true);
        return value === true || value === 'true' || value === 1;
    }

    function simklClientId() {
        return String(getSetting(SIMKL_CLIENT_ID_KEY, '') || '').trim();
    }

    function renderSimklClientIdValueElement(item) {
        if (!item || typeof item.append !== 'function') return;

        var valueElement = $('<div class="settings-param__value"></div>');
        valueElement.text(simklClientId() || tr('client_id_not_set'));
        item.append(valueElement);
        simklClientIdValueElement = valueElement;
    }

    function updateSimklClientIdValueElement() {
        if (!simklClientIdValueElement || typeof simklClientIdValueElement.text !== 'function') return;
        simklClientIdValueElement.text(simklClientId() || tr('client_id_not_set'));
    }

    function editSimklClientId() {
        if (!Lampa.Input || typeof Lampa.Input.edit !== 'function') {
            notify(tr('input_unavailable'));
            return;
        }

        Lampa.Input.edit({
            title: tr('client_id_title'),
            value: simklClientId(),
            free: true,
            nosave: true,
            nomic: true,
            confirmOnly: true
        }, function (value) {
            var clientId = String(value || '').trim();
            var previousClientId = simklClientId();
            Lampa.Storage.set(SIMKL_CLIENT_ID_KEY, clientId);
            updateSimklClientIdValueElement();
            if (clientId !== previousClientId) clearSimklAccountStatus();
            notify(clientId ? tr('client_saved') : tr('client_cleared'));
        });
    }

    function simklIsEnabled() {
        return getSetting(SIMKL_SCROBBLE_ENABLED_KEY, false) === true ||
            getSetting(SIMKL_SCROBBLE_ENABLED_KEY, false) === 'true';
    }

    function simklMinProgress() {
        var value = parseInt(getSetting(SIMKL_MIN_PROGRESS_KEY, 80), 10);
        if (!isFinite(value) || value < 50 || value > 100) return 80;
        return value;
    }

    function isValidSimklAccountPlan(plan) {
        return plan === 'free' || plan === 'pro' || plan === 'vip';
    }

    function loadSimklAccountStatus() {
        try {
            var saved = Lampa.Storage.get(SIMKL_ACCOUNT_STATUS_KEY, null);
            if (!isObject(saved) ||
                saved.client_id !== simklClientId() ||
                !isValidSimklAccountPlan(saved.plan) ||
                !isFinite(Number(saved.account_id)) ||
                Number(saved.account_id) <= 0 ||
                !saved.checked_at ||
                !isFinite(Date.parse(saved.checked_at))) {
                simklAccountStatus = null;
                Lampa.Storage.set(SIMKL_ACCOUNT_STATUS_KEY, null);
                return;
            }

            simklAccountStatus = {
                client_id: String(saved.client_id),
                account_id: Number(saved.account_id),
                plan: saved.plan,
                checked_at: String(saved.checked_at)
            };
        }
        catch (error) {
            simklAccountStatus = null;
            appendLog('WARN', 'simkl.account_status.cache_read_failed', {
                message: cleanString(error && error.message, 180)
            });
        }
    }

    function clearSimklAccountStatus() {
        simklAccountStatusRequestId += 1;
        simklAccountStatusPromise = null;
        simklAccountStatus = null;
        simklAccountStatusLoading = false;
        simklAccountStatusError = false;

        try {
            Lampa.Storage.set(SIMKL_ACCOUNT_STATUS_KEY, null);
        }
        catch (error) {
            appendLog('WARN', 'simkl.account_status.cache_clear_failed', {
                message: cleanString(error && error.message, 180)
            });
        }

        updateSimklAccountStatusElements();
    }

    function simklAccountPlanLabel(plan) {
        if (plan === 'free') return tr('account_plan_free');
        if (plan === 'pro') return tr('account_plan_pro');
        if (plan === 'vip') return tr('account_plan_vip');
        return '';
    }

    function formatSimklAccountCheckedAt(value) {
        var date = new Date(value);
        if (!isFinite(date.getTime())) return String(value || '');
        return Lampa.Utils.parseTime(date.getTime()).briefly;
    }

    function simklAccountStatusDescription() {
        if (!getSimklAuth()) return tr('account_status_not_connected');

        var lastKnown = simklAccountStatus;
        var lastValues = lastKnown ? {
            plan: simklAccountPlanLabel(lastKnown.plan),
            date: formatSimklAccountCheckedAt(lastKnown.checked_at)
        } : null;

        if (simklAccountStatusLoading) {
            return lastValues
                ? tr('account_status_checking_last', lastValues)
                : tr('account_status_checking');
        }

        if (simklAccountStatusError) {
            return lastValues
                ? tr('account_status_stale', lastValues)
                : tr('account_status_unavailable');
        }

        if (!lastValues) return tr('account_status_unknown');
        return tr('account_status_value', lastValues);
    }

    function renderSimklAccountStatusElement(item) {
        if (!item || !item.length) return;
        if (typeof item.removeClass === 'function') item.removeClass('selector');
        item.find('.settings-param__descr').text(simklAccountStatusDescription());
    }

    function updateSimklAccountStatusElements() {
        var body = typeof document !== 'undefined' ? document.body : null;
        simklAccountStatusElements = simklAccountStatusElements.filter(function (item) {
            if (!item || !item.length) return false;
            if (body && typeof body.contains === 'function' && !body.contains(item[0])) return false;
            renderSimklAccountStatusElement(item);
            return true;
        });
    }

    // Simkl's security guidance explicitly forbids persisting browser refresh
    // tokens in localStorage-like stores. Keep both tokens in this JS runtime only.
    // A one-time migration removes credentials written by v0.2.1 from Lampa Storage.
    function rememberSimklAuthEnabled() {
        var value = getSetting(SIMKL_REMEMBER_AUTH_KEY, false);
        return value === true || value === 'true' || value === 1;
    }

    function clearRememberedSimklAuth() {
        try {
            Lampa.Storage.set(SIMKL_REMEMBERED_REFRESH_KEY, null);
        }
        catch (error) {}
    }

    function persistRememberedSimklAuth(auth) {
        if (!rememberSimklAuthEnabled() || !isObject(auth) || !auth.client_id || !auth.refresh_token) {
            return false;
        }

        var saved = {
            client_id: String(auth.client_id),
            refresh_token: String(auth.refresh_token),
            refresh_expires_at: Date.now() + SIMKL_REFRESH_TOKEN_LIFETIME_MS,
            saved_at: nowIso()
        };

        try {
            Lampa.Storage.set(SIMKL_REMEMBERED_REFRESH_KEY, saved);
            var check = Lampa.Storage.get(SIMKL_REMEMBERED_REFRESH_KEY, null);
            return isObject(check) &&
                check.client_id === saved.client_id &&
                check.refresh_token === saved.refresh_token;
        }
        catch (error) {
            return false;
        }
    }

    function restoreRememberedSimklAuth() {
        if (!rememberSimklAuthEnabled()) {
            clearRememberedSimklAuth();
            return;
        }

        var saved;
        try {
            saved = Lampa.Storage.get(SIMKL_REMEMBERED_REFRESH_KEY, null);
        }
        catch (error) {
            appendLog('WARN', 'simkl.auth.restore_failed', {
                reason: 'storage_read_failed',
                message: cleanString(error && error.message, 180)
            });
            return;
        }

        if (!isObject(saved) || !saved.refresh_token) return;

        if (!simklClientId() || saved.client_id !== simklClientId()) {
            clearRememberedSimklAuth();
            notify(tr('auth_wrong_client'));
            return;
        }

        if (Number(saved.refresh_expires_at) <= Date.now()) {
            clearRememberedSimklAuth();
            notify(tr('auth_expired'));
            return;
        }

        simklAuthMemory = {
            client_id: String(saved.client_id),
            access_token: '',
            refresh_token: String(saved.refresh_token),
            expires_at: 0,
            scope: 'media:read media:write',
            connected_at: saved.saved_at || nowIso()
        };

        appendLog('INFO', 'simkl.auth.restore_started', {
            method: 'refresh_token',
            token_storage: 'lampa_storage'
        });

        refreshSimklAccessToken().then(function () {
            appendLog('INFO', 'simkl.auth.restored', {
                auth_version: 'v2',
                token_storage: 'remembered_refresh_token'
            });
            notify(tr('auth_restored'));
            refreshSimklAccountStatus(false);
        }).catch(function (error) {
            appendLog('WARN', 'simkl.auth.restore_failed', {
                status: error.status || 0,
                code: error.apiCode || '',
                message: cleanString(error.message, 180)
            });
            if (error.status !== 400 && error.status !== 401) {
                notify(tr('auth_restore_network'));
            }
        });
    }

    function migrateLegacySimklAuth() {
        if (simklLegacyStorageMigrated) return;
        simklLegacyStorageMigrated = true;

        try {
            var legacy = Lampa.Storage.get(SIMKL_AUTH_STORAGE_KEY, null);
            Lampa.Storage.set(SIMKL_AUTH_STORAGE_KEY, null);

            if (isObject(legacy) &&
                legacy.client_id === simklClientId() &&
                legacy.access_token &&
                legacy.refresh_token) {
                simklAuthMemory = legacy;
                if (rememberSimklAuthEnabled()) persistRememberedSimklAuth(legacy);
                notify(rememberSimklAuthEnabled()
                    ? tr('auth_migrated_remember')
                    : tr('auth_migrated_memory'));
            }
        }
        catch (error) {
            simklAuthMemory = null;
        }
    }

    function getSimklAuth() {
        migrateLegacySimklAuth();
        if (!isObject(simklAuthMemory)) return null;
        if (!simklClientId() || simklAuthMemory.client_id !== simklClientId()) {
            simklAuthMemory = null;
            return null;
        }
        if (!simklAuthMemory.refresh_token) {
            simklAuthMemory = null;
            return null;
        }
        return simklAuthMemory;
    }

    function storeSimklTokenResponse(tokenData, clientId) {
        if (!isObject(tokenData) || !tokenData.access_token || !tokenData.refresh_token) {
            throw new Error(tr('token_response_incomplete'));
        }

        var scope = String(tokenData.scope || '');
        if (scope.split(/\s+/).indexOf('media:write') < 0) {
            throw new Error(tr('scope_missing'));
        }

        var auth = {
            client_id: clientId,
            access_token: String(tokenData.access_token),
            refresh_token: String(tokenData.refresh_token),
            expires_at: Date.now() + (Number(tokenData.expires_in) || 604800) * 1000,
            scope: scope,
            connected_at: nowIso()
        };

        simklAuthMemory = auth;
        if (rememberSimklAuthEnabled()) {
            if (!persistRememberedSimklAuth(auth)) {
                notify(tr('auth_storage_failed'));
            }
        }
        return auth;
    }

    function formEncode(values) {
        return Object.keys(values).map(function (key) {
            return encodeURIComponent(key) + '=' + encodeURIComponent(String(values[key]));
        }).join('&');
    }

    function parseJsonResponse(response) {
        return response.text().then(function (text) {
            var data = {};
            if (text) {
                try { data = JSON.parse(text); }
                catch (error) { data = { message: cleanString(text, 300) }; }
            }

            if (!response.ok) {
                var message = data.message || data.error_description || data.error || ('HTTP ' + response.status);
                var failure = new Error(cleanString(message, 220));
                failure.status = response.status;
                failure.apiCode = data.error || data.code || '';
                throw failure;
            }

            return data;
        });
    }

    function simklOAuthPost(path, values) {
        return fetch(SIMKL_API_BASE + path, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: formEncode(values)
        }).then(parseJsonResponse);
    }

    function notify(text) {
        if (Lampa.Noty && typeof Lampa.Noty.show === 'function') Lampa.Noty.show(text);
        else if (window.console && typeof console.log === 'function') console.log('[ByLampa-Simkl]', text);
    }

    function cancelSimklDevicePoll() {
        if (simklDevicePollTimer) clearTimeout(simklDevicePollTimer);
        simklDevicePollTimer = null;
        simklDevicePollState = null;
    }

    function closeSimklAuthModal() {
        var modalState = simklAuthModalState;
        if (!modalState) return;
        simklAuthModalState = null;

        try {
            if (Lampa.Modal && typeof Lampa.Modal.close === 'function' &&
                (typeof Lampa.Modal.opened !== 'function' || Lampa.Modal.opened())) {
                Lampa.Modal.close();
            }
        }
        catch (error) {}

        try {
            if (modalState.previousController && Lampa.Controller && typeof Lampa.Controller.toggle === 'function') {
                Lampa.Controller.toggle(modalState.previousController);
            }
        }
        catch (error) {}
    }

    function copySimklAuthValue(value, successMessage, failureMessage) {
        var copied = false;

        try {
            if (Lampa.Utils && typeof Lampa.Utils.copyTextToClipboard === 'function') {
                Lampa.Utils.copyTextToClipboard(value, function () {
                    notify(successMessage);
                }, function () {
                    notify(failureMessage);
                });
                copied = true;
            }
        }
        catch (error) {}

        if (!copied) {
            try {
                if (window.navigator && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                    navigator.clipboard.writeText(value).then(function () {
                        notify(successMessage);
                    }).catch(function () {
                        notify(failureMessage);
                    });
                    copied = true;
                }
            }
            catch (error) {}
        }

        if (!copied) notify(failureMessage);
    }

    function showSimklAuthModal(userCode, verificationUrl, expiresAt) {
        if (!Lampa.Modal || typeof Lampa.Modal.open !== 'function') {
            throw new Error(tr('auth_modal_unavailable'));
        }

        var previousController = 'settings_component';
        try {
            var activeController = Lampa.Controller && typeof Lampa.Controller.enabled === 'function'
                ? Lampa.Controller.enabled()
                : null;
            if (activeController && activeController.name) previousController = activeController.name;
        }
        catch (error) {}

        var minutesLeft = Math.max(1, Math.ceil((expiresAt - Date.now()) / 60000));
        var $content = $('<div style="text-align:center; padding:0.5em 0.2em;"></div>');
        var $intro = $('<div style="line-height:1.5; margin-bottom:0.8em;"></div>')
            .text(tr('auth_intro'));
        var $url = $('<div style="font-size:1em; opacity:0.9; overflow-wrap:anywhere; margin:0.5em 0 1em;"></div>')
            .text(verificationUrl);
        var $codeLabel = $('<div style="font-size:0.9em; opacity:0.75; margin-bottom:0.35em;"></div>')
            .text(tr('auth_code'));
        var $code = $('<div style="font-size:2em; font-weight:bold; letter-spacing:0.18em; line-height:1.5; padding:0.35em 0.5em; background:rgba(128,128,128,0.18); border-radius:0.35em; user-select:text;"></div>')
            .text(userCode);
        var $hint = $('<div style="font-size:0.9em; opacity:0.7; line-height:1.5; margin-top:0.9em;"></div>')
            .text(tr('auth_expires', { minutes: minutesLeft }));
        $content.append($intro, $url, $codeLabel, $code, $hint);

        simklAuthModalState = {
            previousController: previousController,
            user_code: userCode,
            verification_url: verificationUrl
        };

        try {
            Lampa.Modal.open({
                title: tr('connect_name'),
                html: $content,
                size: 'medium',
                mask: true,
                buttons: [
                    {
                        name: tr('copy_code'),
                        onSelect: function () {
                            copySimklAuthValue(userCode, tr('copy_code_success'), tr('copy_code_failure'));
                        }
                    },
                    {
                        name: tr('copy_link'),
                        onSelect: function () {
                            copySimklAuthValue(verificationUrl, tr('copy_link_success'), tr('copy_link_failure'));
                        }
                    },
                    {
                        name: tr('open_simkl'),
                        onSelect: function () {
                            try {
                                var opened = window.open(verificationUrl, '_blank');
                                if (!opened) notify(tr('browser_failed'));
                            }
                            catch (error) {
                                notify(tr('browser_failed'));
                            }
                        }
                    },
                    {
                        name: tr('cancel'),
                        onSelect: function () {
                            cancelSimklDevicePoll();
                            closeSimklAuthModal();
                            notify(tr('auth_cancelled'));
                        }
                    }
                ],
                onBack: function () {
                    cancelSimklDevicePoll();
                    closeSimklAuthModal();
                    notify(tr('auth_cancelled'));
                }
            });
        }
        catch (error) {
            simklAuthModalState = null;
            throw error;
        }
    }

    function startSimklDeviceAuthorization() {
        var clientId = simklClientId();
        if (!clientId) {
            notify(tr('enter_client_id'));
            return;
        }

        cancelSimklDevicePoll();
        closeSimklAuthModal();
        notify(tr('requesting_code'));

        simklOAuthPost('/oauth2/device', {
            client_id: clientId,
            scope: 'media:read media:write'
        }).then(function (data) {
            if (!data.device_code || !data.user_code) throw new Error(tr('device_code_missing'));

            var interval = Math.max(5, Number(data.interval) || 5) * 1000;
            var expiresIn = Math.max(1, Number(data.expires_in) || 900);
            var expiresAt = Date.now() + expiresIn * 1000;
            var verificationUrl = String(data.verification_uri_complete || data.verification_uri || 'https://simkl.com/pin');

            simklDevicePollState = {
                device_code: String(data.device_code),
                client_id: clientId,
                expires_at: expiresAt,
                interval_ms: interval
            };

            showSimklAuthModal(String(data.user_code), verificationUrl, expiresAt);
            // The first token poll must wait the server-provided interval (5s by default).
            simklDevicePollTimer = setTimeout(pollSimklDeviceAuthorization, interval);
        }).catch(function (error) {
            cancelSimklDevicePoll();
            closeSimklAuthModal();
            appendLog('ERROR', 'simkl.auth.device_failed', {
                status: error.status || 0,
                code: error.apiCode || '',
                message: cleanString(error.message, 220)
            });
            notify(tr('auth_start_failed', { error: cleanString(error.message, 180) }));
        });
    }

    function pollSimklDeviceAuthorization() {
        var state = simklDevicePollState;
        if (!state) return;

        if (Date.now() >= state.expires_at) {
            cancelSimklDevicePoll();
            closeSimklAuthModal();
            notify(tr('code_expired'));
            return;
        }

        simklOAuthPost('/oauth2/token', {
            grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
            client_id: state.client_id,
            device_code: state.device_code
        }).then(function (tokenData) {
            var auth = storeSimklTokenResponse(tokenData, state.client_id);
            clearSimklAccountStatus();
            cancelSimklDevicePoll();
            closeSimklAuthModal();
            appendLog('INFO', 'simkl.auth.connected', {
                auth_version: 'v2',
                scope: auth.scope,
                token_storage: 'memory_only'
            });
            notify(tr('connected_until_close'));
            refreshSimklAccountStatus(false);
        }).catch(function (error) {
            if (!simklDevicePollState) return;

            if (error.apiCode === 'authorization_pending') {
                simklDevicePollTimer = setTimeout(pollSimklDeviceAuthorization, simklDevicePollState.interval_ms);
                return;
            }

            if (error.apiCode === 'slow_down') {
                simklDevicePollState.interval_ms += 5000;
                simklDevicePollTimer = setTimeout(pollSimklDeviceAuthorization, simklDevicePollState.interval_ms);
                return;
            }

            cancelSimklDevicePoll();
            closeSimklAuthModal();
            appendLog('ERROR', 'simkl.auth.poll_failed', {
                status: error.status || 0,
                code: error.apiCode || '',
                message: cleanString(error.message, 220)
            });
            notify(tr('auth_failed', { error: cleanString(error.message, 180) }));
        });
    }

    function refreshSimklAccessToken() {
        if (simklRefreshPromise) return simklRefreshPromise;

        var auth = getSimklAuth();
        if (!auth) return Promise.reject(new Error(tr('no_connection')));

        simklRefreshPromise = simklOAuthPost('/oauth2/token', {
            grant_type: 'refresh_token',
            client_id: auth.client_id,
            refresh_token: auth.refresh_token
        }).then(function (data) {
            var updated = storeSimklTokenResponse(data, auth.client_id);
            return updated.access_token;
        }).catch(function (error) {
            if (error.status === 400 || error.status === 401) {
                simklAuthMemory = null;
                Lampa.Storage.set(SIMKL_AUTH_STORAGE_KEY, null);
                clearRememberedSimklAuth();
                Lampa.Storage.set(SIMKL_SCROBBLE_ENABLED_KEY, false);
                notify(tr('auth_revoked_expired'));
            }
            throw error;
        }).then(function (result) {
            simklRefreshPromise = null;
            return result;
        }, function (error) {
            simklRefreshPromise = null;
            throw error;
        });

        return simklRefreshPromise;
    }

    function getSimklAccessToken() {
        var auth = getSimklAuth();
        if (!auth) return Promise.reject(new Error(tr('not_connected_or_client_changed')));

        if (auth.access_token && Number(auth.expires_at) > Date.now() + 60000) {
            return Promise.resolve(auth.access_token);
        }

        return refreshSimklAccessToken();
    }

    // Companion-plugin bridge: keep credentials and token refresh inside the main plugin.
    function simklApiFetch(method, path, body) {
        var clientId = simklClientId();
        if (!clientId) return Promise.reject(new Error(tr('client_id_required')));
        function send(accessToken) {
            var query = [
                'client_id=' + encodeURIComponent(clientId),
                'app-name=' + encodeURIComponent(SIMKL_APP_NAME),
                'app-version=' + encodeURIComponent(VERSION)
            ];
            var options = { method: method, headers: { 'Authorization': 'Bearer ' + accessToken } };
            if (typeof body !== 'undefined') {
                options.headers['Content-Type'] = 'application/json';
                options.body = JSON.stringify(body);
            }
            var separator = path.indexOf('?') >= 0 ? '&' : '?';
            return fetch(SIMKL_API_BASE + path + separator + query.join('&'), options).then(parseJsonResponse);
        }
        return getSimklAccessToken().then(function (token) {
            return send(token).catch(function (error) {
                if (error.status !== 401 || error.apiCode === 'user_token_required') throw error;
                return refreshSimklAccessToken().then(send);
            });
        });
    }


    function simklApiRequest(method, path, body) {
        if (!simklClientId()) return Promise.reject(new Error(tr('client_id_required')));
        if (typeof path !== 'string' || path.indexOf('/sync/') !== 0) {
            return Promise.reject(new Error(tr('sync_endpoints_only')));
        }
        method = String(method || 'GET').toUpperCase();
        if (method !== 'GET' && method !== 'POST') {
            return Promise.reject(new Error(tr('method_not_allowed')));
        }
        return simklApiFetch(method, path, body);
    }


    // Public catalog search is read-only; it needs the app Client ID, not a user token.
    // Keep it separate from the authenticated Sync bridge and restrict its routes.
    function simklApiSearch(path) {
        var clientId = simklClientId();
        if (!clientId) return Promise.reject(new Error(tr('client_id_required')));
        if (typeof path !== 'string' || !/^\/search\/(?:movie|tv|anime|id)(?:\?|$)/.test(path)) {
            return Promise.reject(new Error(tr('search_endpoints_only')));
        }
        var separator = path.indexOf('?') >= 0 ? '&' : '?';
        var query = [
            'client_id=' + encodeURIComponent(clientId),
            'app-name=' + encodeURIComponent(SIMKL_APP_NAME),
            'app-version=' + encodeURIComponent(VERSION)
        ];
        return fetch(SIMKL_API_BASE + path + separator + query.join('&'), {
            method: 'GET',
            headers: { 'Accept': 'application/json' }
        }).then(parseJsonResponse);
    }


    function requestSimklUserSettings() {
        var clientId = simklClientId();
        if (!clientId) return Promise.reject(new Error(tr('client_id_required')));

        function send(accessToken) {
            var query = [
                'client_id=' + encodeURIComponent(clientId),
                'app-name=' + encodeURIComponent(SIMKL_APP_NAME),
                'app-version=' + encodeURIComponent(VERSION)
            ];

            return fetch(SIMKL_API_BASE + '/users/settings?' + query.join('&'), {
                method: 'GET',
                headers: {
                    'Authorization': 'Bearer ' + accessToken,
                    'Accept': 'application/json'
                }
            }).then(parseJsonResponse);
        }

        return getSimklAccessToken().then(function (accessToken) {
            return send(accessToken).catch(function (error) {
                if (error.status !== 401 || error.apiCode === 'user_token_required') throw error;
                return refreshSimklAccessToken().then(send);
            });
        });
    }

    function refreshSimklAccountStatus(manual) {
        if (!getSimklAuth()) {
            if (manual) notify(tr('account_refresh_not_connected'));
            updateSimklAccountStatusElements();
            return Promise.resolve(false);
        }

        if (simklAccountStatusPromise) return simklAccountStatusPromise;

        var requestId = ++simklAccountStatusRequestId;
        simklAccountStatusLoading = true;
        simklAccountStatusError = false;
        updateSimklAccountStatusElements();

        simklAccountStatusPromise = requestSimklUserSettings().then(function (data) {
            if (requestId !== simklAccountStatusRequestId) return false;

            var account = data && data.account;
            var accountId = account ? Number(account.id) : NaN;
            var plan = account && typeof account.type === 'string'
                ? account.type.toLowerCase()
                : '';

            if (!isFinite(accountId) || accountId <= 0 || !isValidSimklAccountPlan(plan)) {
                throw new Error('Simkl returned an invalid account settings response.');
            }

            var status = {
                client_id: simklClientId(),
                account_id: accountId,
                plan: plan,
                checked_at: nowIso()
            };

            simklAccountStatus = status;
            simklAccountStatusError = false;

            try {
                Lampa.Storage.set(SIMKL_ACCOUNT_STATUS_KEY, status);
            }
            catch (storageError) {
                appendLog('WARN', 'simkl.account_status.cache_write_failed', {
                    message: cleanString(storageError && storageError.message, 180)
                });
            }

            appendLog('INFO', 'simkl.account_status.updated', {
                account_id: accountId,
                plan: plan,
                checked_at: status.checked_at
            });

            if (manual) notify(tr('account_refresh_success', {
                plan: simklAccountPlanLabel(plan)
            }));

            return true;
        }).catch(function (error) {
            if (requestId !== simklAccountStatusRequestId) return false;

            simklAccountStatusError = true;
            appendLog('WARN', 'simkl.account_status.refresh_failed', {
                status: error.status || 0,
                code: error.apiCode || '',
                message: cleanString(error && error.message, 220)
            });

            if (manual) {
                notify(tr('account_refresh_failed', {
                    error: cleanString(error && error.message ? error.message : 'Unknown error', 120)
                }));
            }

            return false;
        }).then(function (result) {
            if (requestId === simklAccountStatusRequestId) {
                simklAccountStatusLoading = false;
                simklAccountStatusPromise = null;
                updateSimklAccountStatusElements();
            }
            return result;
        });

        return simklAccountStatusPromise;
    }

    function addNewShowsToWatchingEnabled() {
        var value = Lampa.Storage.get(SIMKL_AUTO_ADD_SHOW_WATCHING_KEY, true);
        return value !== false && value !== 'false';
    }

    function showIdsMatch(left, right) {
        if (!isObject(left) || !isObject(right)) return false;
        var keys = ['simkl', 'imdb', 'tmdb', 'tvdb', 'mal', 'anidb', 'anilist', 'kitsu'];
        return keys.some(function (key) {
            if (left[key] === null || typeof left[key] === 'undefined' || left[key] === '') return false;
            if (right[key] === null || typeof right[key] === 'undefined' || right[key] === '') return false;
            return String(left[key]).toLowerCase() === String(right[key]).toLowerCase();
        });
    }

    function ensureShowWatching(session) {
        var show = session && session.simkl_item && session.simkl_item.show;
        if (!show) return Promise.resolve(false);

        var ids = isObject(show.ids) ? show.ids : {};
        if (!Object.keys(ids).some(function (key) {
            return ids[key] !== null && typeof ids[key] !== 'undefined' && ids[key] !== '';
        })) {
            appendLog('WARN', 'simkl.auto_add_show.skipped', {
                playback_session_id: session.id,
                reason: 'No supported external IDs on the Lampa card.'
            });
            return Promise.resolve(false);
        }

        return simklApiRequest('GET', '/sync/all-items/shows').then(function (data) {
            var items;
            if (data === null) items = [];
            else if (isObject(data) && (data.shows === null || Array.isArray(data.shows))) items = data.shows || [];
            else throw new Error('Simkl returned an invalid shows library response.');

            var existing = items.some(function (item) {
                return isObject(item) && showIdsMatch(ids, item.ids);
            });

            if (existing) {
                appendLog('INFO', 'simkl.auto_add_show.already_in_library', {
                    playback_session_id: session.id
                });
                return false;
            }

            return simklApiRequest('POST', '/sync/add-to-list', {
                to: 'watching',
                shows: [{ ids: ids }]
            }).then(function (response) {
                appendLog('INFO', 'simkl.auto_add_show.added_to_watching', {
                    playback_session_id: session.id,
                    response_status: response && response.added && response.added.shows &&
                        response.added.shows.status && response.added.shows.status[0]
                        ? response.added.shows.status[0].status || ''
                        : ''
                });
                return true;
            });
        }).catch(function (error) {
            appendLog('WARN', 'simkl.auto_add_show.failed', {
                playback_session_id: session.id,
                status: error.status || 0,
                code: error.apiCode || '',
                message: cleanString(error.message, 180)
            });
            return false;
        });
    }

    function simklApiPost(action, body, onSend) {
        var clientId = simklClientId();
        if (!clientId) return Promise.reject(new Error(tr('client_id_required')));

        function send(accessToken) {
            var query = [
                'client_id=' + encodeURIComponent(clientId),
                'app-name=' + encodeURIComponent(SIMKL_APP_NAME),
                'app-version=' + encodeURIComponent(VERSION)
            ];

            if (action === 'start' || action === 'stop') query.push('min_progress=' + simklMinProgress());

            if (typeof onSend === 'function') onSend();
            return fetch(SIMKL_API_BASE + '/scrobble/' + action + '?' + query.join('&'), {
                method: 'POST',
                headers: {
                    'Authorization': 'Bearer ' + accessToken,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(body)
            }).then(parseJsonResponse);
        }

        return getSimklAccessToken().then(function (token) {
            return send(token).catch(function (error) {
                if (error.status !== 401 || error.apiCode === 'user_token_required') throw error;
                return refreshSimklAccessToken().then(send);
            });
        });
    }

    function cancelPendingSimklScrobbles() {
        if (simklScrobbleTimer !== null) clearTimeout(simklScrobbleTimer);
        simklScrobbleTimer = null;
        simklScrobblePending = [];
    }

    function disconnectSimkl() {
        cancelSimklDevicePoll();
        cancelPendingSimklScrobbles();
        var auth = getSimklAuth();

        clearRememberedSimklAuth();
        clearSimklAccountStatus();

        if (!auth) {
            simklAuthMemory = null;
            Lampa.Storage.set(SIMKL_AUTH_STORAGE_KEY, null);
            Lampa.Storage.set(SIMKL_SCROBBLE_ENABLED_KEY, false);
            notify(tr('disconnect_local'));
            return;
        }

        Lampa.Storage.set(SIMKL_SCROBBLE_ENABLED_KEY, false);
        simklOAuthPost('/oauth2/revoke', {
            client_id: auth.client_id,
            token: auth.refresh_token
        }).then(function () {
            simklAuthMemory = null;
            Lampa.Storage.set(SIMKL_AUTH_STORAGE_KEY, null);
            clearRememberedSimklAuth();
            notify(tr('disconnect_revoked'));
        }).catch(function (error) {
            // Drop the in-memory grant even if the revoke endpoint is unavailable.
            simklAuthMemory = null;
            Lampa.Storage.set(SIMKL_AUTH_STORAGE_KEY, null);
            clearRememberedSimklAuth();
            Lampa.Storage.set(SIMKL_SCROBBLE_ENABLED_KEY, false);
            appendLog('WARN', 'simkl.auth.revoke_failed', {
                status: error.status || 0,
                code: error.apiCode || '',
                message: cleanString(error.message, 180)
            });
            notify(tr('disconnect_revoke_failed'));
        });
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
            if (ids[key] !== null && typeof ids[key] !== 'undefined' && ids[key] !== '') {
                result[key] = ids[key];
            }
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

    function buildSimklItem(session) {
        if (!session) return null;

        var activity = session.activity || {};
        var card = activity.movie || activity.card || (session.playdata && session.playdata.card) || null;
        var fields = session.playdata && session.playdata.fields ? session.playdata.fields : {};
        if (!isObject(card)) return null;

        var title = card.title || card.name || '';
        if (!title) return null;

        var ids = cardIds(card);
        var year = mediaYear(card);
        var season = parseInteger(fields.season);
        var episodeNumber = parseInteger(fields.episode);
        if (season === null) season = parseInteger(card.season);
        if (episodeNumber === null) episodeNumber = parseInteger(card.episode);

        var mediaType = String(card.type || (activity.fields && activity.fields.type) || '').toLowerCase();
        var isAnime = mediaType.indexOf('anime') >= 0 || mediaType.indexOf('аниме') >= 0;
        var result = {};

        if (season !== null && season >= 0 && episodeNumber !== null && episodeNumber > 0) {
            var series = { title: title, ids: ids };
            if (year) series.year = year;
            result[isAnime ? 'anime' : 'show'] = series;
            result.episode = {
                season: season,
                number: episodeNumber
            };
            if (fields.title && fields.title !== title) result.episode.title = fields.title;
            return result;
        }

        // Do not misclassify a series card as a movie when its episode numbers
        // are missing from playdata. That must be diagnosed, not sent incorrectly.
        if (mediaType.indexOf('scripted') >= 0 || mediaType.indexOf('series') >= 0 ||
            mediaType.indexOf('tv') >= 0 || isAnime) return null;

        result.movie = { title: title, ids: ids };
        if (year) result.movie.year = year;
        return result;
    }

    function progressFromState(state) {
        if (!isObject(state) || typeof state.videoDuration !== 'number' ||
            !isFinite(state.videoDuration) || state.videoDuration <= 0 ||
            typeof state.currentTime !== 'number' || !isFinite(state.currentTime) ||
            state.currentTime < 0) return 0;

        if (state.ended === true) return 100;
        var progress = state.currentTime / state.videoDuration * 100;
        return Math.max(0, Math.min(100, Math.round(progress * 100) / 100));
    }


    function findPendingSimklScrobble(sessionId) {
        for (var i = 0; i < simklScrobblePending.length; i++) {
            if (simklScrobblePending[i].session.id === sessionId) return simklScrobblePending[i];
        }
        return null;
    }

    function hasQueuedSimklScrobble(sessionId) {
        if (findPendingSimklScrobble(sessionId)) return true;
        return Boolean(simklScrobbleInFlight && simklScrobbleInFlight.session.id === sessionId);
    }

    function scheduleSimklScrobbleDrain() {
        if (simklScrobbleInFlight || !simklScrobblePending.length) return;

        // Recalculate when a queued action is coalesced or replaced. A pending
        // start is held briefly so ByLampa can restore its saved timeline first.
        if (simklScrobbleTimer !== null) {
            clearTimeout(simklScrobbleTimer);
            simklScrobbleTimer = null;
        }

        var nextAllowedAt = simklLastScrobbleRequestAt
            ? simklLastScrobbleRequestAt + SIMKL_SCROBBLE_MIN_INTERVAL_MS
            : Date.now();

        var nextItem = simklScrobblePending[0];
        if (nextItem.action === 'start') {
            nextAllowedAt = Math.max(nextAllowedAt, nextItem.queued_at + SIMKL_START_SETTLE_MS);
        }

        var delay = Math.max(0, nextAllowedAt - Date.now());

        simklScrobbleTimer = setTimeout(function () {
            simklScrobbleTimer = null;
            drainSimklScrobbleQueue();
        }, delay);
    }

    function upsertPendingSimklScrobble(item, atFront) {
        var existing = findPendingSimklScrobble(item.session.id);
        if (existing) {
            existing.action = item.action;
            existing.progress = item.progress;
            existing.queued_at = Date.now();
            return existing;
        }

        if (atFront) simklScrobblePending.unshift(item);
        else simklScrobblePending.push(item);
        return item;
    }

    function logSimklScrobbleFailure(item, error) {
        appendLog('WARN', 'simkl.scrobble.failed', {
            playback_session_id: item.session.id,
            action: item.action,
            progress: item.progress,
            status: error.status || 0,
            code: error.apiCode || '',
            message: cleanString(error.message, 180)
        });
    }

    function drainSimklScrobbleQueue() {
        if (simklScrobbleInFlight || !simklScrobblePending.length) return;

        var item = simklScrobblePending.shift();
        simklScrobbleInFlight = item;

        var body = JSON.parse(JSON.stringify(item.session.simkl_item));
        body.progress = Math.max(0, Math.min(100, Math.round(item.progress * 100) / 100));

        // Simkl applies a 20-second per-user scrobble write lock. Start requests
        // from the same player, pauses, final stops and next-episode starts must
        // therefore be spaced. 21 seconds gives a small margin over the lock.
        simklApiPost(item.action, body, function () {
            // Start the cooldown at the actual HTTP attempt, after any token refresh.
            simklLastScrobbleRequestAt = Date.now();
        }).then(function (response) {
            item.session.last_simkl_action = item.action;
            appendLog('INFO', 'simkl.scrobble.' + item.action, {
                playback_session_id: item.session.id,
                progress: body.progress,
                request_action: item.action,
                response_action: response.action || item.action,
                response_id: response.id
            });
        }).catch(function (error) {
            if (item.action === 'stop' && error.status === 409) {
                item.session.last_simkl_action = 'stop';
                appendLog('INFO', 'simkl.scrobble.already_finalized', {
                    playback_session_id: item.session.id,
                    progress: body.progress
                });
                return;
            }

            var isRateLimit = error.status === 400 &&
                /rate.?limit/i.test(String(error.apiCode || error.message || ''));

            if (isRateLimit && (item.retry_count || 0) < 1) {
                // If a newer action arrived while this request was in flight,
                // retry that latest state instead of replaying stale progress.
                var retryItem = item.followUp || item;
                retryItem.followUp = null;
                retryItem.retry_count = (item.retry_count || 0) + 1;
                upsertPendingSimklScrobble(retryItem, true);
                appendLog('WARN', 'simkl.scrobble.rate_limited_retry_queued', {
                    playback_session_id: retryItem.session.id,
                    action: retryItem.action,
                    retry: retryItem.retry_count
                });
                return;
            }

            logSimklScrobbleFailure(item, error);
        }).then(function () {
            if (item.followUp) upsertPendingSimklScrobble(item.followUp, false);
            simklScrobbleInFlight = null;
            scheduleSimklScrobbleDrain();
        });
    }

    function queueSimklScrobble(session, action, progress) {
        if (!session || !session.simkl_item) return;

        var item = {
            session: session,
            action: action,
            progress: Math.max(0, Math.min(100, Math.round(progress * 100) / 100)),
            queued_at: Date.now(),
            retry_count: 0
        };

        var pending = findPendingSimklScrobble(session.id);
        if (pending) {
            pending.action = item.action;
            pending.progress = item.progress;
            pending.queued_at = item.queued_at;
        }
        else if (simklScrobbleInFlight && simklScrobbleInFlight.session.id === session.id) {
            if (!simklScrobbleInFlight.followUp) simklScrobbleInFlight.followUp = item;
            else {
                simklScrobbleInFlight.followUp.action = item.action;
                simklScrobbleInFlight.followUp.progress = item.progress;
                simklScrobbleInFlight.followUp.queued_at = item.queued_at;
            }
        }
        else {
            simklScrobblePending.push(item);
        }

        appendLog('DEBUG', 'simkl.scrobble.queued', {
            playback_session_id: session.id,
            action: action,
            progress: item.progress,
            pending_count: simklScrobblePending.length
        });
        scheduleSimklScrobbleDrain();
    }

    function finalizeScrobbleSession(session, state, reason) {
        if (!session || session.scrobble_finalized) return;
        session.scrobble_finalized = true;
        session.scrobble_active = false;

        if (!session.scrobble_started || !session.simkl_item) return;

        var progress = progressFromState(state || session.latest_video_state);
        if (state && state.ended === true) progress = 100;

        // A confirmed pause already stores resumable playback. Avoid a second
        // identical write on close unless stop must cross the watched threshold.
        if (session.last_simkl_action === 'pause' &&
            progress < simklMinProgress() &&
            !hasQueuedSimklScrobble(session.id)) {
            appendLog('INFO', 'simkl.scrobble.finalize_already_paused', {
                playback_session_id: session.id,
                progress: progress,
                reason: reason || 'player.destroy'
            });
            return;
        }

        queueSimklScrobble(session, 'stop', progress);
        appendLog('INFO', 'simkl.scrobble.finalize_queued', {
            playback_session_id: session.id,
            progress: progress,
            reason: reason || 'player.destroy'
        });
    }

    function handleSimklVideoEvent(eventName, details) {
        var session = currentSession;
        if (!session || !simklIsEnabled() || session.scrobble_finalized) return;

        var progress = progressFromState(session.latest_video_state);

        if (eventName === 'play') {
            if (session.scrobble_active) return;

            if (!session.simkl_item) session.simkl_item = buildSimklItem(session);
            if (!session.simkl_item) {
                if (!session.scrobble_metadata_warned) {
                    session.scrobble_metadata_warned = true;
                    appendLog('WARN', 'simkl.scrobble.skipped', {
                        playback_session_id: session.id,
                        reason: tr('card_metadata_missing')
                    });
                }
                return;
            }

            session.scrobble_started = true;
            session.scrobble_active = true;
            session.last_play_event_at = Date.now();
            queueSimklScrobble(session, 'start', progress);
            if (addNewShowsToWatchingEnabled() && !session.show_watching_check_started &&
                session.simkl_item && session.simkl_item.show) {
                session.show_watching_check_started = true;
                ensureShowWatching(session);
            }
            return;
        }

        if (eventName === 'pause') {
            if (!session.scrobble_started || !session.scrobble_active) return;

            // ByLampa briefly pauses immediately after the first play while it
            // restores a saved timeline (the observed 1s -> 479s sequence).
            // Ignore only this startup pause; the next play reports the restored
            // position. Real pauses later in playback are sent normally.
            if (Date.now() - (session.last_play_event_at || 0) < 3000 && progress < 1) {
                session.scrobble_active = false;
                appendLog('DEBUG', 'simkl.scrobble.startup_pause_ignored', {
                    playback_session_id: session.id,
                    progress: progress
                });
                return;
            }

            session.scrobble_active = false;
            queueSimklScrobble(session, 'pause', progress);
            return;
        }

        if (eventName === 'ended') {
            var validEnd = isObject(details) &&
                typeof details.readyState === 'number' && details.readyState >= 2 &&
                typeof details.videoDuration === 'number' && details.videoDuration > 0 &&
                (details.ended === true || progress >= 99.9);

            // Ignore delayed ended events from the previous element. ByLampa
            // can emit one just after player.start for the next episode.
            if (validEnd) finalizeScrobbleSession(session, { ended: true }, 'video.ended');
        }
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
        // DEBUG=false suppresses routine INFO/DEBUG records. Warnings and errors
        // remain persistent so failed authorization, network requests and runtime
        // failures are still visible when verbose logging is disabled.
        if (level !== 'WARN' && level !== 'ERROR' && !debugLoggingEnabled()) return;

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
            console.log('[ByLampa-Simkl]', level, eventName, entry.details);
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

    function makeSession(data) {
        currentSession = {
            id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
            started_at: nowIso(),
            last_timeupdate_log: 0,
            playdata: safePlayData(data),
            activity: safeActivityContext(),
            latest_video_state: null,
            simkl_item: null,
            scrobble_started: false,
            scrobble_active: false,
            scrobble_finalized: false,
            scrobble_metadata_warned: false,
            last_play_event_at: 0
        };
    }

    function onVideoEvent(eventName, event) {
        var details = safeVideoEvent(event);
        rememberVideoState(eventName, details);
        handleSimklVideoEvent(eventName, details);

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
        if (currentSession) {
            finalizeScrobbleSession(currentSession, currentSession.latest_video_state, 'player.replaced');
        }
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
        if (currentSession) {
            currentSession.playdata = safePlayData(playData);
            currentSession.activity = safeActivityContext();
        }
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
        if (currentSession) {
            finalizeScrobbleSession(currentSession, currentSession.latest_video_state, 'player.destroy');
        }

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
        if (currentSession) {
            finalizeScrobbleSession(currentSession, currentSession.latest_video_state, 'player.close');
            currentSession = null;
            detachVideoListeners();
        }
        appendLog('INFO', 'player.close', {
            playdata: safePlayData(data),
            activity: safeActivityContext()
        });
    }

    function onExternalPlayer(data) {
        if (currentSession) {
            finalizeScrobbleSession(currentSession, currentSession.latest_video_state, 'player.external');
            currentSession = null;
            detachVideoListeners();
        }
        appendLog('WARN', 'player.external', {
            playdata: safePlayData(data),
            note: tr('external_player_note')
        });
    }

    function exportLogs() {
        var payload = {
            plugin: 'ByLampa-Simkl',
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
            link.download = 'bylampa-simkl-logs-' + stamp + '.json';
            link.style.display = 'none';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
            appendLog('INFO', 'log.export', { entries_exported: payload.entries.length });
            if (Lampa.Noty && Lampa.Noty.show) Lampa.Noty.show(tr('logs_exported'));
        }
        catch (error) {
            appendLog('ERROR', 'log.export_failed', { error: cleanString(error && error.message, 300) });
            if (Lampa.Noty && Lampa.Noty.show) Lampa.Noty.show(tr('logs_export_failed'));
        }
    }

    function clearLogs() {
        logs = [];
        persist();
        appendLog('INFO', 'log.cleared', { message: tr('log_cleared_by_user') });
        if (Lampa.Noty && Lampa.Noty.show) Lampa.Noty.show(tr('logs_cleared'));
    }

    var lastRuntimeError = null;

    function captureRuntimeError(source, error, meta) {
        var details = {
            source: source,
            message: cleanString(error && error.message ? error.message : error, 500),
            stack: cleanString(error && error.stack ? error.stack : '', 2500)
        };

        if (meta) {
            if (meta.filename) details.filename = cleanString(meta.filename, 300);
            if (typeof meta.lineno === 'number') details.line = meta.lineno;
            if (typeof meta.colno === 'number') details.column = meta.colno;
        }

        lastRuntimeError = details;
        appendLog('ERROR', 'runtime.error', details);

        var suffix = details.line ? tr('line_suffix', { line: details.line }) : '';
        notify(tr('runtime_error', { message: details.message || tr('js_error_no_text'), suffix: suffix }));
    }

    function installRuntimeErrorCapture() {
        if (typeof window.addEventListener === 'function') {
            window.addEventListener('error', function (event) {
                if (!event || (!event.message && !event.error)) return;
                captureRuntimeError('window.error', event.error || event.message, {
                    filename: event.filename,
                    lineno: event.lineno,
                    colno: event.colno
                });
            }, true);

            window.addEventListener('unhandledrejection', function (event) {
                if (!event) return;
                captureRuntimeError('unhandledrejection', event.reason || 'Unknown rejection');
            }, true);
        }
        else {
            var previousOnError = window.onerror;
            window.onerror = function (message, filename, line, column, error) {
                captureRuntimeError('window.onerror', error || message, {
                    filename: filename,
                    lineno: line,
                    colno: column
                });
                if (typeof previousOnError === 'function') {
                    return previousOnError.apply(this, arguments);
                }
                return false;
            };
        }
    }

    function showLastRuntimeError() {
        if (!lastRuntimeError) {
            notify(tr('no_runtime_errors', { version: VERSION }));
            return;
        }

        var message = lastRuntimeError.message || tr('js_error_no_text');
        if (lastRuntimeError.line) message += tr('line_suffix', { line: lastRuntimeError.line });
        notify(message);
    }

    function resetSettingsComponent() {
        try {
            var api = Lampa.SettingsApi;
            if (!api || typeof api.removeComponent !== 'function') {
                throw new Error('SettingsApi.removeComponent unavailable');
            }

            // Use a fresh component ID to isolate this registration from any
            // older copy still present in the current Lampa runtime. Remove the
            // legacy component as well as a previous run of this integration component ID.
            var componentIds = ['bylampa_simkl_diag', 'bylampa_simkl_diag_v029', 'bylampa_simkl_diag_v0210', 'bylampa_simkl_diag_v0211', 'bylampa_simkl_diag_v0212', APP_COMPONENT];
            componentIds.forEach(function (componentId) {
                api.removeComponent(componentId);
            });

            appendLog('INFO', 'settings.previous_registration_removed', {
                removed_components: componentIds
            });
            return true;
        }
        catch (error) {
            captureRuntimeError('settings.reset', error);
            return false;
        }
    }

    function init() {
        installRuntimeErrorCapture();
        migrateLegacySimklAuth();
        loadSimklAccountStatus();
        var storedLogs = Lampa.Storage.get(STORAGE_KEY, []);
        logs = Array.isArray(storedLogs) ? storedLogs.map(function (entry) {
            return sanitizeStoredValue(entry, 0);
        }) : [];
        if (logs.length > MAX_LOG_ENTRIES) logs = logs.slice(-MAX_LOG_ENTRIES);
        persist();

        resetSettingsComponent();
        setInstalledPluginName();

        Lampa.SettingsApi.addComponent({
            component: APP_COMPONENT,
            name: tr('settings_component'),
            icon: ''
        });


        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: { name: 'bylampa_simkl_edit_client_id', type: 'button' },
            field: {
                name: tr('client_id_title'),
                description: tr('client_id_description')
            },
            onRender: renderSimklClientIdValueElement,
            onChange: editSimklClientId
        });

        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: { name: 'bylampa_simkl_connect', type: 'button' },
            field: {
                name: tr('connect_name'),
                description: tr('connect_description')
            },
            onChange: startSimklDeviceAuthorization
        });

        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: { name: SIMKL_ACCOUNT_STATUS_KEY, type: 'static', default: false },
            field: {
                name: tr('account_status_name'),
                description: ' '
            },
            onRender: function (item) {
                simklAccountStatusElements.push(item);
                renderSimklAccountStatusElement(item);
            }
        });

        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: { name: 'bylampa_simkl_account_status_refresh', type: 'button', default: false },
            field: {
                name: tr('account_refresh_name')
            },
            onChange: function () {
                refreshSimklAccountStatus(true);
            }
        });

        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: { name: SIMKL_REMEMBER_AUTH_KEY, type: 'trigger', default: false },
            field: {
                name: tr('remember_name'),
                description: tr('remember_description')
            },
            onChange: function (value) {
                var enabled = value === true || value === 'true';
                Lampa.Storage.set(SIMKL_REMEMBER_AUTH_KEY, enabled);

                if (enabled) {
                    var auth = getSimklAuth();
                    if (auth && persistRememberedSimklAuth(auth)) {
                        notify(tr('remember_saved'));
                    }
                    else if (auth) {
                        notify(tr('remember_save_failed'));
                    }
                    else {
                        notify(tr('remember_enabled'));
                    }
                }
                else {
                    clearRememberedSimklAuth();
                    notify(tr('remember_removed'));
                }
            }
        });

        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: { name: 'bylampa_simkl_disconnect', type: 'button' },
            field: { name: tr('disconnect_name'), description: tr('disconnect_description') },
            onChange: disconnectSimkl
        });

        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: { name: SIMKL_SCROBBLE_ENABLED_KEY, type: 'trigger', default: false },
            field: {
                name: tr('scrobble_name'),
                description: tr('scrobble_description')
            },
            onChange: function (value) {
                var enabled = value === true || value === 'true';
                if (enabled && !getSimklAuth()) {
                    Lampa.Storage.set(SIMKL_SCROBBLE_ENABLED_KEY, false);
                    notify(tr('connect_first'));
                }
            }
        });

        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: { name: SIMKL_AUTO_ADD_SHOW_WATCHING_KEY, type: 'trigger', default: true },
            field: {
                name: tr('auto_add_show_watching_name'),
                description: tr('auto_add_show_watching_description')
            },
            onChange: function (value) {
                var enabled = value === true || value === 'true';
                Lampa.Storage.set(SIMKL_AUTO_ADD_SHOW_WATCHING_KEY, enabled);
            }
        });

        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: {
                name: SIMKL_MIN_PROGRESS_KEY,
                type: 'select',
                values: {
                    50: '50%',
                    60: '60%',
                    70: '70%',
                    80: tr('default_80'),
                    85: '85%',
                    90: '90%',
                    95: '95%',
                    100: '100%'
                },
                default: 80
            },
            field: {
                name: tr('threshold_name'),
                description: tr('threshold_description')
            }
        });

        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: { name: DEBUG_LOGGING_KEY, type: 'trigger', default: true },
            field: {
                name: tr('debug_name'),
                description: tr('debug_description')
            },
            onChange: function (value) {
                var enabled = value === true || value === 'true';
                Lampa.Storage.set(DEBUG_LOGGING_KEY, enabled);
                notify(enabled
                    ? tr('debug_enabled')
                    : tr('debug_disabled'));
            }
        });

        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: { name: 'bylampa_simkl_log_export', type: 'button' },
            field: {
                name: tr('export_name'),
                description: tr('export_description', { version: VERSION })
            },
            onChange: exportLogs
        });

        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: { name: 'bylampa_simkl_log_clear', type: 'button' },
            field: {
                name: tr('clear_name'),
                description: tr('clear_description')
            },
            onChange: clearLogs
        });

        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: { name: 'bylampa_simkl_last_error', type: 'button' },
            field: {
                name: tr('last_error_name'),
                description: tr('last_error_description')
            },
            onChange: showLastRuntimeError
        });

        Lampa.Player.listener.follow('start', onPlayerStart);
        Lampa.Player.listener.follow('ready', onPlayerReady);
        Lampa.Player.listener.follow('destroy', onPlayerDestroy);
        Lampa.Player.listener.follow('close', onPlayerClose);
        Lampa.Player.listener.follow('external', onExternalPlayer);

        var registeredSettings = Lampa.SettingsApi.getParam(APP_COMPONENT) || [];
        appendLog('INFO', 'settings.registration_snapshot', {
            component: APP_COMPONENT,
            params: registeredSettings.map(function (entry) {
                return {
                    name: entry && entry.param ? entry.param.name : null,
                    type: entry && entry.param ? entry.param.type : null,
                    has_values: Boolean(entry && entry.param && typeof entry.param.values !== 'undefined')
                };
            })
        });

        appendLog('INFO', 'plugin.initialized', {
            plugin_version: VERSION,
            max_entries: MAX_LOG_ENTRIES,
            timeupdate_interval_ms: TIMEUPDATE_INTERVAL_MS,
            persistent_storage: storageAvailable,
            simkl_client_id_configured: Boolean(simklClientId()),
            simkl_connected: Boolean(getSimklAuth()),
            simkl_remember_auth_enabled: rememberSimklAuthEnabled(),
            simkl_remembered_refresh_token_present: Boolean(Lampa.Storage.get(SIMKL_REMEMBERED_REFRESH_KEY, null)),
            simkl_scrobbling_enabled: simklIsEnabled(),
            note: tr('log_note')
        });

        restoreRememberedSimklAuth();
        if (!rememberSimklAuthEnabled() && getSimklAuth()) {
            refreshSimklAccountStatus(false);
        }

        window.__bylampaSimkl = {
            version: VERSION,
            getLogs: function () { return logs.slice(); },
            exportLogs: exportLogs,
            clearLogs: clearLogs,
            getLastError: function () { return lastRuntimeError; },
            startSimklDeviceAuthorization: startSimklDeviceAuthorization,
            disconnectSimkl: disconnectSimkl,
            api: {
                version: 1,
                isConnected: function () { return Boolean(getSimklAuth()); },
                request: simklApiRequest,
                search: simklApiSearch
            }
        };
    }

    function safeInit() {
        try {
            init();
            window[READY_FLAG] = { version: VERSION, state: 'initialized' };
        }
        catch (error) {
            window[READY_FLAG] = { version: VERSION, state: 'failed' };
            captureRuntimeError('plugin.init', error);
            notify(tr('plugin_init_failed', { version: VERSION, error: cleanString(error && error.message, 220) }));
        }
    }

    function scheduleInit() {
        // Let all synchronously loaded older copies register first; init() then
        // removes their stale SettingsApi component and installs one clean copy.
        setTimeout(safeInit, 750);
    }

    if (window.appready) scheduleInit();
    else Lampa.Listener.follow('app', function (event) {
        if (event.type === 'ready') scheduleInit();
    });
})();