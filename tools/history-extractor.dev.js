/*
 * @name Lampa Sync History Diagnostics (Developer Only)
 * @description Read-only export of Lampa Timeline, local/CUB history and profile data.
 * @version 3.0.0-dev.1
 */
(function () {
    'use strict';

    var VERSION = '3.0.0-dev.1';
    var READY_FLAG = '__lampaSyncHistoryDiagnosticsInstance';
    var APP_COMPONENT = 'lampa_sync_history_diagnostics';
    var PLUGIN_REPO_MARKER = 'twoulted5-netizen.github.io/lampa-sync';
    var PLUGIN_FILE_MARKER = 'history-extractor.dev.js';
    var MAX_HISTORY_PAGES = 500;
    var LOCAL_HISTORY_KEYS = ['favorite', 'online_view', 'torrents_view', 'online_watched_last', 'online_last_balanser'];
    var HISTORY_GROUPS = ['history', 'viewed'];

    var TEXT = {
        ru: {
            cache_keys_unavailable: 'Lampa.Cache.getData() недоступен; резервные ключи IndexedDB нельзя перечислить.',
            indexeddb_bad_format: 'Резервное хранилище IndexedDB вернуло неожиданный формат; тип: {type}.',
            indexeddb_list_failed: 'Не удалось перечислить резерв Lampa Storage в IndexedDB: {error}',
            timeline_wrong_type: 'Хранилище Timeline {key} не является объектом; тип: {type}.',
            timeline_read_failed: 'Хранилище Timeline {key} обнаружено, но прочитать его значение не удалось.',
            cub_profiles_failed: 'Не удалось получить список профилей CUB: {error}',
            cub_access_disabled: 'Доступ к аккаунту CUB отключён или недоступен.',
            cub_history_limit: 'История CUB профиля {profile} превышает лимит страниц сборщика ({limit}).',
            cub_history_progress: 'Читаю историю CUB: профиль {profile}, страница {page}/{total}',
            cub_history_failed: 'Не удалось полностью прочитать историю CUB профиля {profile}: {error}',
            cub_bookmarks_unavailable: 'Lampa.Cache.getData() недоступен; кэши закладок CUB по профилям не прочитаны.',
            cub_cache_failed: 'Не удалось прочитать Cache account_bookmarks_{profile}: {error}',
            favorite_store_missing: 'Локальный ключ favorite не найден или не является объектом.',
            export_action: 'Экспортировать данные истории Lampa (v{version})',
            export_description: 'Экспорт JSON только для чтения: локальные favorite/online/torrent данные, Timeline из localStorage и резерва IndexedDB, история CUB по профилям и кэши закладок. Токены и учётные данные не экспортируются.',
            payload_description: 'Нативные данные Lampa: хранилища Timeline из localStorage и резерва IndexedDB, локальная история устройства, история CUB по профилям и профильные кэши закладок.',
            export_in_progress: 'Экспорт уже выполняется.',
            export_started: 'Собираю нативные данные Lampa. История не изменяется.',
            export_complete: 'Экспорт готов: Timeline — {timeline} записей; профилей — {profiles}; локальных хранилищ — {stores}; карточек с совпадениями — {cards}; JSON — {size} КБ.',
            export_failed: 'Не удалось собрать историю Lampa: {error}',
            init_failed: 'Ошибка Lampa Sync History Diagnostics: {error}',
            settings_api_unavailable: 'SettingsApi недоступен в этой сборке Lampa.',
            plugin_name: 'Lampa — Экспорт истории v{version}'
        },
        en: {
            cache_keys_unavailable: 'Lampa.Cache.getData() is unavailable; IndexedDB reserve keys cannot be enumerated.',
            indexeddb_bad_format: 'IndexedDB reserve storage returned an unexpected format; type: {type}.',
            indexeddb_list_failed: 'Could not enumerate the Lampa Storage reserve in IndexedDB: {error}',
            timeline_wrong_type: 'Timeline storage {key} is not an object; type: {type}.',
            timeline_read_failed: 'Timeline storage {key} was found, but its value could not be read.',
            cub_profiles_failed: 'Could not retrieve the CUB profile list: {error}',
            cub_access_disabled: 'CUB account access is disabled or unavailable.',
            cub_history_limit: 'CUB history for profile {profile} exceeds the collector page limit ({limit}).',
            cub_history_progress: 'Reading CUB history: profile {profile}, page {page}/{total}',
            cub_history_failed: 'Could not fully read CUB history for profile {profile}: {error}',
            cub_bookmarks_unavailable: 'Lampa.Cache.getData() is unavailable; per-profile CUB bookmark caches were not read.',
            cub_cache_failed: 'Could not read Cache account_bookmarks_{profile}: {error}',
            favorite_store_missing: 'The local favorite key was not found or is not an object.',
            export_action: 'Export Lampa history data (v{version})',
            export_description: 'Read-only JSON export: local favorite/online/torrent data, Timeline from localStorage and the IndexedDB reserve, per-profile CUB history and bookmark caches. Tokens and account credentials are not exported.',
            payload_description: 'Native Lampa data: Timeline stores from localStorage and the IndexedDB reserve, local device history stores, per-profile CUB history and bookmark caches.',
            export_in_progress: 'An export is already in progress.',
            export_started: 'Collecting native Lampa data. Viewing history will not be modified.',
            export_complete: 'Export complete: Timeline entries — {timeline}; profiles — {profiles}; local stores — {stores}; matched cards — {cards}; JSON — {size} KB.',
            export_failed: 'Could not collect Lampa history: {error}',
            init_failed: 'Lampa Sync History Diagnostics error: {error}',
            settings_api_unavailable: 'SettingsApi is unavailable in this Lampa build.',
            plugin_name: 'Lampa Sync History Diagnostics v{version}'
        }
    };

    function language() {
        try {
            var code = String(Lampa.Storage.get('language', 'ru') || 'ru').toLowerCase().split(/[-_]/)[0];
            return code === 'ru' ? 'ru' : 'en';
        }
        catch (error) {
            return 'ru';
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

    function pluginName() {
        return tr('plugin_name', { version: VERSION });
    }

    if (window[READY_FLAG] && window[READY_FLAG].version === VERSION) return;
    window[READY_FLAG] = { version: VERSION, state: 'loading' };

    var exporting = false;

    function safeCall(callback, fallback) {
        try {
            return callback();
        }
        catch (error) {
            return fallback;
        }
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

    function isObject(value) {
        return value !== null && typeof value === 'object' && !Array.isArray(value);
    }

    function pick(source, fields) {
        if (!isObject(source)) return {};
        var result = {};
        fields.forEach(function (field) {
            var value = source[field];
            if (typeof value === 'string') result[field] = cleanString(value, 1000);
            else if (typeof value === 'number' && isFinite(value)) result[field] = value;
            else if (typeof value === 'boolean') result[field] = value;
        });
        return result;
    }

    function safeClone(value, depth) {
        depth = depth || 0;
        if (depth > 12) return '[depth_limit]';
        if (value === null || typeof value === 'boolean') return value;
        if (typeof value === 'number') return isFinite(value) ? value : null;
        if (typeof value === 'string') return cleanString(value, 4000);
        if (Array.isArray(value)) {
            return value.map(function (item) { return safeClone(item, depth + 1); });
        }
        if (!isObject(value)) return undefined;

        var result = {};
        Object.keys(value).forEach(function (key) {
            if (/token|secret|password|authorization|cookie|(^|_)url$|(^|_)path$/i.test(key)) return;
            var child = safeClone(value[key], depth + 1);
            if (typeof child !== 'undefined') result[key] = child;
        });
        return result;
    }

    function safeIds(ids) {
        if (!isObject(ids)) return {};
        return pick(ids, ['tmdb', 'imdb', 'tvdb', 'simkl', 'anidb', 'mal', 'kitsu']);
    }

    function safeCard(card) {
        if (!isObject(card)) return null;
        var result = pick(card, [
            'id', 'source', 'type', 'media_type', 'title', 'name',
            'original_title', 'original_name', 'year', 'release_date',
            'first_air_date', 'number_of_seasons', 'number_of_episodes',
            'original_language', 'tmdb_id', 'imdb_id', 'tvdb_id',
            'kp_id', 'season', 'episode'
        ]);

        var ids = safeIds(card.ids);
        if (Object.keys(ids).length) result.ids = ids;

        if (!Object.keys(result).length) return null;
        return result;
    }

    function safeWatchHistory(history) {
        if (!isObject(history)) return null;
        var result = pick(history, [
            'id', 'card_id', 'season', 'episode', 'watched_at',
            'first_at', 'source', 'views', 'days'
        ]);

        if (Array.isArray(history.episodes)) {
            result.episodes = history.episodes.map(function (episode) {
                return pick(episode, ['season', 'episode', 'watched_at', 'source', 'id']);
            });
        }
        if (isObject(history.last)) {
            result.last = pick(history.last, ['season', 'episode', 'watched_at', 'source']);
        }
        return result;
    }

    function safeHistoryCard(card) {
        if (!isObject(card)) return null;
        var result = safeCard(card);
        if (!result) return null;
        var history = safeWatchHistory(card.watch_history);
        if (history) result.watch_history = history;
        return result;
    }

    function notify(message) {
        if (Lampa.Noty && typeof Lampa.Noty.show === 'function') Lampa.Noty.show(message);
    }

    function downloadJson(payload) {
        var json = JSON.stringify(payload, null, 2);
        var blob = new Blob([json], { type: 'application/json;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var link = document.createElement('a');
        var stamp = new Date().toISOString().replace(/[:.]/g, '-');

        link.href = url;
        link.download = 'lampa-history-' + stamp + '.json';
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(function () { URL.revokeObjectURL(url); }, 30000);

        return json.length;
    }

    function accountState() {
        var account = Lampa.Account || {};
        var permit = account.Permit || {};
        var profile = safeCall(function () { return permit.profile || {}; }, {});
        var settings = window.lampa_settings || {};

        return {
            access: Boolean(safeCall(function () { return permit.access; }, false)),
            sync: Boolean(safeCall(function () { return permit.sync; }, false)),
            use: Boolean(safeCall(function () { return permit.use; }, false)),
            settings: {
                account_use: Boolean(settings.account_use),
                account_sync: Boolean(settings.account_sync)
            },
            catalog_source: safeCall(function () {
                return Lampa.Storage && typeof Lampa.Storage.get === 'function'
                    ? Lampa.Storage.get('source', 'tmdb')
                    : 'unknown';
            }, 'unknown'),
            active_profile: profile && profile.id ? {
                id: profile.id,
                name: cleanString(profile.name || '', 120),
                main: Boolean(profile.main),
                child: Boolean(profile.child)
            } : null
        };
    }

    function isTimelineStorageKey(key) {
        return typeof key === 'string' && /^file_view(?:_|$)/.test(key);
    }

    function isLocalHistoryStorageKey(key) {
        return LOCAL_HISTORY_KEYS.indexOf(key) >= 0 || isTimelineStorageKey(key);
    }

    async function getStorageInventory(warnings) {
        var keys = [];
        var reserveKeys = [];
        var source = [];
        function addKey(key, target) {
            if (typeof key === 'string' && target.indexOf(key) < 0) target.push(key);
        }

        var storageKeys = safeCall(function () {
            return Lampa.Storage && typeof Lampa.Storage.keys === 'function' ? Lampa.Storage.keys() : null;
        }, null);
        if (Array.isArray(storageKeys)) {
            storageKeys.forEach(function (key) { addKey(key, keys); });
            source.push('Lampa.Storage.keys');
        }

        safeCall(function () {
            if (!window.localStorage) return;
            for (var i = 0; i < window.localStorage.length; i++) addKey(window.localStorage.key(i), keys);
        }, null);
        source.push('window.localStorage');

        var reserveAvailable = false;
        if (Lampa.Cache && typeof Lampa.Cache.getData === 'function') {
            try {
                var reserve = await Lampa.Cache.getData('storage');
                if (Array.isArray(reserve)) {
                    reserveAvailable = true;
                    reserve.forEach(function (item) {
                        if (item && typeof item.key === 'string') {
                            addKey(item.key, keys);
                            addKey(item.key, reserveKeys);
                        }
                    });
                    source.push('IndexedDB Cache.getData(storage)');
                }
                else {
                    warnings.push(tr('indexeddb_bad_format', { type: reserve === null ? 'null' : typeof reserve }));
                }
            }
            catch (error) {
                warnings.push(tr('indexeddb_list_failed', { error: cleanString(error && (error.message || error), 220) }));
            }
        }
        else warnings.push(tr('cache_keys_unavailable'));

        return { keys: keys, reserve_keys: reserveKeys, reserve_available: reserveAvailable, source: source };
    }

    async function getTimelineStorageKeys(profiles, warnings) {
        var inventory = await getStorageInventory(warnings);
        var unique = [];
        inventory.keys.forEach(function (key) {
            if (isTimelineStorageKey(key) && unique.indexOf(key) < 0) unique.push(key);
        });

        // Probe standard and profile-scoped keys even when key enumeration is unavailable.
        unique.push('file_view');
        (profiles || []).forEach(function (profile) {
            if (profile && profile.id) unique.push('file_view_' + profile.id);
        });

        var activeKey = safeCall(function () {
            return Lampa.Timeline && typeof Lampa.Timeline.filename === 'function' ? Lampa.Timeline.filename() : null;
        }, null);
        if (isTimelineStorageKey(activeKey)) unique.push(activeKey);

        unique = unique.filter(function (key, index, all) {
            return isTimelineStorageKey(key) && all.indexOf(key) === index;
        }).sort();

        return {
            keys: unique,
            active_key: activeKey,
            key_source: inventory.source,
            reserve_keys: inventory.reserve_keys,
            reserve_available: inventory.reserve_available
        };
    }

    function readStorageValue(key) {
        var storage = Lampa.Storage;
        var value = safeCall(function () {
            return storage && typeof storage.get === 'function' ? storage.get(key, null) : null;
        }, null);

        if (typeof value === 'string') {
            var parsed = safeCall(function () { return JSON.parse(value); }, null);
            if (parsed !== null) value = parsed;
        }
        return value;
    }

    async function collectTimeline(profiles, warnings) {
        var keysInfo = await getTimelineStorageKeys(profiles, warnings);
        var storages = [];
        var profileIds = [];

        keysInfo.keys.forEach(function (key) {
            var value = readStorageValue(key);
            var isProfileScoped = /^file_view_/.test(key);
            var profileId = isProfileScoped ? key.slice('file_view_'.length) : null;
            var records = [];

            if (profileId && profileIds.indexOf(String(profileId)) < 0) profileIds.push(String(profileId));

            if (isObject(value)) {
                Object.keys(value).forEach(function (hash) {
                    records.push({
                        hash: String(hash),
                        value: safeClone(value[hash])
                    });
                });
            }
            else if (value !== null && typeof value !== 'undefined') {
                warnings.push(tr('timeline_wrong_type', { key: key, type: Array.isArray(value) ? 'array' : typeof value }));
            }
            else {
                warnings.push(tr('timeline_read_failed', { key: key }));
            }

            storages.push({
                storage_key: key,
                scope: isProfileScoped ? 'profile' : 'shared_device',
                profile_id: profileId,
                active: key === keysInfo.active_key,
                entry_count: records.length,
                records: records
            });
        });

        return {
            active_storage_key: keysInfo.active_key || null,
            key_source: keysInfo.key_source,
            reserve_keys_discovered: keysInfo.reserve_keys.filter(isTimelineStorageKey),
            reserve_inventory_available: keysInfo.reserve_available,
            storage_count: storages.length,
            total_entries: storages.reduce(function (sum, item) { return sum + item.entry_count; }, 0),
            profile_ids_from_storage: profileIds,
            storages: storages
        };
    }

    function safeProfile(profile) {
        if (!isObject(profile) || !profile.id) return null;
        return {
            id: profile.id,
            name: cleanString(profile.name || '', 120),
            main: Boolean(profile.main),
            child: Boolean(profile.child)
        };
    }

    async function loadProfiles(state, warnings) {
        var profiles = [];
        if (state.access && Lampa.Account && Lampa.Account.Api &&
            typeof Lampa.Account.Api.load === 'function') {
            try {
                var response = await Lampa.Account.Api.load('profiles/all');
                profiles = Array.isArray(response.profiles)
                    ? response.profiles.map(safeProfile).filter(Boolean)
                    : [];
            }
            catch (error) {
                warnings.push(tr('cub_profiles_failed', { error: cleanString(error && (error.message || error.decode_code || error), 200) }));
            }
        }

        var active = state.active_profile;
        if (active && active.id && !profiles.some(function (profile) { return String(profile.id) === String(active.id); })) {
            profiles.push(active);
        }
        return profiles;
    }

    function requestProfileHistoryPage(profileId, page) {
        return Lampa.Account.Api.load(
            'history/list?page=' + page + '&group=card&tz=' + new Date().getTimezoneOffset(),
            { headers: { profile: profileId } }
        );
    }

    function normalizeCubHistoryItem(item) {
        if (!isObject(item)) return null;
        var card = safeCard(item.card || {});
        if (!card || !card.id) return null;

        card.watch_history = safeWatchHistory({
            id: item.id,
            card_id: item.card_id,
            season: item.season,
            episode: item.episode,
            watched_at: item.watched_at,
            first_at: item.first_at || item.watched_at,
            source: item.source,
            episodes: item.episodes || [],
            last: item.last || null,
            views: item.views || 1,
            days: item.days || 1
        });

        return card;
    }

    async function collectCubHistory(profiles, state, warnings) {
        var result = [];
        if (!state.access || !Lampa.Account || !Lampa.Account.Api ||
            typeof Lampa.Account.Api.load !== 'function') {
            return {
                available: false,
                reason: tr('cub_access_disabled'),
                profiles: result
            };
        }

        for (var i = 0; i < profiles.length; i++) {
            var profile = profiles[i];
            var pages = [];
            var records = [];
            var totalPages = 1;
            var complete = true;
            var errorText = '';

            try {
                var first = await requestProfileHistoryPage(profile.id, 1);
                totalPages = Math.max(1, parseInt(first.total_pages, 10) || 1);
                (first.history || []).forEach(function (item) {
                    var card = normalizeCubHistoryItem(item);
                    if (card) records.push(card);
                });

                if (totalPages > MAX_HISTORY_PAGES) {
                    totalPages = MAX_HISTORY_PAGES;
                    complete = false;
                    warnings.push(tr('cub_history_limit', { profile: profile.id, limit: MAX_HISTORY_PAGES }));
                }

                for (var page = 2; page <= totalPages; page++) {
                    var next = await requestProfileHistoryPage(profile.id, page);
                    (next.history || []).forEach(function (item) {
                        var card = normalizeCubHistoryItem(item);
                        if (card) records.push(card);
                    });
                    if (page % 10 === 0) notify(tr('cub_history_progress', { profile: profile.name || profile.id, page: page, total: totalPages }));
                }
            }
            catch (error) {
                complete = false;
                errorText = cleanString(error && (error.message || error.decode_code || error), 240);
                warnings.push(tr('cub_history_failed', { profile: profile.id, error: errorText }));
            }

            pages.push({
                profile_id: profile.id,
                profile_name: profile.name || '',
                page_count: totalPages,
                records_count: records.length,
                complete: complete,
                error: errorText || null
            });

            result.push({
                profile: profile,
                pagination: pages[0],
                records: records
            });
        }

        return {
            available: true,
            profile_count: result.length,
            total_cards: result.reduce(function (sum, item) { return sum + item.records.length; }, 0),
            profiles: result
        };
    }

    async function collectBookmarkCaches(profileIds, warnings) {
        var result = [];
        var cache = Lampa.Cache;

        if (!cache || typeof cache.getData !== 'function') {
            warnings.push(tr('cub_bookmarks_unavailable'));
            return { available: false, profiles: result };
        }

        for (var i = 0; i < profileIds.length; i++) {
            var profileId = profileIds[i];
            try {
                var data = await cache.getData('other', 'account_bookmarks_' + profileId);
                var groups = [];

                HISTORY_GROUPS.forEach(function (group) {
                    var cards = (Array.isArray(data) ? data : []).filter(function (item) {
                        return item && item.type === group && isObject(item.data);
                    }).map(function (item) {
                        return {
                            bookmark_id: item.id,
                            card_id: item.card_id,
                            profile_id: item.profile,
                            saved_at: item.time,
                            card: safeCard(item.data)
                        };
                    }).filter(function (item) { return item.card; });

                    groups.push({ type: group, count: cards.length, cards: cards });
                });

                result.push({
                    profile_id: profileId,
                    available: Array.isArray(data),
                    bookmark_count: Array.isArray(data) ? data.length : 0,
                    groups: groups
                });
            }
            catch (error) {
                warnings.push(tr('cub_cache_failed', { profile: profileId, error: cleanString(error && (error.message || error), 200) }));
                result.push({ profile_id: profileId, available: false, error: cleanString(error && error.message, 200) });
            }
        }

        return {
            available: true,
            profile_count: result.length,
            profiles: result
        };
    }

    function collectLocalFavorites(state, warnings) {
        // Read the device-local favorite key directly. Favorite.get() switches to
        // CUB bookmarks when sync is enabled and would hide stale/local device data.
        var stored = readStorageValue('favorite');
        var groups = [];

        if (isObject(stored)) {
            var cards = Array.isArray(stored.card) ? stored.card : [];
            HISTORY_GROUPS.forEach(function (group) {
                var ids = Array.isArray(stored[group]) ? stored[group] : [];
                var groupCards = ids.map(function (id) {
                    for (var i = 0; i < cards.length; i++) {
                        if (cards[i] && String(cards[i].id) === String(id)) return cards[i];
                    }
                    return null;
                }).filter(Boolean);
                groups.push({
                    type: group,
                    count: groupCards.length,
                    cards: groupCards.map(safeHistoryCard).filter(Boolean)
                });
            });
            return {
                available: true,
                storage_present: true,
                source: 'Lampa.Storage.get(favorite) (localStorage or IndexedDB reserve)',
                stored_card_count: cards.length,
                groups: groups
            };
        }

        if (!state.sync && Lampa.Favorite && typeof Lampa.Favorite.get === 'function') {
            HISTORY_GROUPS.forEach(function (group) {
                var cards = safeCall(function () { return Lampa.Favorite.get({ type: group }); }, []);
                if (!Array.isArray(cards)) cards = [];
                groups.push({ type: group, count: cards.length, cards: cards.map(safeHistoryCard).filter(Boolean) });
            });
            return {
                available: true,
                storage_present: false,
                source: 'Lampa.Favorite.get() fallback',
                stored_card_count: null,
                groups: groups
            };
        }

        warnings.push(tr('favorite_store_missing'));
        return { available: false, storage_present: false, source: 'Lampa.Storage.get(favorite)', groups: groups };
    }

    async function collectLocalStores(warnings) {
        var inventory = await getStorageInventory(warnings);
        var keys = inventory.keys.filter(function (key) { return LOCAL_HISTORY_KEYS.indexOf(key) >= 0; });
        LOCAL_HISTORY_KEYS.forEach(function (key) { if (keys.indexOf(key) < 0) keys.push(key); });
        keys.sort();

        var stores = [];
        keys.forEach(function (key) {
            var value = readStorageValue(key);
            if (value === null || typeof value === 'undefined') return;
            var inReserve = inventory.reserve_keys.indexOf(key) >= 0 &&
                safeCall(function () { return window.localStorage.getItem(key) === null; }, false);
            stores.push({
                key: key,
                source: inReserve ? 'IndexedDB reserve via Lampa.Storage.get()' : 'Lampa.Storage.get()',
                value: safeClone(value)
            });
        });

        return {
            available: true,
            key_inventory_sources: inventory.source,
            reserve_inventory_available: inventory.reserve_available,
            store_count: stores.length,
            stores: stores
        };
    }

    function timelineHash(value) {
        return safeCall(function () {
            return Lampa.Utils && typeof Lampa.Utils.hash === 'function'
                ? String(Lampa.Utils.hash(value))
                : null;
        }, null);
    }

    function timelineCardKey(card) {
        return safeCall(function () {
            if (!Lampa.Timeline || typeof Lampa.Timeline.link !== 'function') return null;
            var meta = card.original_name
                ? Lampa.Timeline.link(card, 1, 1)
                : Lampa.Timeline.link(card);
            return meta && meta.card ? String(meta.card) : null;
        }, null);
    }

    function episodePairs(card, history, onlineLast) {
        var pairs = [];
        var seen = {};

        function add(season, episode, source) {
            season = parseInt(season, 10);
            episode = parseInt(episode, 10);
            if (!(season > 0) || !(episode > 0)) return;
            var key = season + ':' + episode;

            if (typeof seen[key] !== 'undefined') {
                if (source && pairs[seen[key]].sources.indexOf(source) < 0) {
                    pairs[seen[key]].sources.push(source);
                }
                return;
            }

            var pair = { season: season, episode: episode, sources: [] };
            if (source) pair.sources.push(source);
            seen[key] = pairs.length;
            pairs.push(pair);
        }

        // Timeline.watched() probes season 1, episodes 1–24.
        for (var firstSeasonEpisode = 1; firstSeasonEpisode <= 24; firstSeasonEpisode++) {
            add(1, firstSeasonEpisode, 'timeline_watched_probe');
        }

        if (history && Array.isArray(history.episodes)) {
            history.episodes.forEach(function (item) {
                add(item.season, item.episode, 'cub_history_episode');
            });
        }
        if (history && history.last) {
            add(history.last.season, history.last.episode, 'cub_history_last');
        }
        if (history) {
            add(history.season, history.episode, 'cub_history_current');
        }

        // The online plugin stores its last season/episode under hash(original_name).
        // This often fills the episode fields missing from CUB history/list.
        if (onlineLast && isObject(onlineLast)) {
            add(onlineLast.season, onlineLast.episode, 'online_watched_last');
        }

        var timetable = safeCall(function () {
            return Lampa.TimeTable && typeof Lampa.TimeTable.get === 'function'
                ? Lampa.TimeTable.get(card)
                : [];
        }, []);

        if (Array.isArray(timetable)) {
            timetable.forEach(function (item) {
                add(item.season_number, item.episode_number, 'timetable');
            });
        }

        return pairs;
    }

    function timelineRecordFields(value) {
        if (typeof value === 'number') return { percent: value };
        if (!isObject(value)) return {};
        return pick(value, ['percent', 'time', 'duration', 'updated', 'profile', 'card', 'season', 'episode']);
    }

    function buildCardMatches(historySources, timeline) {
        var references = [];
        var referenceIndex = {};

        var localStores = historySources.local_stores && historySources.local_stores.stores || [];

        function getLocalStore(name) {
            for (var i = 0; i < localStores.length; i++) {
                if (localStores[i] && localStores[i].key === name) return localStores[i].value;
            }
            return {};
        }

        var onlineWatchedLast = getLocalStore('online_watched_last');
        var onlineLastBalancer = getLocalStore('online_last_balanser');

        function addCard(origin, profileId, group, card) {
            if (!card || !card.id) return;

            var mediaType = card.original_name ? 'tv' : 'movie';
            var key = [
                profileId === null || typeof profileId === 'undefined' ? '' : String(profileId),
                card.source || 'tmdb',
                String(card.id),
                mediaType
            ].join('|');

            var existing = referenceIndex[key];
            if (existing) {
                if (existing.origins.indexOf(origin) < 0) existing.origins.push(origin);
                if (existing.groups.indexOf(group) < 0) existing.groups.push(group);
                if (card.watch_history && !existing.card.watch_history) existing.card = card;
                return;
            }

            var reference = {
                origin: origin,
                origins: [origin],
                profile_id: profileId || null,
                group: group,
                groups: [group],
                card: card
            };

            referenceIndex[key] = reference;
            references.push(reference);
        }

        (historySources.cub_history.profiles || []).forEach(function (profileData) {
            profileData.records.forEach(function (card) {
                addCard('cub_history_api', profileData.profile.id, 'history', card);
            });
        });

        (historySources.cub_bookmarks.profiles || []).forEach(function (profileData) {
            (profileData.groups || []).forEach(function (group) {
                group.cards.forEach(function (item) {
                    addCard('cub_bookmarks_cache', profileData.profile_id, group.type, item.card);
                });
            });
        });

        (historySources.local_favorites.groups || []).forEach(function (group) {
            group.cards.forEach(function (card) {
                addCard('local_favorite', null, group.type, card);
            });
        });

        function getLocalPlayback(card) {
            var result = {};
            var onlineTitle = card.number_of_seasons
                ? card.original_name
                : card.original_title;
            var onlineHash = onlineTitle ? timelineHash(onlineTitle) : null;
            var onlineLast = onlineHash && isObject(onlineWatchedLast)
                ? onlineWatchedLast[onlineHash]
                : null;

            if (isObject(onlineLast)) {
                result.online_watched_last = {
                    hash: onlineHash,
                    data: safeClone(onlineLast)
                };
            }

            var balancer = isObject(onlineLastBalancer)
                ? onlineLastBalancer[String(card.id)]
                : null;
            if (typeof balancer === 'string' && balancer) {
                result.online_last_balanser = balancer;
            }

            return result;
        }

        var timelineByHash = {};
        var timelineByCardKey = {};
        timeline.storages.forEach(function (storage) {
            storage.records.forEach(function (record) {
                var item = {
                    storage_key: storage.storage_key,
                    profile_id: storage.profile_id,
                    hash: record.hash,
                    value: record.value
                };
                var fields = timelineRecordFields(record.value);
                timelineByHash[record.hash] = timelineByHash[record.hash] || [];
                timelineByHash[record.hash].push(item);
                if (fields.card) {
                    timelineByCardKey[fields.card] = timelineByCardKey[fields.card] || [];
                    timelineByCardKey[fields.card].push(item);
                }
            });
        });

        return references.map(function (reference) {
            var card = reference.card;
            var isTv = Boolean(card.original_name);
            var cardKey = timelineCardKey(card);
            var localPlayback = getLocalPlayback(card);
            var onlineLast = localPlayback.online_watched_last
                ? localPlayback.online_watched_last.data
                : null;
            var candidates = [];

            if (isTv) {
                var pairs = episodePairs(card, card.watch_history || {}, onlineLast);
                pairs.forEach(function (pair) {
                    var sourceName = card.original_name || card.original_title || '';
                    var input = [pair.season, pair.season > 10 ? ':' : '', pair.episode, sourceName].join('');
                    var hash = timelineHash(input);
                    if (hash) candidates.push({
                        hash: hash,
                        season: pair.season,
                        episode: pair.episode,
                        sources: pair.sources
                    });
                });
            }
            else if (card.original_title) {
                var movieHash = timelineHash(card.original_title);
                if (movieHash) candidates.push({ hash: movieHash, season: null, episode: null, sources: [] });
            }

            var matches = [];
            var matched = {};

            function addMatches(records, method) {
                (records || []).forEach(function (record) {
                    var uniqueKey = record.storage_key + '|' + record.hash;
                    if (matched[uniqueKey]) return;
                    matched[uniqueKey] = true;
                    matches.push({
                        storage_key: record.storage_key,
                        profile_id: record.profile_id,
                        hash: record.hash,
                        match_method: method,
                        fields: timelineRecordFields(record.value)
                    });
                });
            }

            if (cardKey) addMatches(timelineByCardKey[cardKey], 'timeline_card_link');
            candidates.forEach(function (candidate) {
                addMatches(timelineByHash[candidate.hash], 'legacy_content_hash');
            });

            return {
                origin: reference.origin,
                origins: reference.origins,
                profile_id: reference.profile_id,
                group: reference.group,
                groups: reference.groups,
                card: card,
                local_playback: Object.keys(localPlayback).length ? localPlayback : null,
                timeline_card_key: cardKey,
                hash_candidates: candidates,
                timeline_matches: matches
            };
        });
    }
    function getLocalStoreForMetrics(historySources, name) {
        var stores = historySources.local_stores && historySources.local_stores.stores || [];
        for (var i = 0; i < stores.length; i++) {
            if (stores[i] && stores[i].key === name) return stores[i].value || {};
        }
        return {};
    }

    async function collectData() {
        var warnings = [];
        var state = accountState();

        // Profiles must be loaded before Timeline so profile-scoped stores can be discovered.
        var profiles = await loadProfiles(state, warnings);
        var timeline = await collectTimeline(profiles, warnings);
        var profileIds = [];

        timeline.profile_ids_from_storage.forEach(function (id) {
            if (profileIds.indexOf(String(id)) < 0) profileIds.push(String(id));
        });

        if (state.active_profile && state.active_profile.id &&
            profileIds.indexOf(String(state.active_profile.id)) < 0) {
            profileIds.push(String(state.active_profile.id));
        }

        profiles.forEach(function (profile) {
            if (profileIds.indexOf(String(profile.id)) < 0) profileIds.push(String(profile.id));
        });
        profileIds.forEach(function (profileId) {
            if (!profiles.some(function (profile) { return String(profile.id) === String(profileId); })) {
                profiles.push({ id: profileId, name: '', main: false, child: false });
            }
        });

        var cubHistory = await collectCubHistory(profiles, state, warnings);
        var cubBookmarks = await collectBookmarkCaches(profileIds, warnings);
        var localFavorites = collectLocalFavorites(state, warnings);
        var localStores = await collectLocalStores(warnings);

        var historySources = {
            cub_history: cubHistory,
            cub_bookmarks: cubBookmarks,
            local_favorites: localFavorites,
            local_stores: localStores
        };

        var cardMatches = buildCardMatches(historySources, timeline);

        return {
            collector: {
                name: pluginName(),
                version: VERSION,
                exported_at: new Date().toISOString(),
                read_only: true,
                description: tr('payload_description')
            },
            account: state,
            profiles: profiles,
            runtime: {
                storage_keys: Boolean(Lampa.Storage && typeof Lampa.Storage.keys === 'function'),
                storage_get: Boolean(Lampa.Storage && typeof Lampa.Storage.get === 'function'),
                timeline_filename: Boolean(Lampa.Timeline && typeof Lampa.Timeline.filename === 'function'),
                timeline_link: Boolean(Lampa.Timeline && typeof Lampa.Timeline.link === 'function'),
                favorite_get: Boolean(Lampa.Favorite && typeof Lampa.Favorite.get === 'function'),
                account_api_load: Boolean(Lampa.Account && Lampa.Account.Api && typeof Lampa.Account.Api.load === 'function'),
                cache_get_data: Boolean(Lampa.Cache && typeof Lampa.Cache.getData === 'function'),
                cache_get_data_storage: Boolean(Lampa.Cache && typeof Lampa.Cache.getData === 'function'),
                timetable_get: Boolean(Lampa.TimeTable && typeof Lampa.TimeTable.get === 'function'),
                utils_hash: Boolean(Lampa.Utils && typeof Lampa.Utils.hash === 'function')
            },
            timeline: timeline,
            history: historySources,
            matching: {
                card_records: cardMatches.length,
                cards_with_timeline_matches: cardMatches.filter(function (item) {
                    return item.timeline_matches.length > 0;
                }).length,
                timeline_matches_total: cardMatches.reduce(function (sum, item) {
                    return sum + item.timeline_matches.length;
                }, 0),
                online_watched_last_records: Object.keys(getLocalStoreForMetrics(historySources, 'online_watched_last')).length,
                cards_with_online_watched_last: cardMatches.filter(function (item) {
                    return item.local_playback && item.local_playback.online_watched_last;
                }).length,
                series_with_online_last_episode: cardMatches.filter(function (item) {
                    return item.local_playback && item.local_playback.online_watched_last &&
                        item.local_playback.online_watched_last.data.season &&
                        item.local_playback.online_watched_last.data.episode;
                }).length,
                cards_with_online_last_balanser: cardMatches.filter(function (item) {
                    return item.local_playback && item.local_playback.online_last_balanser;
                }).length,
                online_last_episodes_with_timeline_matches: cardMatches.filter(function (item) {
                    if (!item.local_playback || !item.local_playback.online_watched_last) return false;
                    return item.hash_candidates.some(function (candidate) {
                        return Array.isArray(candidate.sources) && candidate.sources.indexOf('online_watched_last') >= 0 &&
                            item.timeline_matches.some(function (match) { return match.hash === candidate.hash; });
                    });
                }).length,
                cards: cardMatches
            },
            warnings: warnings
        };
    }

    function resetSettingsComponent() {
        var api = Lampa.SettingsApi;
        if (!api || typeof api.removeComponent !== 'function') return;
        [
            'bylampa_timeline_diag',
            'bylampa_timeline_diag_v009',
            'bylampa_timeline_diagnostics_v010',
            'bylampa_timeline_diagnostics_v012',
            'bylampa_history_extractor_v019',
            'bylampa_history_extractor_v020',
            'bylampa_history_extractor_v021',
            'bylampa_history_extractor_v022',
            'bylampa_history_extractor_v023',
            APP_COMPONENT
        ].forEach(function (id) {
            safeCall(function () { api.removeComponent(id); }, null);
        });
    }

    function setInstalledPluginName() {
        var plugins = Lampa.Plugins;
        if (!plugins || typeof plugins.get !== 'function') return;

        var installed = safeCall(function () { return plugins.get(); }, null);
        if (!Array.isArray(installed)) return;

        var changed = false;
        installed.forEach(function (item) {
            if (!item || typeof item.url !== 'string') return;
            var url = item.url.toLowerCase();
            if (url.indexOf(PLUGIN_REPO_MARKER) < 0 || url.indexOf(PLUGIN_FILE_MARKER) < 0) return;
            if (item.name !== pluginName()) {
                item.name = pluginName();
                changed = true;
            }
        });

        if (changed) {
            if (typeof plugins.save === 'function') safeCall(function () { plugins.save(); }, null);
            else if (Lampa.Storage && typeof Lampa.Storage.set === 'function') {
                safeCall(function () { Lampa.Storage.set('plugins', installed); }, null);
            }
        }
    }

    function installSettings() {
        if (!Lampa.SettingsApi || typeof Lampa.SettingsApi.addComponent !== 'function' ||
            typeof Lampa.SettingsApi.addParam !== 'function') {
            throw new Error(tr('settings_api_unavailable'));
        }

        resetSettingsComponent();
        setInstalledPluginName();

        Lampa.SettingsApi.addComponent({
            component: APP_COMPONENT,
            name: pluginName(),
            icon: ''
        });

        Lampa.SettingsApi.addParam({
            component: APP_COMPONENT,
            param: { name: 'lampa_sync_history_export_once', type: 'trigger', default: false },
            field: {
                name: tr('export_action', { version: VERSION }),
                description: tr('export_description')
            },
            onChange: function (value) {
                Lampa.Storage.set('lampa_sync_history_export_once', false);
                if (value === true || value === 'true') exportData();
            }
        });
    }

    async function exportData() {
        if (exporting) {
            notify(tr('export_in_progress'));
            return;
        }

        exporting = true;
        notify(tr('export_started'));

        try {
            var payload = await collectData();
            var bytes = downloadJson(payload);
            var profileCount = payload.profiles.length;
            var timelineCount = payload.timeline.total_entries;
            var localStoreCount = payload.history.local_stores.store_count;
            var cardMatches = payload.matching.cards_with_timeline_matches;

            notify(tr('export_complete', { timeline: timelineCount, profiles: profileCount, stores: localStoreCount, cards: cardMatches, size: Math.round(bytes / 1024) }));
        }
        catch (error) {
            notify(tr('export_failed', { error: cleanString(error && (error.message || error.stack || error), 260) }));
        }
        finally {
            exporting = false;
        }
    }

    function init() {
        installSettings();

        window.__lampaSyncHistoryDiagnostics = {
            version: VERSION,
            exportData: exportData,
            collectData: collectData
        };

        window[READY_FLAG] = { version: VERSION, state: 'initialized' };
    }

    function safeInit() {
        try {
            init();
        }
        catch (error) {
            window[READY_FLAG] = { version: VERSION, state: 'failed' };
            notify(tr('init_failed', { error: cleanString(error && (error.message || error), 240) }));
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