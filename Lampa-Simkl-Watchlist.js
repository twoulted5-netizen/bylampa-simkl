/*
 * @name Lampa Simkl Watchlist
 * @description Управление статусами библиотеки Simkl из карточек Lampa.
 * @version 0.4.24
 */
(function () {
    'use strict';

    var VERSION = '0.4.24';
    var READY_FLAG = '__bylampa_simkl_watchlist_plugin';
    var SIMKL_WATCHLIST_CACHE_KEY = 'bylampa_simkl_watchlist_cache_v1';
    var REMOTE_WATCHLIST_SYNC_CACHE_KEY = 'bylampa_simkl_remote_watchlist_sync_v1';
    var MAIN_PLUGIN_API = '__bylampaSimkl';
    var PLUGIN_ID = 'bylampa_simkl_watchlist';
    var PLUGIN_NAME = 'Lampa Simkl Watchlist v' + VERSION;
    var PLUGIN_REPO_MARKER = 'twoulted5-netizen.github.io/bylampa-simkl';
    var PLUGIN_FILE_MARKER = 'lampa-simkl-watchlist.js';
    var DIAGNOSTICS_KEY = 'bylampa_simkl_watchlist_diagnostics_v1';
    var DIAGNOSTICS_EXPORT_PARAM = 'bylampa_simkl_watchlist_export_diagnostics';
    var DIAGNOSTICS_CLEAR_PARAM = 'bylampa_simkl_watchlist_clear_diagnostics';
    var ANIME_RESPONSE_DIAGNOSTIC_PARAM = 'bylampa_simkl_watchlist_anime_response_diagnostic';
    var SETTINGS_COMPONENT = 'bylampa_simkl_watchlist_settings_v1';
    var MAX_DIAGNOSTIC_ENTRIES = 500;
    var diagnosticLogs = null;
    var animeResponseDiagnosticArmed = false;
    var lastCubBookmarkApiResult = null;
    var watchlistSyncState = {};
    var WATCHLIST_SYNC_TTL_MS = 20000;
    var SIMKL_FAVORITES_SYNC_KEY = 'bylampa_simkl_favorites_sync_v1';
    var INITIAL_SYNC_PARAM = 'bylampa_simkl_watchlist_initial_sync';
    var RESET_INITIAL_SYNC_PARAM = 'bylampa_simkl_watchlist_reset_initial_sync';
    var REMOTE_RETRY_PARAM = 'bylampa_simkl_watchlist_remote_retry';
    var INITIAL_SYNC_REVISION = 5;
    var SIMKL_ACCOUNT_STATUS_KEY = 'bylampa_simkl_account_status';
    var FAVORITES_SYNC_TTL_MS = 20000;
    var favoritesSyncState = { accountId: '', syncedAt: 0, promise: null };
    var favoriteMutationDepth = 0;
    var remoteCollisionDialogQueue = Promise.resolve();
    var favoriteRefreshTimer = null;
    var pendingFavoriteMutations = [];
    var FAVORITE_MUTATION_CONFIRM_TIMEOUT_MS = 15000;
    var REMOTE_WATCHLIST_SYNC_INTERVAL_MS = 20 * 60 * 1000;
    var REMOTE_WATCHLIST_RESUME_DELAY_MS = 1800;
    var REMOTE_WATCHLIST_MIN_POLL_INTERVAL_MS = 15 * 60 * 1000;
    var REMOTE_WATCHLIST_TYPES = ['shows', 'movies', 'anime'];
    var remoteWatchlistSyncState = {
        pollTimer: null,
        resumeTimer: null,
        playerActive: false,
        playerStateKnown: false,
        pending: false,
        pendingActivities: null,
        checking: false,
        applying: false,
        lastPollAt: 0,
        accountId: '',
        promise: null
    };

    var TEXT = {
        ru: {
            diagnostics_copied: 'Диагностика Watchlist скопирована. Вставьте текст сюда в чат.',
            diagnostics_copy_failed: 'Не удалось скопировать диагностику. Проверьте разрешение буфера обмена.',
            diagnostics_cleared: 'Журнал Watchlist очищен.',
            diagnostics_clear_failed: 'Не удалось очистить журнал Watchlist.',
            diagnostics_export_name: 'Скопировать диагностику Watchlist',
            diagnostics_export_description: 'Скопировать журнал чтения и изменения статусов Simkl. При ошибке отправьте скопированный текст в чат. Токены и авторизационные данные исключаются.',
            diagnostics_clear_name: 'Очистить диагностику Watchlist',
            diagnostics_clear_description: 'Удалить накопленный журнал диагностики.',
            anime_response_diagnostic_name: 'Записать ответ Simkl для Anime',
            anime_response_diagnostic_description: 'Однократно вооружить безопасную диагностику. Затем откройте нужную Anime-карточку и дождитесь статуса; ответ /sync/all-items/anime будет записан без названий, токенов и полного payload.',
            anime_response_diagnostic_armed: 'Диагностика вооружена. Откройте нужную Anime-карточку и дождитесь статуса, затем скопируйте диагностику Watchlist.',
            main_plugin_missing: 'Основной плагин Lampa ↔ Simkl не загружен или не предоставляет API.',
            main_plugin_search_api_missing: 'Обновите основной плагин Lampa ↔ Simkl до v0.2.24: поиск Simkl AUTH V2 требует подключённый аккаунт.',
            card_missing: 'Не удалось получить карточку Lampa.',
            external_id_missing: 'У карточки нет поддерживаемого внешнего ID.',
            connect_first: 'Сначала подключите Simkl.',
            movie_status_unsupported: 'Для фильмов Simkl не поддерживает статусы «Смотрю» и «Отложено».',
            status_watching: 'Смотрю',
            status_planned: 'В планах',
            status_completed: 'Просмотрено',
            status_on_hold: 'Отложено',
            status_dropped: 'Брошено',
            remove_from_simkl: 'Удалить из Simkl',
            remove_confirm_title: 'Удалить из Simkl?',
            remove_confirm_description: 'Тайтл будет полностью удалён из библиотеки Simkl и истории просмотров. Его оценка и заметка также будут удалены.',
            remove_confirm_action: 'Удалить',
            remove_cancel: 'Отмена',
            remove_succeeded: 'Тайтл удалён из Simkl.',
            remove_lampa_succeeded: ' Карточка удалена из Lampa Watch Later.',
            remove_lampa_failed: ' Simkl удалён, но не удалось убрать карточку из Lampa Watch Later: ',
            remove_failed: 'Не удалось удалить тайтл из Simkl: ',
            remove_confirmation_unavailable: 'Эта сборка Lampa не поддерживает окно подтверждения. Ничего не удалено.',
            status_changed: 'Статус Simkl изменён: ',
            status_planned_lampa_added: 'Карточка добавлена в Lampa Watch Later.',
            status_planned_lampa_exists: 'Карточка уже есть в Lampa Watch Later.',
            status_planned_lampa_removed: 'Карточка удалена из Lampa Watch Later.',
            status_planned_lampa_add_failed: 'Не удалось добавить карточку в Lampa Watch Later: ',
            status_update_failed: 'Не удалось изменить статус в Simkl: ',
            status_read_failed: 'Не удалось получить статус Simkl: ',
            favorites_sync_failed: 'Не удалось синхронизировать Watch Later с Simkl: ',
            favorites_sync_account_unavailable: 'Не удалось определить аккаунт Simkl. Обновите статус аккаунта в настройках и откройте Watch Later повторно.',
            favorites_sync_complete: 'Начальная синхронизация завершена.',
            sync_result_title_success: 'Начальная синхронизация завершена',
            sync_result_title_partial: 'Синхронизация завершена с пропусками',
            sync_result_title_failed: 'Синхронизация не завершена',
            sync_result_copy: 'Скопировать отчёт',
            sync_result_copy_success: 'Отчёт синхронизации скопирован.',
            sync_result_copy_failed: 'Не удалось скопировать отчёт синхронизации.',
            sync_result_close: 'Закрыть',
            sync_result_lampa_total: 'Карточек в Lampa Watch Later',
            sync_result_supported: 'Распознано для синхронизации',
            sync_result_uploaded: 'Добавлено или обновлено в Simkl',
            sync_result_matched: 'Уже было в Plan to Watch',
            sync_result_conflicts_total: 'Конфликтов статусов',
            sync_result_conflicts_to_lampa: 'Выбрано в пользу Lampa',
            sync_result_conflicts_to_simkl: 'Выбрано в пользу Simkl',
            sync_result_imported: 'Добавлено в Lampa',
            sync_result_not_found: 'Simkl не смог распознать',
            sync_result_unsupported: 'Без поддерживаемого ID',
            sync_result_skipped: 'Всего пропущено',
            sync_result_failed_count: 'Ошибок синхронизации',
            sync_result_problems: 'Карточки, требующие внимания',
            sync_result_no_problems: 'Проблемных карточек нет.',
            sync_result_more: 'И ещё: {count}',
            sync_result_retry_note: 'Часть операций завершилась ошибкой. Начальную синхронизацию можно запустить повторно.',
            sync_issue_no_external_id: 'Нет поддерживаемого внешнего ID.',
            sync_issue_simkl_not_found: 'Simkl не нашёл соответствие.',
            sync_issue_missing_simkl_id: 'В записи Simkl отсутствует внутренний ID.',
            sync_issue_locally_hidden: 'Карточка скрыта локально.',
            sync_issue_upload_failed: 'Не удалось отправить в Simkl: {error}',
            sync_issue_import_failed: 'Не удалось добавить карточку в Lampa: {error}',
            sync_issue_id_collision_kept: 'ID занят другой карточкой; текущая карточка оставлена по твоему выбору.',
            sync_issue_id_collision_deferred: 'Конфликт ID отложен; повтори начальную синхронизацию и выбери действие.',
            sync_issue_unaccounted: 'Simkl не вернул результат для этой карточки.',
            sync_issue_conflict_update_not_found: 'Simkl не подтвердил изменение статуса на «В планах».',
            sync_issue_conflict_remove_failed: 'Не удалось убрать карточку из Lampa Watch Later: {error}',
            sync_conflict_title: 'Разрешение конфликтов статусов',
            sync_conflict_description: 'Выбери, какой статус оставить для каждой карточки. Массовый выбор можно переопределить отдельно.',
            sync_conflict_bulk_heading: 'Решение для всех карточек',
            sync_conflict_bulk_lampa: 'Lampa для всех',
            sync_conflict_bulk_simkl: 'Simkl для всех',
            sync_conflict_lampa_choice: 'Lampa',
            sync_conflict_lampa_effect: 'Оставить в Watch Later · Simkl → «В планах»',
            sync_conflict_simkl_choice: 'Simkl',
            sync_conflict_simkl_effect: 'Сохранить статус · убрать из Lampa Watch Later',
            sync_conflict_lampa_status: 'Lampa: В планах',
            sync_conflict_simkl_status: 'Simkl: {status}',
            sync_conflict_selected_count: 'Выбрано решений: {selected} из {total}',
            sync_conflict_apply: 'Применить решения',
            sync_conflict_cancel: 'Отмена',
            sync_conflict_choose_all: 'Сначала выбери решение для каждой карточки или примени массовый выбор.',
            remote_id_collision_title: 'Конфликт ID карточек Lampa',
            remote_id_collision_description: 'Обе карточки имеют одинаковый ID, но относятся к разным материалам. В одном списке Watch Later Lampa не может надёжно хранить обе. Можно заменить текущую карточку записью Simkl или оставить текущую и пропустить импорт.',
            remote_id_collision_existing: 'Сейчас в Lampa Watch Later',
            remote_id_collision_target: 'Карточка из Simkl',
            remote_id_collision_replace: 'Заменить текущую',
            remote_id_collision_keep: 'Оставить текущую',
            remote_id_collision_later: 'Позже',
            sync_conflicts_cancelled: 'Начальная синхронизация отменена. Изменения не применялись.',
            initial_sync_name: 'Начальная синхронизация Watch Later',
            initial_sync_description: 'Однократно сопоставить Lampa Watch Later и Simkl Plan to Watch. Отсутствующие элементы будут добавлены в соответствующий список. Удаление записей в Simkl не выполняется.',
            remote_retry_name: 'Повторить проверку Simkl → Lampa',
            remote_retry_description: 'Принудительно запросить активность и полный список shows/movies/anime Simkl перед сверкой Watch Later. Не запускает начальную синхронизацию и не сбрасывает её отметку.',
            remote_retry_started: 'Ручная проверка Simkl → Lampa запущена.',
            remote_retry_completed: 'Ручная проверка завершена. Подробности — в диагностике Watchlist.',
            remote_retry_not_connected: 'Сначала подключите Simkl.',
            remote_retry_initial_sync_required: 'Сначала выполните начальную синхронизацию Watch Later.',
            remote_retry_player_active: 'Закройте плеер перед ручной проверкой.',
            remote_retry_busy: 'Синхронизация уже выполняется. Дождитесь её завершения.',
            remote_retry_failed: 'Ошибка ручной проверки Simkl → Lampa: ',
            initial_sync_already_done: 'Начальная синхронизация для этого аккаунта Simkl уже выполнена.',
            initial_sync_not_connected: 'Сначала подключите Simkl и обновите статус аккаунта.',
            initial_sync_failed: 'Начальная синхронизация не завершена. Ошибки записаны в диагностику; действие можно повторить.',
            reset_initial_sync_name: 'Сбросить отметку начальной синхронизации',
            reset_initial_sync_description: 'Сбросить только отметку о завершении для текущего аккаунта. Связи карточек и локальные скрытия сохраняются. После этого начальную синхронизацию можно запустить вручную ещё раз.',
            reset_initial_sync_confirm_title: '⚠️ ОПАСНО: сброс начальной синхронизации',
            reset_initial_sync_warning: 'ПРЕДУПРЕЖДЕНИЕ. Ты сбрасываешь отметку о завершении начальной сверки. Это НЕ отменяет предыдущие изменения. Следующий запуск снова сравнит Lampa Watch Later и Simkl Plan to Watch и может добавить недостающие карточки в списки. Существующие статусы Simkl не сбрасываются. ТЫ ДОЛЖЕН ПОНИМАТЬ, ЧТО ДЕЛАЕШЬ, И ПРИНИМАЕШЬ ПОСЛЕДСТВИЯ НА СВОЙ СТРАХ И РИСК. Если не понимаешь возможный результат — не продолжай.',
            reset_initial_sync_confirm_action: 'Да, сбросить флаг',
            reset_initial_sync_cancel_action: 'Отмена',
            reset_initial_sync_done: 'Отметка сброшена. Теперь можно запустить начальную синхронизацию повторно.',
            reset_initial_sync_not_done: 'Для этого аккаунта нет отметки о завершении начальной синхронизации.',
            reset_initial_sync_failed: 'Не удалось сохранить сброс отметки начальной синхронизации.',
            reset_initial_sync_account_changed: 'Аккаунт Simkl изменился. Сброс отменён.',
            reset_initial_sync_busy: 'Начальная синхронизация уже выполняется. Дождись её завершения.',
            reset_initial_sync_confirmation_unavailable: 'В этой сборке Lampa недоступно окно подтверждения. Отметка не сброшена.',
            favorites_to_simkl_failed: 'Не удалось добавить элемент Watch Later в Simkl: ',
            status_loading: 'Получаю статус из Simkl…',
            current_status: 'Текущий статус Simkl',
            status_already_set: 'Этот статус уже установлен в Simkl.',
            status_menu: 'Статус Simkl',
            context_menu: 'Управление статусом Simkl',
            button_add: 'Добавить',
            button_add_title: 'Добавить в Simkl',
            button_loading: 'Загрузка…',
            button_connected: 'Simkl',
            context_menu_unavailable: 'В этой сборке Lampa недоступна регистрация контекстных меню.',
            init_failed: 'Не удалось инициализировать Lampa Simkl Watchlist: '
        },
        en: {
            diagnostics_copied: 'Watchlist diagnostics copied. Paste the text into this chat.',
            diagnostics_copy_failed: 'Could not copy diagnostics. Check clipboard permissions.',
            diagnostics_cleared: 'Watchlist diagnostics cleared.',
            diagnostics_clear_failed: 'Could not clear Watchlist diagnostics.',
            diagnostics_export_name: 'Copy Watchlist diagnostics',
            diagnostics_export_description: 'Copy the log of Simkl status reads and updates. When an error occurs, send the copied text in chat. Tokens and authorization data are excluded.',
            diagnostics_clear_name: 'Clear Watchlist diagnostics',
            diagnostics_clear_description: 'Delete the stored diagnostics log.',
            anime_response_diagnostic_name: 'Capture Simkl Anime response',
            anime_response_diagnostic_description: 'Arm one safe diagnostic capture. Then open the needed Anime card and wait for its status; /sync/all-items/anime structure is recorded without titles, tokens, or the full payload.',
            anime_response_diagnostic_armed: 'Diagnostic armed. Open the needed Anime card and wait for its status, then copy Watchlist diagnostics.',
            main_plugin_missing: 'The main Lampa ↔ Simkl plugin is not loaded or does not expose its API.',
            main_plugin_search_api_missing: 'Update the main Lampa ↔ Simkl plugin to v0.2.24. Simkl AUTH V2 title search requires a connected account.',
            card_missing: 'Could not retrieve the Lampa card.',
            external_id_missing: 'This card has no supported external ID.',
            connect_first: 'Connect Simkl first.',
            movie_status_unsupported: 'Simkl does not support “Watching” or “On hold” statuses for movies.',
            status_watching: 'Watching',
            status_planned: 'Plan to watch',
            status_completed: 'Completed',
            status_on_hold: 'On hold',
            status_dropped: 'Dropped',
            remove_from_simkl: 'Remove from Simkl',
            remove_confirm_title: 'Remove from Simkl?',
            remove_confirm_description: 'This removes the title from your Simkl library and watch history. Its rating and memo will also be deleted.',
            remove_confirm_action: 'Remove',
            remove_cancel: 'Cancel',
            remove_succeeded: 'Removed from Simkl.',
            remove_lampa_succeeded: ' The card was also removed from Lampa Watch Later.',
            remove_lampa_failed: ' Simkl was cleared, but the card could not be removed from Lampa Watch Later: ',
            remove_failed: 'Could not remove the title from Simkl: ',
            remove_confirmation_unavailable: 'This Lampa build does not support confirmation dialogs. Nothing was removed.',
            status_changed: 'Simkl status changed: ',
            status_planned_lampa_added: 'The card was added to Lampa Watch Later.',
            status_planned_lampa_exists: 'The card is already in Lampa Watch Later.',
            status_planned_lampa_removed: 'The card was removed from Lampa Watch Later.',
            status_planned_lampa_add_failed: 'Could not add the card to Lampa Watch Later: ',
            status_update_failed: 'Could not update the Simkl status: ',
            status_read_failed: 'Could not read the Simkl status: ',
            favorites_sync_failed: 'Could not sync Watch Later with Simkl: ',
            favorites_sync_account_unavailable: 'Could not identify the Simkl account. Refresh the account status in settings, then reopen Watch Later.',
            favorites_sync_complete: 'Initial sync completed.',
            sync_result_title_success: 'Initial sync completed',
            sync_result_title_partial: 'Sync completed with skipped items',
            sync_result_title_failed: 'Sync incomplete',
            sync_result_copy: 'Copy report',
            sync_result_copy_success: 'Sync report copied.',
            sync_result_copy_failed: 'Could not copy the sync report.',
            sync_result_close: 'Close',
            sync_result_lampa_total: 'Cards in Lampa Watch Later',
            sync_result_supported: 'Recognized for synchronization',
            sync_result_uploaded: 'Added or updated in Simkl',
            sync_result_matched: 'Already in Plan to Watch',
            sync_result_conflicts_total: 'Status conflicts',
            sync_result_conflicts_to_lampa: 'Lampa chosen as authority',
            sync_result_conflicts_to_simkl: 'Simkl chosen as authority',
            sync_result_imported: 'Added to Lampa',
            sync_result_not_found: 'Not resolved by Simkl',
            sync_result_unsupported: 'Without a supported ID',
            sync_result_skipped: 'Total skipped',
            sync_result_failed_count: 'Synchronization errors',
            sync_result_problems: 'Cards requiring attention',
            sync_result_no_problems: 'No problem cards.',
            sync_result_more: 'And {count} more',
            sync_result_retry_note: 'Some operations failed. You can run the initial sync again.',
            sync_issue_no_external_id: 'No supported external ID.',
            sync_issue_simkl_not_found: 'Simkl could not resolve this title.',
            sync_issue_missing_simkl_id: 'The Simkl item has no internal ID.',
            sync_issue_locally_hidden: 'The card is hidden locally.',
            sync_issue_upload_failed: 'Could not send to Simkl: {error}',
            sync_issue_import_failed: 'Could not add the card to Lampa: {error}',
            sync_issue_id_collision_kept: 'The ID belongs to another card; you chose to keep the existing card.',
            sync_issue_id_collision_deferred: 'The ID conflict was postponed; retry the initial sync and choose an action.',
            sync_issue_unaccounted: 'Simkl did not return a result for this card.',
            sync_issue_conflict_update_not_found: 'Simkl did not confirm the change to Plan to watch.',
            sync_issue_conflict_remove_failed: 'Could not remove the Lampa Watch Later card: {error}',
            sync_conflict_title: 'Resolve status conflicts',
            sync_conflict_description: 'Choose which status to keep for each card. You can override the bulk choice individually.',
            sync_conflict_bulk_heading: 'Apply to every card',
            sync_conflict_bulk_lampa: 'Lampa for all',
            sync_conflict_bulk_simkl: 'Simkl for all',
            sync_conflict_lampa_choice: 'Lampa',
            sync_conflict_lampa_effect: 'Keep in Watch Later · set Simkl to Plan to watch',
            sync_conflict_simkl_choice: 'Simkl',
            sync_conflict_simkl_effect: 'Keep the status · remove from Watch Later',
            sync_conflict_lampa_status: 'Lampa: Plan to watch',
            sync_conflict_simkl_status: 'Simkl: {status}',
            sync_conflict_selected_count: 'Decisions selected: {selected} of {total}',
            sync_conflict_apply: 'Apply decisions',
            sync_conflict_cancel: 'Cancel',
            sync_conflict_choose_all: 'Choose a decision for each card or apply one choice to all cards first.',
            remote_id_collision_title: 'Lampa card ID conflict',
            remote_id_collision_description: 'These cards have the same numeric ID but represent different titles or media types. Lampa Watch Later cannot safely keep both under this ID. You can replace the current card with the Simkl item, or keep the current card and skip this import.',
            remote_id_collision_existing: 'Currently in Lampa Watch Later',
            remote_id_collision_target: 'From Simkl',
            remote_id_collision_replace: 'Replace current card',
            remote_id_collision_keep: 'Keep current card',
            remote_id_collision_later: 'Later',
            sync_conflicts_cancelled: 'Initial sync cancelled. No changes were applied.',
            initial_sync_name: 'Initial Watch Later sync',
            initial_sync_description: 'Compare Lampa Watch Later with Simkl Plan to Watch once. Missing items are added to the corresponding list. No Simkl entries are deleted.',
            remote_retry_name: 'Retry Simkl → Lampa check',
            remote_retry_description: 'Force a fresh activity request and full Simkl shows/movies/anime pull before reconciling Watch Later. Does not run initial sync or reset its completion flag.',
            remote_retry_started: 'Manual Simkl → Lampa check started.',
            remote_retry_completed: 'Manual check completed. See Watchlist diagnostics for details.',
            remote_retry_not_connected: 'Connect Simkl first.',
            remote_retry_initial_sync_required: 'Run the initial Watch Later sync first.',
            remote_retry_player_active: 'Close the player before starting a manual check.',
            remote_retry_busy: 'A sync is already running. Wait for it to finish.',
            remote_retry_failed: 'Manual Simkl → Lampa check failed: ',
            initial_sync_already_done: 'Initial sync has already been completed for this Simkl account.',
            initial_sync_not_connected: 'Connect Simkl and refresh the account status first.',
            initial_sync_failed: 'Initial sync did not complete. Errors were logged; you can run it again.',
            reset_initial_sync_name: 'Reset initial sync flag',
            reset_initial_sync_description: 'Clear only the completion marker for the current account. Existing card links and local hide records are preserved. You can then run the initial sync manually again.',
            reset_initial_sync_confirm_title: '⚠️ DANGER: reset initial sync',
            reset_initial_sync_warning: 'WARNING. You are clearing the completion marker for the initial reconciliation. This does NOT undo previous changes. The next run will compare Lampa Watch Later with Simkl Plan to Watch again and may add missing cards to either list. Existing Simkl statuses are not cleared. YOU MUST UNDERSTAND WHAT YOU ARE DOING AND ACCEPT THE CONSEQUENCES AT YOUR OWN RISK. Do not continue if you are unsure what will happen.',
            reset_initial_sync_confirm_action: 'Yes, reset the flag',
            reset_initial_sync_cancel_action: 'Cancel',
            reset_initial_sync_done: 'The completion marker was cleared. You can run the initial sync again.',
            reset_initial_sync_not_done: 'There is no completed initial-sync marker for this account.',
            reset_initial_sync_failed: 'Could not save the initial-sync reset.',
            reset_initial_sync_account_changed: 'The Simkl account changed. Reset cancelled.',
            reset_initial_sync_busy: 'The initial sync is already running. Wait for it to finish.',
            reset_initial_sync_confirmation_unavailable: 'This Lampa build does not support confirmation dialogs. The marker was not reset.',
            favorites_to_simkl_failed: 'Could not add the Watch Later item to Simkl: ',
            status_loading: 'Loading status from Simkl…',
            current_status: 'Current Simkl status',
            status_already_set: 'This status is already set in Simkl.',
            status_menu: 'Simkl status',
            context_menu: 'Manage Simkl status',
            button_add: 'Add',
            button_add_title: 'Add to Simkl',
            button_loading: 'Loading…',
            button_connected: 'Simkl',
            context_menu_unavailable: 'This Lampa build does not support context-menu registration.',
            init_failed: 'Could not initialize Lampa Simkl Watchlist: '
        }
    };

    var BUTTON_ICONS = {
        none:
            '<path d="M6 4.5h12v15l-6-3.4-6 3.4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
            '<path d="M12 8v6m-3-3h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
        watching:
            '<path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
            '<circle cx="12" cy="12" r="2.8" fill="none" stroke="currentColor" stroke-width="2"/>',
        plantowatch:
            '<rect x="4" y="5.5" width="16" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>' +
            '<path d="M8 3.5v4m8-4v4M4 9.5h16m-8 3v5m-2.5-2.5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
        completed:
            '<circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="2"/>' +
            '<path d="m7.3 12.2 3.1 3.1 6.4-6.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
        hold:
            '<circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="2"/>' +
            '<path d="M9.2 8.2v7.6m5.6-7.6v7.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
        dropped:
            '<circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="2"/>' +
            '<path d="m8.5 8.5 7 7m0-7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
        remove:
            '<path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
        loading:
            '<circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="2"/>' +
            '<path d="M12 7v5l3.2 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
        disconnected:
            '<path d="M8.5 17.5H18a3.5 3.5 0 0 0 .5-7 6.2 6.2 0 0 0-11.9-1.4A4.3 4.3 0 0 0 8.5 17.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
            '<path d="m9 9 6 6m0-6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
        error:
            '<path d="M12 3.2 22 20.5H2L12 3.2Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
            '<path d="M12 9v5m0 3h.01" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
    };

    function simklStatusIcon(status) {
        return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
            (BUTTON_ICONS[status] || BUTTON_ICONS.none) +
            '</svg>';
    }

    function language() {
        try {
            var code = String(Lampa.Storage.get('language', 'ru') || 'ru').toLowerCase().split(/[-_]/)[0];
            return code === 'ru' ? 'ru' : 'en';
        }
        catch (error) {
            return 'ru';
        }
    }

    function tr(key) {
        var lang = language();
        var selected = TEXT && TEXT[lang] ? TEXT[lang][key] : undefined;
        var fallback = TEXT && TEXT.en ? TEXT.en[key] : undefined;
        return selected || fallback || key;
    }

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
            result = result.replace(/Bearer\s+[A-Za-z0-9._~+\\/-]+=*/gi, 'Bearer [REDACTED]');
            result = result.replace(/((?:access_token|refresh_token|client_secret|authorization)\s*[:=]\\s*)[^,;\\s&]+/gi, '$1[REDACTED]');
            result = result.replace(/([?&](?:access_token|refresh_token|client_secret|authorization)=)[^&\s]+/gi, '$1[REDACTED]');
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
                console[method]('[Lampa Simkl Watchlist]', event, entry.details);
            }
        } catch (error) {}
    }

    function errorDetails(error) {
        return {
            name: cleanString(error && error.name || 'Error', 100),
            message: cleanString(error && error.message || error || 'Unknown error', 1000),
            http_status: error && error.status || 0,
            api_code: cleanString(error && error.apiCode || '', 180),
            decode_code: error && (error.decode_code || error.code) || 0,
            status_text: cleanString(error && error.statusText || '', 160),
            response_text: cleanString(sanitizeDiagnosticValue(error && error.responseText || '', 0, 'responseText'), 700),
            stack: cleanString(error && error.stack || '', 1800)
        };
    }

    function simklAnimeResponseDiagnostic(response, target, cacheMetadata, requestMetadata, error) {
        var wrapper = isObject(response) ? response : {};
        var arrays = Object.keys(wrapper).filter(function (key) {
            return Array.isArray(wrapper[key]);
        }).slice(0, 20).map(function (key) {
            return { name: key, count: wrapper[key].length };
        });
        var rows = Array.isArray(wrapper.anime) ? wrapper.anime : [];
        var requestedIds = target && target.item && target.item.ids || {};
        var requestedSimklId = simklCanonicalId(requestedIds);
        var candidateIndex = rows.findIndex(function (entry) {
            return Boolean(target && simklWatchlistEntryMatches(entry, target));
        });
        if (candidateIndex < 0 && requestedSimklId) {
            candidateIndex = rows.findIndex(function (entry) {
                var media = entry && (entry.show || entry.anime || entry.movie);
                return simklCanonicalId(media && media.ids || {}) === requestedSimklId;
            });
        }
        if (candidateIndex < 0 && rows.length) candidateIndex = 0;

        var candidate = candidateIndex >= 0 ? rows[candidateIndex] : null;
        var mediaKey = candidate && candidate.show && candidate.anime_type
            ? 'show'
            : (candidate && candidate.anime ? 'anime'
                : (candidate && candidate.show ? 'show' : (candidate && candidate.movie ? 'movie' : '')));
        var media = candidate && mediaKey && isObject(candidate[mediaKey]) ? candidate[mediaKey] : null;
        var candidateIds = media && isObject(media.ids) ? media.ids : {};
        var candidateSimklId = simklCanonicalId(candidateIds);
        var statusLocation = candidate && Object.prototype.hasOwnProperty.call(candidate, 'status')
            ? 'top_level'
            : (media && Object.prototype.hasOwnProperty.call(media, 'status') ? mediaKey + '.status' : 'missing');
        var statusValue = statusLocation === 'top_level' ? candidate.status
            : (media && statusLocation === mediaKey + '.status' ? media.status : null);

        return {
            collection: 'anime',
            response_wrapper_keys: Object.keys(wrapper).slice(0, 30),
            response_arrays: arrays,
            candidate: candidate ? {
                index: candidateIndex,
                entry_keys: Object.keys(candidate).slice(0, 30),
                media_key: mediaKey || null,
                media_keys: Object.keys(media || {}).slice(0, 30),
                status_location: statusLocation,
                status_value: typeof statusValue === 'string' || typeof statusValue === 'number' || typeof statusValue === 'boolean'
                    ? statusValue : null,
                ids: sanitizeDiagnosticValue(candidateIds, 0, 'ids')
            } : null,
            identity_comparison: {
                requested_simkl_id: requestedSimklId || null,
                candidate_simkl_id: candidateSimklId || null,
                simkl_id_match: Boolean(requestedSimklId && candidateSimklId && requestedSimklId === candidateSimklId),
                resolver_match: Boolean(candidate && target && simklWatchlistEntryMatches(candidate, target)),
                resolved_status: candidate && target ? simklStatusFromItems([candidate], target) || null : null
            },
            cache: cacheMetadata || {},
            request: requestMetadata || {},
            api_error: error ? {
                name: cleanString(error.name || 'Error', 100),
                message: cleanString(error.message || error, 300),
                http_status: error.status || 0,
                status_text: cleanString(error.statusText || '', 120),
                api_code: cleanString(error.apiCode || '', 120),
                decode_code: error.decode_code || error.code || 0
            } : null
        };
    }

    function armAnimeResponseDiagnostic() {
        animeResponseDiagnosticArmed = true;
        invalidateSimklWatchlistSync('anime');
        logEvent('INFO', 'full_button.anime_response_diagnostic_armed', { collection: 'anime', single_use: true });
        notify(tr('anime_response_diagnostic_armed'));
    }

    function captureAnimeResponseDiagnostic(response, target, cacheMetadata, requestMetadata, error) {
        logEvent(error ? 'WARN' : 'INFO', 'full_button.anime_response_diagnostic_captured',
            simklAnimeResponseDiagnostic(response, target, cacheMetadata, requestMetadata, error));
    }

    function copyDiagnosticText(value) {
        var success = function () {
            notify(tr('diagnostics_copied'));
        };
        var failure = function () {
            notify(tr('diagnostics_copy_failed'));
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
        var cards = favoriteCards();
        var snapshotEntries = cards.map(function (card, index) {
            var item = favoriteCardDiagnostic(card);
            item.position = index + 1;
            return item;
        });
        var withIds = snapshotEntries.filter(function (item) {
            return item.has_supported_external_ids;
        }).length;
        var exportedAt = new Date().toISOString();

        logEvent('INFO', 'favorites.watch_later_snapshot_exported', {
            count: snapshotEntries.length,
            with_supported_external_ids: withIds,
            without_supported_external_ids: snapshotEntries.length - withIds
        });

        var payload = {
            plugin: 'Lampa Simkl Watchlist',
            version: VERSION,
            exported_at: exportedAt,
            watch_later_snapshot: {
                favorite_type: 'wath',
                captured_at: exportedAt,
                count: snapshotEntries.length,
                with_supported_external_ids: withIds,
                without_supported_external_ids: snapshotEntries.length - withIds,
                entries: snapshotEntries
            },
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
            notify(tr('diagnostics_cleared'));
        }
        catch (error) {
            notify(tr('diagnostics_clear_failed'));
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
            name: 'Lampa Simkl Watchlist',
            icon: ''
        });

        api.addParam({
            component: SETTINGS_COMPONENT,
            // Action buttons invoke their handlers directly; do not gate on a toggle value.
        param: { name: INITIAL_SYNC_PARAM, type: 'button', default: false },
            field: {
                name: tr('initial_sync_name'),
                description: tr('initial_sync_description')
            },
            onChange: function () {
                runInitialSync();
            }
        });

        api.addParam({
            component: SETTINGS_COMPONENT,
            param: { name: REMOTE_RETRY_PARAM, type: 'button', default: false },
            field: {
                name: tr('remote_retry_name'),
                description: tr('remote_retry_description')
            },
            onChange: function () {
                runManualRemoteWatchLaterRetry();
            }
        });

        api.addParam({
            component: SETTINGS_COMPONENT,
            param: { name: RESET_INITIAL_SYNC_PARAM, type: 'button', default: false },
            field: {
                name: tr('reset_initial_sync_name'),
                description: tr('reset_initial_sync_description')
            },
            onChange: function () {
                resetInitialSyncFlag();
            }
        });

        api.addParam({
            component: SETTINGS_COMPONENT,
            param: { name: DIAGNOSTICS_EXPORT_PARAM, type: 'button', default: false },
            field: {
                name: tr('diagnostics_export_name'),
                description: tr('diagnostics_export_description')
            },
            onChange: function () {
                exportDiagnostics();
            }
        });

        api.addParam({
            component: SETTINGS_COMPONENT,
            param: { name: ANIME_RESPONSE_DIAGNOSTIC_PARAM, type: 'button', default: false },
            field: {
                name: tr('anime_response_diagnostic_name'),
                description: tr('anime_response_diagnostic_description')
            },
            onChange: function () {
                armAnimeResponseDiagnostic();
            }
        });

        api.addParam({
            component: SETTINGS_COMPONENT,
            param: { name: DIAGNOSTICS_CLEAR_PARAM, type: 'button', default: false },
            field: {
                name: tr('diagnostics_clear_name'),
                description: tr('diagnostics_clear_description')
            },
            onChange: function () {
                clearDiagnostics();
            }
        });

        logEvent('INFO', 'settings.registered', { component: SETTINGS_COMPONENT });
    }

    function notify(message) {
        if (Lampa.Noty && typeof Lampa.Noty.show === 'function') Lampa.Noty.show(message);
        else if (window.console && typeof console.log === 'function') console.log('[Lampa Simkl Watchlist]', message);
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
        if (!result.simkl && simklCanonicalId(ids)) result.simkl = ids.simkl_id || ids.simkl;
        var direct = isObject(card.direct_ids) ? card.direct_ids : {};
        if (!result.simkl && simklCanonicalId(direct)) result.simkl = direct.simkl_id || direct.simkl;
        if (direct.tmdb_id && !result.tmdb) result.tmdb = direct.tmdb_id;
        if (direct.imdb_id && !result.imdb) result.imdb = direct.imdb_id;
        if (direct.tvdb_id && !result.tvdb) result.tvdb = direct.tvdb_id;
        var source = String(card.source || '').toLowerCase();
        if (card.id !== null && typeof card.id !== 'undefined') {
            if ((source === 'tmdb' || source === 'cub') && !result.tmdb) result.tmdb = card.id;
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
        if (!api) return Promise.reject(new Error(tr('main_plugin_missing')));
        return api.request(method, path, body);
    }


    function simklApiSearch(path) {
        var api = getMainApi();
        if (!api) return Promise.reject(new Error(tr('main_plugin_missing')));
        if (Number(api.version) < 2 || typeof api.search !== 'function') return Promise.reject(new Error(tr('main_plugin_search_api_missing')));
        return api.search(path);
    }


    var simklApi = {
        isConnected: function () {
            var api = getMainApi();
            return Boolean(api && api.isConnected());
        },
        isSearchAvailable: function () {
            var api = getMainApi();
            return Boolean(api && Number(api.version) >= 2 && typeof api.search === 'function');
        },
        request: simklApiRequest,
        search: simklApiSearch
    };


function simklFavoriteLinkMatchesCard(card, link, expectedMedia, allowRebasedIdentity) {
        if (!isObject(card) || !isObject(link) || card.id === null || typeof card.id === 'undefined' ||
            link.lampa_id === null || typeof link.lampa_id === 'undefined') return false;

        var sameLampaId = String(card.id) === String(link.lampa_id);
        var localCollection = lampaFavoriteCollection(card);
        var linkedCollection = String(link.lampa_collection || '');
        if (linkedCollection && localCollection && linkedCollection !== localCollection) return false;

        // User-confirmed local matches preserve their exact association even if
        // the release year in Simkl and the selected Lampa catalog differs.
        if (sameLampaId && link.imported !== true && linkedCollection && localCollection === linkedCollection) return true;

        var localYear = mediaYear(card);
        var linkedYear = parseInteger(link.year || expectedMedia && expectedMedia.year);
        if (linkedYear && localYear && linkedYear !== localYear) return false;
        var exactYear = Boolean(linkedYear && localYear && linkedYear === localYear);

        var titleKeys = Array.isArray(link.title_keys) ? link.title_keys.slice() : [];
        if (expectedMedia) titleKeys = titleKeys.concat(favoriteTitleAliases(expectedMedia));
        var titleMatches = favoriteTitlesMatchKeys(card, titleKeys);
        var externalIdMatches = simklExternalIdMatchesCard(link.ids || {}, card);
        var ids = cardIds(card);
        var sameTmdbId = Boolean(link.ids && link.ids.tmdb !== null &&
            typeof link.ids.tmdb !== 'undefined' && ids.tmdb !== null &&
            typeof ids.tmdb !== 'undefined' && String(link.ids.tmdb) === String(ids.tmdb));

        // Keep the original strict association for every saved Watch Later card.
        if (sameLampaId) {
            if (link.imported !== true && linkedCollection && localCollection === linkedCollection) return true;
            if (link.imported === true && linkedCollection && localCollection === linkedCollection && exactYear) return true;
            if (titleMatches && (!linkedYear || !localYear || exactYear)) return true;
            if (externalIdMatches && exactYear) return true;
            if (sameTmdbId && linkedCollection && localCollection === linkedCollection && exactYear) return true;
            return false;
        }

        // Only a detail-card lookup may rebase an imported link to a freshly
        // loaded TMDB/CUB card. Require shared IMDb/TVDB, or the same TMDB ID
        // within the exact Movie/TV namespace and release year.
        if (!allowRebasedIdentity || link.imported !== true) return false;
        var rebasedTmdbMatch = Boolean(sameTmdbId && linkedCollection &&
            localCollection === linkedCollection && exactYear);
        return Boolean((externalIdMatches || rebasedTmdbMatch) &&
            (!linkedYear || !localYear || exactYear));
    }


function simklFavoriteLinkForCard(card, links, allowRebasedIdentity) {
        if (!isObject(card) || !isObject(links) || card.id === null || typeof card.id === 'undefined') return null;

        var matches = [];
        Object.keys(links).forEach(function (key) {
            var link = links[key];
            if (simklFavoriteLinkMatchesCard(card, link, null, allowRebasedIdentity === true)) matches.push(link);
        });

        // A reused numeric Lampa ID can exist in different media namespaces.
        // Never attach a card when more than one saved Simkl link matches it.
        return matches.length === 1 ? matches[0] : null;
    }



function simklWatchlistTarget(card, allowRebasedIdentity) {
        if (!isObject(card)) throw new Error(tr('card_missing'));

        var linked = null;
        try {
            var favoritesState = simklFavoritesState();
            linked = simklFavoriteLinkForCard(card, favoritesState.links, allowRebasedIdentity === true);
        }
        catch (error) {}

        var ids = cardIds(card);
        if (linked && isObject(linked.ids)) {
            Object.keys(linked.ids).forEach(function (key) {
                if (linked.ids[key] !== null && typeof linked.ids[key] !== 'undefined' && linked.ids[key] !== '') {
                    ids[key] = linked.ids[key];
                }
            });
        }

        var mediaType = String(card.media_type || card.type || '').toLowerCase();
        var isAnime = Boolean(linked && linked.collection === 'anime') ||
            mediaType.indexOf('anime') >= 0 || mediaType.indexOf('аниме') >= 0 ||
            !!(ids.anidb || ids.mal || ids.anilist || ids.kitsu || ids.animeplanet || ids.anisearch);
        var hasTvFields = Boolean(card.name || card.original_name || card.first_air_date || card.number_of_seasons);
        var isMovie = linked
            ? linked.collection === 'movies'
            : (mediaType.indexOf('movie') >= 0 || mediaType === 'film' ||
                (!hasTvFields && !isAnime && mediaType !== 'tv' && mediaType !== 'series'));

        var alternateTitles = [];
        [card.original_title, card.original_name, card.title, card.name].forEach(function (value) {
            var title = cleanString(value || '', 180);
            if (title && alternateTitles.indexOf(title) < 0) alternateTitles.push(title);
        });

        var year = mediaYear(card);
        if (!Object.keys(ids).length && (!alternateTitles.length || !year)) {
            throw new Error(tr('external_id_missing'));
        }

        var item = { ids: ids };
        if (alternateTitles.length) item.title = alternateTitles[0];
        if (year) item.year = year;

        return {
            collection: linked && linked.collection
                ? linked.collection
                : (isAnime ? 'anime' : (isMovie ? 'movies' : 'shows')),
            isMovie: isMovie,
            item: item,
            card: card,
            alternateTitles: alternateTitles,
            linked: Boolean(linked)
        };
    }


function restoreFullCardPosterFromFavorites(card, favorites) {
        if (!isObject(card) || cleanString(card.poster_path || '', 500)) return null;
        var sourceCards = Array.isArray(favorites) ? favorites : [];
        var targetCollection = lampaFavoriteCollection(card);
        var targetIds = cardIds(card);
        var matches = [];

        // Some full-detail responses include IMDb separately from external_ids/ids.
        if (card.imdb_id && !targetIds.imdb) targetIds.imdb = card.imdb_id;
        if (card.tvdb_id && !targetIds.tvdb) targetIds.tvdb = card.tvdb_id;
        if (card.external_ids && card.external_ids.imdb_id && !targetIds.imdb) targetIds.imdb = card.external_ids.imdb_id;
        if (card.external_ids && card.external_ids.tvdb_id && !targetIds.tvdb) targetIds.tvdb = card.external_ids.tvdb_id;

        sourceCards.forEach(function (candidate) {
            if (!isObject(candidate) || !cleanString(candidate.poster_path || '', 500)) return;
            var candidateCollection = lampaFavoriteCollection(candidate);
            if (!targetCollection || !candidateCollection || targetCollection !== candidateCollection) return;

            var candidateIds = cardIds(candidate);
            var sameTmdbId = Boolean(targetIds.tmdb && candidateIds.tmdb &&
                String(targetIds.tmdb) === String(candidateIds.tmdb));
            var sameLampaId = card.id !== null && typeof card.id !== 'undefined' &&
                candidate.id !== null && typeof candidate.id !== 'undefined' &&
                String(card.id) === String(candidate.id);
            var sameExternalId = simklExternalIdMatchesCard(targetIds, candidate);

            if (sameTmdbId || sameLampaId || sameExternalId) matches.push(candidate);
        });

        if (matches.length !== 1) return null;
        var source = matches[0];
        card.poster_path = cleanString(source.poster_path || '', 500);
        if (!cleanString(card.backdrop_path || '', 500) && cleanString(source.backdrop_path || '', 500)) {
            card.backdrop_path = cleanString(source.backdrop_path, 500);
        }

        return {
            source_id: source.id,
            poster_path: card.poster_path,
            collection: targetCollection
        };
    }


function simklWatchlistBlock(type) {
        return type === 'shows' ? 'tv_shows' : type;
    }


function simklWatchlistSnapshotKey(type) {
        return 'activity_' + simklWatchlistBlock(type);
    }


function simklWatchlistCache() {
        var value = Lampa.Storage.get(SIMKL_WATCHLIST_CACHE_KEY, {});
        return isObject(value) ? value : {};
    }


function simklCanonicalId(ids) {
        if (!isObject(ids)) return '';
        var value = ids.simkl;
        if (value === null || typeof value === 'undefined' || value === '') value = ids.simkl_id;
        return value === null || typeof value === 'undefined' || value === '' ? '' : String(value);
    }


function simklItemKey(entry) {
        var media = entry && (entry.movie || entry.show || entry.anime);
        var ids = media && media.ids ? media.ids : (entry && entry.ids ? entry.ids : null);
        return simklCanonicalId(ids);
    }


function simklEntryCollection(entry) {
        if (!isObject(entry)) return '';
        if (entry.movie) return 'movies';
        if (entry.show && entry.anime_type !== null && typeof entry.anime_type !== 'undefined' && entry.anime_type !== '') return 'anime';
        if (entry.show) return 'shows';
        if (entry.anime) return 'anime';
        return '';
    }


    function simklCardCollection(card, fallback) {
        if (!isObject(card)) return fallback || '';
        var mediaType = String(card.media_type || card.type || '').toLowerCase();
        if (mediaType.indexOf('anime') >= 0 || mediaType.indexOf('аниме') >= 0) return 'anime';
        if (mediaType.indexOf('movie') >= 0 || mediaType === 'film') return 'movies';
        if (mediaType === 'tv' || mediaType.indexOf('series') >= 0 || mediaType === 'show') return 'shows';
        if (card.original_name || card.first_air_date || card.number_of_seasons) return 'shows';
        if (card.original_title || card.release_date) return 'movies';
        return fallback || '';
    }


    // Lampa/CUB stores TMDB Movie and TV cards, not Simkl's separate Anime
    // collection. CUB's Utils.clearCard() also strips media_type/type, so infer
    // the Lampa namespace from the retained title/date fields after readback.
    function lampaFavoriteCollection(card, fallback) {
        if (!isObject(card)) return fallback && fallback !== 'anime' ? fallback : '';
        var mediaType = String(card.media_type || card.type || '').toLowerCase();
        if (mediaType.indexOf('anime') >= 0 || mediaType.indexOf('аниме') >= 0) {
            if (card.original_name || card.name || card.first_air_date || card.number_of_seasons) return 'shows';
            if (card.original_title || card.title || card.release_date) return 'movies';
            return fallback && fallback !== 'anime' ? fallback : '';
        }
        return simklCardCollection(card, fallback === 'anime' ? '' : fallback);
    }


    function simklIdsMatch(left, right, leftCollection, rightCollection) {
        if (!isObject(left) || !isObject(right)) return false;
        leftCollection = String(leftCollection || '');
        rightCollection = String(rightCollection || '');
        if (leftCollection && rightCollection && leftCollection !== rightCollection) return false;

        var leftSimklId = simklCanonicalId(left);
        var rightSimklId = simklCanonicalId(right);
        // Simkl's own ID is the authoritative identity. If both records have
        // one and they differ, shared TMDB/IMDb aliases must not merge them.
        if (leftSimklId && rightSimklId) return leftSimklId === rightSimklId;

        var keys = Object.keys(left);
        for (var i = 0; i < keys.length; i++) {
            var key = keys[i];
            if (key === 'simkl' || key === 'simkl_id') continue;
            if (right[key] === undefined || right[key] === null ||
                String(left[key]) !== String(right[key])) continue;

            // TMDB IDs occupy separate Movie and TV namespaces. Without a known,
            // matching collection, a numeric TMDB equality is not an identity.
            if (key === 'tmdb') {
                if (leftCollection !== rightCollection ||
                    (leftCollection !== 'movies' && leftCollection !== 'shows')) continue;
            }
            return true;
        }
        return false;
    }


function normalizeSimklMatchTitle(value) {
        return String(value || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-z0-9а-я]+/g, '');
    }


    function simklTitleYearMatches(media, target) {
        if (!isObject(media) || !isObject(target)) return false;
        var targetYear = parseInteger(target.item && target.item.year);
        var mediaYearValue = parseInteger(media.year);
        if (!targetYear || !mediaYearValue || targetYear !== mediaYearValue) return false;

        var targetTitles = Array.isArray(target.alternateTitles) ? target.alternateTitles.slice() : [];
        if (target.item && target.item.title) targetTitles.push(target.item.title);
        var normalizedTargets = targetTitles.map(normalizeSimklMatchTitle).filter(Boolean);
        var mediaTitles = [media.title, media.name, media.original_title, media.original_name];
        return mediaTitles.some(function (value) {
            var normalized = normalizeSimklMatchTitle(value);
            return normalized && normalizedTargets.indexOf(normalized) >= 0;
        });
    }


    function simklWatchlistEntryMatches(entry, target) {
        var media = entry && (entry.movie || entry.show || entry.anime);
        if (!media) return false;
        if (simklEntryCollection(entry) !== target.collection) return false;
        var entryIds = media.ids || {};
        var targetIds = target.item && target.item.ids || {};
        var entrySimklId = simklCanonicalId(entryIds);
        var targetSimklId = simklCanonicalId(targetIds);
        // When both sides carry Simkl IDs, they are distinct records unless
        // those IDs are equal. Do not fall back to aliases or title/year.
        if (entrySimklId && targetSimklId) return entrySimklId === targetSimklId;
        if (simklIdsMatch(entryIds, targetIds, simklEntryCollection(entry), target.collection)) return true;
        return simklTitleYearMatches(media, target);
    }


function simklStatusFromItems(items, target) {
        for (var i = 0; Array.isArray(items) && i < items.length; i++) {
            if (simklWatchlistEntryMatches(items[i], target)) {
                return items[i].status || null;
            }
        }
        return null;
    }


function simklCachedStatus(target) {
        var cache = simklWatchlistCache();
        var items = cache[target.collection];
        return {
            available: Array.isArray(items),
            status: Array.isArray(items) ? simklStatusFromItems(items, target) : null
        };
    }


function currentSimklAccountId() {
        try {
            var status = Lampa.Storage.get(SIMKL_ACCOUNT_STATUS_KEY, {});
            var accountId = parseInteger(status && status.account_id);
            return accountId && accountId > 0 ? String(accountId) : '';
        }
        catch (error) {
            return '';
        }
    }


    function ensureSimklWatchlistCacheAccount() {
        var accountId = currentSimklAccountId();
        if (!accountId) return false;

        var cache = simklWatchlistCache();
        if (String(cache.account_id || '') === accountId) return false;

        var previousAccountId = cache.account_id || '';
        ['shows', 'movies', 'anime', 'tv_shows', 'activity_tv_shows', 'activity_movies', 'activity_anime', 'remote_activity_snapshot', 'legacy_remote_watchlist_migrated_account_id'].forEach(function (key) {
            delete cache[key];
        });
        cache.account_id = accountId;
        Lampa.Storage.set(SIMKL_WATCHLIST_CACHE_KEY, cache);
        ['shows', 'movies', 'anime'].forEach(function (type) {
            invalidateSimklWatchlistSync(type);
        });
        logEvent('INFO', 'simkl.watchlist.account_cache_reset', {
            previous_account_id: previousAccountId,
            account_id: accountId
        });
        return true;
    }


    function simklWatchlistSync(target) {
        ensureSimklWatchlistCacheAccount();
        var type = target.collection;
        var captureAnimeResponse = type === 'anime' && animeResponseDiagnosticArmed;
        if (captureAnimeResponse) animeResponseDiagnosticArmed = false;
        var snapshotKey = simklWatchlistSnapshotKey(type);
        var block = simklWatchlistBlock(type);
        var cache = simklWatchlistCache();
        var cachedSnapshot = cache[snapshotKey];
        var cachedItems = cache[type];
        var previous = isObject(cachedSnapshot) ? cachedSnapshot : null;
        var previousItems = Array.isArray(cachedItems) ? cachedItems : [];
        var nowSnapshot;

        var diagnosticCacheMetadata = captureAnimeResponse ? {
            had_cached_items: Array.isArray(cachedItems),
            cached_item_count: Array.isArray(cachedItems) ? cachedItems.length : 0,
            cached_snapshot_type: Array.isArray(cachedSnapshot) ? 'array' : typeof cachedSnapshot,
            cached_snapshot_keys: isObject(cachedSnapshot) ? Object.keys(cachedSnapshot).slice(0, 20) : [],
            sync_state_item_count: watchlistSyncState[type] && Array.isArray(watchlistSyncState[type].items)
                ? watchlistSyncState[type].items.length : 0
        } : null;

        // The explicit diagnostic action must observe a complete Anime response,
        // not a delta or a previously cached list.
        if (captureAnimeResponse) {
            previous = null;
            previousItems = [];
        }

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
                var requestPath = '/sync/all-items/' + type;
                var requestStartedAt = new Date().toISOString();
                return simklApi.request('GET', requestPath).then(function (response) {
                    if (captureAnimeResponse) {
                        captureAnimeResponseDiagnostic(response, target, diagnosticCacheMetadata, {
                            method: 'GET', path: requestPath, started_at: requestStartedAt,
                            completed_at: new Date().toISOString(), response_status: 'not_exposed_by_bridge'
                        });
                    }
                    var items = response && Array.isArray(response[type]) ? response[type] : [];
                    cache[type] = items;
                    cache[snapshotKey] = nowSnapshot;
                    Lampa.Storage.set(SIMKL_WATCHLIST_CACHE_KEY, cache);
                    return items;
                }, function (error) {
                    if (captureAnimeResponse) {
                        captureAnimeResponseDiagnostic(null, target, diagnosticCacheMetadata, {
                            method: 'GET', path: requestPath, started_at: requestStartedAt,
                            completed_at: new Date().toISOString(), response_status: 'not_received'
                        }, error);
                    }
                    throw error;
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
                cache[snapshotKey] = nowSnapshot;
                Lampa.Storage.set(SIMKL_WATCHLIST_CACHE_KEY, cache);
                return items;
            });
        });
    }


function simklWatchlistSyncCached(target) {
        ensureSimklWatchlistCacheAccount();
        var key = target.collection;
        var state = watchlistSyncState[key] || {
            items: null,
            syncedAt: 0,
            promise: null
        };
        watchlistSyncState[key] = state;

        if (state.promise) return state.promise;
        if (Array.isArray(state.items) && Date.now() - state.syncedAt < WATCHLIST_SYNC_TTL_MS) {
            return Promise.resolve(state.items);
        }

        state.promise = simklWatchlistSync(target).then(function (items) {
            state.items = items;
            state.syncedAt = Date.now();
            state.promise = null;
            return items;
        }, function (error) {
            state.promise = null;
            throw error;
        });

        return state.promise;
    }


function invalidateSimklWatchlistSync(type) {
        var state = watchlistSyncState[type];
        if (state) {
            state.items = null;
            state.syncedAt = 0;
            state.promise = null;
        }
    }


function clearSimklWatchlistCache(target) {
        try {
            var cache = simklWatchlistCache();
            delete cache[target.collection];
            delete cache[simklWatchlistSnapshotKey(target.collection)];
            Lampa.Storage.set(SIMKL_WATCHLIST_CACHE_KEY, cache);
        }
        catch (error) {
            logEvent('WARN', 'simkl.watchlist.cache_clear_failed', {
                collection: target.collection,
                message: cleanString(error && error.message, 180)
            });
        }

        invalidateSimklWatchlistSync(target.collection);
    }


function removeSimklPlanToWatchFromLampa(target) {
        var cached = findCachedSimklEntry(target);
        var cachedMedia = cached && simklFavoriteMedia(cached.entry);
        var matchIds = copySimklIds(target.item && target.item.ids || {});
        if (cachedMedia && isObject(cachedMedia.ids)) {
            Object.keys(cachedMedia.ids).forEach(function (key) {
                if (matchIds[key] === undefined || matchIds[key] === null || matchIds[key] === '') {
                    matchIds[key] = cachedMedia.ids[key];
                }
            });
        }

        var cards = favoriteCards();
        var localCard = null;
        if (target.card && target.card.id !== null && typeof target.card.id !== 'undefined') {
            localCard = cards.find(function (card) {
                return card && String(card.id) === String(target.card.id);
            }) || null;
        }
        if (!localCard) {
            var mediaForMatch = {};
            Object.keys(target.item || {}).forEach(function (key) { mediaForMatch[key] = target.item[key]; });
            mediaForMatch.ids = matchIds;
            localCard = findSimklFavoriteCard(mediaForMatch, target.collection, cards);
        }

        if (localCard) {
            try {
                favoriteMutation('remove', localCard);
            }
            catch (error) {
                logEvent('WARN', 'favorites.plan_to_watch_lampa_remove_failed', {
                    collection: target.collection,
                    ids: matchIds,
                    lampa_id: localCard.id,
                    message: cleanString(error && error.message || error, 180)
                });
                return { removed: false, error: error };
            }
        }

        try {
            var state = simklFavoritesState();
            Object.keys(state.links).forEach(function (key) {
                var link = state.links[key];
                if (!link || (link.collection && link.collection !== target.collection)) return;

                var sameCard = localCard && localCard.id !== null &&
                    typeof localCard.id !== 'undefined' &&
                    String(link.lampa_id) === String(localCard.id);
                var sameIds = simklIdsMatch(link.ids || {}, matchIds, link.collection || target.collection, target.collection);
                if (sameCard || sameIds) delete state.links[key];
            });

            // This is a paired deletion, not a local hide. A later re-addition in
            // Simkl Plan to Watch is allowed to create a fresh Lampa card.
            clearSimklFavoriteSuppression(state, matchIds, target.collection);
            saveSimklFavoritesState(state);
        }
        catch (error) {
            logEvent('WARN', 'favorites.plan_to_watch_link_cleanup_failed', {
                collection: target.collection,
                ids: matchIds,
                message: cleanString(error && error.message || error, 180)
            });
        }

        logEvent('INFO', 'favorites.plan_to_watch_removed_from_lampa', {
            collection: target.collection,
            ids: matchIds,
            lampa_id: localCard ? localCard.id : null,
            removed: Boolean(localCard)
        });

        return { removed: Boolean(localCard) };
    }


    function removeSimklWatchlistItem(target, onStatusChanged) {
        var payload = {};
        payload[target.collection] = [target.item];

        logEvent('INFO', 'simkl.watchlist.remove_started', {
            collection: target.collection,
            ids: target.item.ids
        });

        simklApi.request('POST', '/sync/history/remove', payload).then(function (result) {
            logEvent('INFO', 'simkl.watchlist.remove_succeeded', {
                collection: target.collection,
                result: pick(result, ['deleted', 'removed', 'not_found'])
            });

            var localRemoval = removeSimklPlanToWatchFromLampa(target);
            clearSimklWatchlistCache(target);
            if (typeof onStatusChanged === 'function') onStatusChanged(null);

            var notification = tr('remove_succeeded');
            if (localRemoval.error) {
                notification += tr('remove_lampa_failed') +
                    cleanString(localRemoval.error && localRemoval.error.message || localRemoval.error, 180);
            }
            else if (localRemoval.removed) {
                notification += tr('remove_lampa_succeeded');
            }
            notify(notification);
        }).catch(function (error) {
            logEvent('WARN', 'simkl.watchlist.remove_failed', {
                collection: target.collection,
                http_status: error.status || 0,
                api_code: error.apiCode || '',
                message: cleanString(error && error.message, 180),
                error: errorDetails(error)
            });
            notify(tr('remove_failed') + cleanString(error && error.message, 180));
        });
    }


function confirmRemoveSimklWatchlistItem(target, onStatusChanged) {
        if (!Lampa.Modal || typeof Lampa.Modal.open !== 'function') {
            notify(tr('remove_confirmation_unavailable'));
            return;
        }

        var content = $('<div style="line-height:1.5; padding:0.5em 0.2em;"></div>')
            .text(tr('remove_confirm_description'));

        try {
            Lampa.Modal.open({
                title: tr('remove_confirm_title'),
                html: content,
                size: 'medium',
                mask: true,
                buttons: [
                    {
                        name: tr('remove_cancel'),
                        onSelect: function () {
                            if (typeof Lampa.Modal.close === 'function') Lampa.Modal.close();
                        }
                    },
                    {
                        name: tr('remove_confirm_action'),
                        onSelect: function () {
                            if (typeof Lampa.Modal.close === 'function') Lampa.Modal.close();
                            removeSimklWatchlistItem(target, onStatusChanged);
                        }
                    }
                ]
            });
        }
        catch (error) {
            logEvent('WARN', 'simkl.watchlist.remove_confirmation_failed', {
                message: cleanString(error && error.message, 180)
            });
            notify(tr('remove_confirmation_unavailable'));
        }
    }


function setSimklWatchlistStatus(card, status, onUpdated, resolvedTarget) {
        var target;

        try {
            target = resolvedTarget || simklWatchlistTarget(card);
        }
        catch (error) {
            notify(error.message);
            return;
        }

        if (!getMainApi() || !simklApi.isConnected()) {
            notify(tr('connect_first'));
            return;
        }

        if (target.isMovie && (status === 'watching' || status === 'hold')) {
            notify(tr('movie_status_unsupported'));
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
            var plannedLaterResult = null;
            var removedFromLater = false;
            if (status === 'plantowatch') {
                plannedLaterResult = addSimklPlanToWatchToLampa(target, result);
            }
            else {
                // Watch Later mirrors Plan to Watch only. Any other Simkl status
                // must remove the linked card from Lampa without deleting Simkl data.
                var localRemoval = removeSimklPlanToWatchFromLampa(target);
                removedFromLater = localRemoval.removed;
                if (localRemoval.error) {
                    logEvent('WARN', 'favorites.status_change_lampa_remove_failed', {
                        collection: target.collection,
                        ids: target.item.ids,
                        message: cleanString(localRemoval.error && localRemoval.error.message || localRemoval.error, 180)
                    });
                }
            }
            var labels = { watching: tr('status_watching'), plantowatch: tr('status_planned'), completed: tr('status_completed'), hold: tr('status_on_hold'), dropped: tr('status_dropped') };
            var cache = simklWatchlistCache();
            var snapshotKey = simklWatchlistSnapshotKey(target.collection);
            delete cache[target.collection];
            delete cache[snapshotKey];
            Lampa.Storage.set(SIMKL_WATCHLIST_CACHE_KEY, cache);
            invalidateSimklWatchlistSync(target.collection);
            if (typeof onUpdated === 'function') onUpdated(status);
            var notification = tr('status_changed') + (labels[status] || status) + '.';
            if (plannedLaterResult) {
                if (plannedLaterResult.error) {
                    notification += ' ' + tr('status_planned_lampa_add_failed') +
                        cleanString(plannedLaterResult.error && plannedLaterResult.error.message || plannedLaterResult.error, 180);
                }
                else {
                    notification += ' ' + tr(plannedLaterResult.added
                        ? 'status_planned_lampa_added'
                        : 'status_planned_lampa_exists');
                }
            }
            else if (removedFromLater) {
                notification += ' ' + tr('status_planned_lampa_removed');
            }
            notify(notification);
        }).catch(function (error) {
            logEvent('WARN', 'simkl.watchlist.update_failed', {
                status: status,
                collection: target.collection,
                http_status: error.status || 0,
                api_code: error.apiCode || '',
                message: cleanString(error && error.message, 180),
                error: errorDetails(error)
            });
            notify(tr('status_update_failed') + cleanString(error && error.message, 180));
        });
    }


function showSimklWatchlistMenu(card, onStatusChanged, allowRebasedIdentity) {
        var target;
        try {
            target = simklWatchlistTarget(card, allowRebasedIdentity === true);
        }
        catch (error) {
            notify(error.message);
            return;
        }

        if (!simklApi.isConnected()) {
            notify(tr('connect_first'));
            return;
        }

        notify(tr('status_loading'));
        simklWatchlistSyncCached(target).then(function (items) {
            var current = simklStatusFromItems(items, target);
            if (typeof onStatusChanged === 'function') onStatusChanged(current);

            var statuses = [
                { title: tr('status_watching'), status: 'watching' },
                { title: tr('status_planned'), status: 'plantowatch' },
                { title: tr('status_completed'), status: 'completed' },
                { title: tr('status_on_hold'), status: 'hold' },
                { title: tr('status_dropped'), status: 'dropped' }
            ];

            if (target.isMovie) {
                statuses = statuses.filter(function (entry) {
                    return entry.status !== 'watching' && entry.status !== 'hold';
                });
            }

            var itemsMenu = statuses.map(function (entry) {
                var selected = current === entry.status;
                return {
                    template: 'selectbox_icon',
                    icon: simklStatusIcon(entry.status),
                    title: entry.title,
                    subtitle: selected ? tr('current_status') : '',
                    selected: selected,
                    onSelect: function () {
                        if (selected) {
                            notify(tr('status_already_set'));
                            return;
                        }
                        setSimklWatchlistStatus(card, entry.status, onStatusChanged, target);
                    }
                };
            });

            if (current) {
                itemsMenu.push({
                    template: 'selectbox_icon',
                    icon: simklStatusIcon('remove'),
                    title: tr('remove_from_simkl'),
                    subtitle: '',
                    selected: false,
                    onSelect: function () {
                        confirmRemoveSimklWatchlistItem(target, onStatusChanged);
                    }
                });
            }

            Lampa.Select.show({
                title: tr('status_menu'),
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
            notify(tr('status_read_failed') + cleanString(error && error.message, 180));
        });
    }




    function simklFavoritesState() {
        var accountId = currentSimklAccountId();
        if (!accountId) throw new Error(tr('favorites_sync_account_unavailable'));

        var state = Lampa.Storage.get(SIMKL_FAVORITES_SYNC_KEY, {});
        if (!isObject(state) || String(state.account_id || '') !== accountId) {
            state = {
                account_id: accountId,
                links: {},
                suppressed: [],
                initial_sync_completed_at: ''
            };
            logEvent('INFO', 'favorites.account_state_initialized', {
                account_id: accountId
            });
        }

        if (!isObject(state.links)) state.links = {};
        if (!Array.isArray(state.suppressed)) state.suppressed = [];
        if (typeof state.initial_sync_completed_at !== 'string') state.initial_sync_completed_at = '';
        return state;
    }


    function saveSimklFavoritesState(state) {
        try {
            Lampa.Storage.set(SIMKL_FAVORITES_SYNC_KEY, state);
            return true;
        }
        catch (error) {
            logEvent('WARN', 'favorites.state_save_failed', {
                message: cleanString(error && error.message, 180)
            });
            return false;
        }
    }


    function simklFavoriteMedia(entry) {
        return entry && (entry.movie || entry.show || entry.anime) || null;
    }


    function simklFavoriteKey(collection, entry) {
        var id = simklItemKey(entry);
        return id ? collection + ':' + id : '';
    }


    function copySimklIds(ids) {
        var result = {};
        if (!isObject(ids)) return result;
        Object.keys(ids).forEach(function (key) {
            var value = ids[key];
            if (value !== null && typeof value !== 'undefined' && value !== '') result[key] = value;
        });
        if (!result.simkl && simklCanonicalId(ids)) result.simkl = ids.simkl_id || ids.simkl;
        return result;
    }


    function favoriteCards() {
        if (!Lampa.Favorite || typeof Lampa.Favorite.get !== 'function') return [];
        try {
            var cards = Lampa.Favorite.get({ type: 'wath' });
            return Array.isArray(cards) ? cards : [];
        }
        catch (error) {
            logEvent('WARN', 'favorites.local_list_read_failed', {
                message: cleanString(error && error.message, 180)
            });
            return [];
        }
    }


    function favoriteCardDiagnostic(card) {
        if (!isObject(card)) {
            return {
                lampa_id: null,
                title: '',
                media_type: '',
                source: '',
                ids: {},
                has_supported_external_ids: false
            };
        }

        var ids = cardIds(card);
        var diagnostic = {
            lampa_id: typeof card.id === 'undefined' || card.id === null ? null : card.id,
            title: cleanString(card.title || card.name || card.original_title || card.original_name || '', 180),
            year: mediaYear(card) || undefined,
            media_type: cleanString(card.media_type || '', 80),
            type: cleanString(card.type || '', 80),
            source: cleanString(card.source || '', 80),
            ids: ids,
            has_supported_external_ids: Object.keys(ids).length > 0
        };

        if (card.original_title) diagnostic.original_title = cleanString(card.original_title, 180);
        if (card.original_name) diagnostic.original_name = cleanString(card.original_name, 180);
        if (card.release_date) diagnostic.release_date = cleanString(card.release_date, 40);
        if (card.first_air_date) diagnostic.first_air_date = cleanString(card.first_air_date, 40);
        return diagnostic;
    }


    function simklFavoriteCardTypeMatches(card, collection, media) {
        var hasTvFields = Boolean(card && (
            card.original_name || card.name || card.first_air_date || card.number_of_seasons
        ));
        var hasMovieFields = Boolean(card && (
            card.original_title || card.title || card.release_date
        )) && !hasTvFields;

        // Simkl's Anime collection includes both movies and TV series. Lampa/CUB
        // represents them in its Movie/TV namespaces, so don't reject either
        // representation before checking external IDs or exact title/year.
        if (collection === 'anime') return true;

        var expectedMovie = collection === 'movies';

        if (expectedMovie && hasTvFields) return false;
        if (!expectedMovie && hasMovieFields) return false;
        return true;
    }


    function findSimklFavoriteCard(media, collection, cards) {
        var source = Array.isArray(cards) ? cards : favoriteCards();
        for (var i = 0; i < source.length; i++) {
            var card = source[i];
            if (!isObject(card)) continue;
            if (!simklFavoriteCardTypeMatches(card, collection, media)) continue;
            if (simklIdsMatch(media && media.ids || {}, cardIds(card), collection, simklCardCollection(card, collection))) {
                var existingIds = cardIds(card);
                var sharedIds = Object.keys(media && media.ids || {}).filter(function (key) {
                    return existingIds[key] !== null && typeof existingIds[key] !== 'undefined' &&
                        String(existingIds[key]) === String(media.ids[key]);
                });
                var hasNonTmdbId = sharedIds.some(function (key) { return key !== 'tmdb'; });
                if (hasNonTmdbId || favoriteTitleAndYearMatch(media, card)) return card;
            }

            var cardYear = mediaYear(card);
            var mediaYearValue = parseInteger(media && media.year);
            if (!cardYear || !mediaYearValue || cardYear !== mediaYearValue) continue;
            var cardTitles = [card.original_title, card.original_name, card.title, card.name]
                .map(normalizeSimklMatchTitle).filter(Boolean);
            var simklTitles = [media && media.title, media && media.name, media && media.original_title, media && media.original_name]
                .map(normalizeSimklMatchTitle).filter(Boolean);
            if (simklTitles.some(function (title) { return cardTitles.indexOf(title) >= 0; })) return card;
        }
        return null;
    }


    function saveSimklFavoriteLocalLink(state, key, match, target) {
        if (!key || !target || !target.card || target.card.id === null ||
            typeof target.card.id === 'undefined') return;
        var existing = state.links[key];
        var linkedCard = null;
        if (existing && existing.lampa_id !== null && typeof existing.lampa_id !== 'undefined') {
            linkedCard = favoriteCards().find(function (card) {
                return card && String(card.id) === String(existing.lampa_id);
            }) || null;
        }
        var simklIds = match && match.media && match.media.ids || {};
        var existingHasIdMatch = Boolean(linkedCard && simklIdsMatch(simklIds, cardIds(linkedCard), match.collection, simklCardCollection(linkedCard, match.collection)));
        var targetHasIdMatch = simklIdsMatch(simklIds, target.item && target.item.ids || {}, match.collection, target.collection);
        if (existing && (existingHasIdMatch || !targetHasIdMatch)) return;
        state.links[key] = {
            collection: match.collection,
            ids: copySimklIds(simklIds),
            title_keys: favoriteTitleKeysForLink(match.media, target.card),
            year: mediaYear(match.media) || mediaYear(target.card) || null,
            lampa_collection: lampaFavoriteCollection(target.card),
            lampa_id: target.card.id,
            imported: false
        };
    }


    function findSimklFavoriteCardByLink(link, cards, expectedMedia) {
        if (!isObject(link)) return null;
        var source = Array.isArray(cards) ? cards : favoriteCards();
        var linkedId = String(link.lampa_id === null || typeof link.lampa_id === 'undefined' ? '' : link.lampa_id);
        if (!linkedId) return null;
        var linkedCollection = String(link.lampa_collection || '');
        var exact = source.filter(function (card) {
            if (!card || String(card.id) !== linkedId) return false;
            var localCollection = lampaFavoriteCollection(card);
            return !linkedCollection || !localCollection || linkedCollection === localCollection;
        });
        // Reverse removal is allowed only for the persisted local identity. A
        // same-ID card in another Movie/TV namespace must never be selected.
        if (linkedCollection && source.some(function (card) {
            return card && String(card.id) === linkedId && lampaFavoriteCollection(card) &&
                lampaFavoriteCollection(card) !== linkedCollection;
        })) {
            exact = exact.filter(function (card) {
                return lampaFavoriteCollection(card) === linkedCollection;
            });
        }
        if (!linkedCollection) {
            exact = exact.filter(function (card) {
                return simklFavoriteLinkMatchesCard(card, link, expectedMedia, false);
            });
        }
        return exact.length === 1 ? exact[0] : null;
    }



    function addSimklFavoriteSuppression(state, collection, ids, active) {
        var normalizedIds = copySimklIds(ids);
        if (!Object.keys(normalizedIds).length) return;

        state.suppressed = state.suppressed.filter(function (record) {
            return !simklIdsMatch(record && record.ids || {}, normalizedIds, record && record.collection, collection);
        });
        state.suppressed.push({
            collection: collection || '',
            ids: normalizedIds,
            active: Boolean(active)
        });
    }


    function isSimklFavoriteSuppressed(state, media, collection) {
        return state.suppressed.some(function (record) {
            return simklIdsMatch(record && record.ids || {}, media && media.ids || {}, record && record.collection, collection);
        });
    }


    function clearSimklFavoriteSuppression(state, ids, collection) {
        state.suppressed = state.suppressed.filter(function (record) {
            return !simklIdsMatch(record && record.ids || {}, ids || {}, record && record.collection, collection);
        });
    }


    function findCachedSimklEntry(target) {
        var cache = simklWatchlistCache();
        var collections = ['shows', 'movies', 'anime'];
        for (var i = 0; i < collections.length; i++) {
            var collection = collections[i];
            var items = cache[collection];
            for (var j = 0; Array.isArray(items) && j < items.length; j++) {
                if (simklWatchlistEntryMatches(items[j], target)) {
                    return { collection: collection, entry: items[j] };
                }
            }
        }
        return null;
    }


    function tmdbGet(method) {
        return new Promise(function (resolve, reject) {
            var tmdb = Lampa.Api && Lampa.Api.sources && Lampa.Api.sources.tmdb;
            if (!tmdb || typeof tmdb.get !== 'function') {
                reject(new Error('Lampa TMDB API is unavailable.'));
                return;
            }

            try {
                tmdb.get(method, {}, function (data) {
                    if (isObject(data)) resolve(data);
                    else reject(new Error('TMDB returned an incomplete response.'));
                }, function () {
                    reject(new Error('TMDB lookup failed.'));
                }, { life: 10080 });
            }
            catch (error) {
                reject(error);
            }
        });
    }


    function tmdbFindResult(data, expectedMovie, year) {
        if (!isObject(data)) return null;
        var results = expectedMovie ? data.movie_results : data.tv_results;
        if (!Array.isArray(results) || !results.length) return null;

        if (year) {
            var sameYear = results.filter(function (item) {
                var date = String(item.release_date || item.first_air_date || '');
                return date.slice(0, 4) === String(year);
            });
            if (sameYear.length === 1) return sameYear[0];
            if (sameYear.length > 1) return null;
        }

        return results.length === 1 ? results[0] : null;
    }


    function simklExternalIdMatchesCard(ids, card) {
        if (!isObject(ids) || !isObject(card)) return false;
        var expectedImdb = cleanString(ids.imdb || '', 40).toLowerCase();
        var actualImdb = cleanString(card.imdb_id ||
            card.external_ids && card.external_ids.imdb_id ||
            card.ids && card.ids.imdb || '', 40).toLowerCase();
        if (expectedImdb && actualImdb && expectedImdb === actualImdb) return true;

        var expectedTvdb = cleanString(ids.tvdb || '', 40).toLowerCase();
        var actualTvdb = cleanString(card.tvdb_id ||
            card.external_ids && card.external_ids.tvdb_id ||
            card.ids && card.ids.tvdb || '', 40).toLowerCase();
        return Boolean(expectedTvdb && actualTvdb && expectedTvdb === actualTvdb);
    }


    function resolveSimklFavoriteCard(planItem) {
        var media = simklFavoriteMedia(planItem.entry);
        var ids = media && media.ids || {};
        if (!media || !isObject(ids)) return Promise.reject(new Error('Simkl media identifiers are missing.'));

        var collection = planItem.collection;
        var expectedMovie = collection === 'movies' ||
            (collection === 'anime' && (media.anime_type || planItem.entry.anime_type) === 'movie');
        var method = expectedMovie ? 'movie' : 'tv';
        var year = media.year || planItem.entry.year || 0;
        var tmdbId = ids.tmdb || ids.tmdb_id;
        var externalId = ids.imdb || ids.tvdb;
        var externalSource = ids.imdb ? 'imdb_id' : 'tvdb_id';

        function identityMismatch(card, id, resolutionSource, resolvedMethod) {
            var expectedTitle = cleanString(media.title || media.name ||
                media.original_title || media.original_name || '', 180);
            var actualTitle = cleanString(card && (card.title || card.name ||
                card.original_title || card.original_name || ''), 180);
            var expectedYear = mediaYear(media) || parseInteger(year) || null;
            var actualYear = mediaYear(card) || null;
            var details = {
                collection: collection,
                simkl_id: simklItemKey(planItem.entry),
                tmdb_id: id,
                tmdb_endpoint: resolvedMethod || method,
                resolution_source: resolutionSource,
                expected: {
                    title: expectedTitle,
                    original_title: cleanString(media.original_title || media.original_name || '', 180),
                    year: expectedYear,
                    ids: copySimklIds(ids)
                },
                resolved: favoriteCardDiagnostics(card)
            };
            var error = new Error('TMDB ID ' + id + ' resolved to "' + actualTitle +
                '" (' + (actualYear || 'year unknown') + '), not Simkl title "' +
                expectedTitle + '" (' + (expectedYear || 'year unknown') +
                '). Refusing to add an unrelated card.');
            error.code = 'SIMKL_TMDB_IDENTITY_MISMATCH';
            error.identity_mismatch = details;
            return error;
        }

        function loadDetails(id, resolutionSource, resolvedMethod) {
            var endpoint = resolvedMethod || method;
            return tmdbGet(endpoint + '/' + encodeURIComponent(String(id))).then(function (card) {
                if (!card.id) throw new Error('TMDB returned an incomplete media card.');

                var externalIdMatch = simklExternalIdMatchesCard(ids, card);
                var titleAndYearMatch = favoriteTitleAndYearMatch(media, card);
                if (!externalIdMatch && !titleAndYearMatch) {
                    throw identityMismatch(card, id, resolutionSource, endpoint);
                }

                card.media_type = collection === 'anime' ? 'anime' : endpoint;
                card.ids = copySimklIds(card.ids);
                Object.keys(ids).forEach(function (key) {
                    card.ids[key] = ids[key];
                });
                return {
                    card: card,
                    external_id_match: externalIdMatch,
                    endpoint: endpoint
                };
            });
        }

        function selectResolvedCandidates(candidates, resolutionSource) {
            if (!Array.isArray(candidates) || !candidates.length) {
                return Promise.reject(new Error('TMDB could not resolve the external identifier unambiguously.'));
            }

            return Promise.all(candidates.map(function (candidate) {
                return loadDetails(candidate.id, resolutionSource, candidate.method).then(function (result) {
                    return result;
                }, function (error) {
                    return { error: error, endpoint: candidate.method };
                });
            })).then(function (results) {
                var matches = results.filter(function (result) { return result && result.card; });
                var externalMatches = matches.filter(function (result) { return result.external_id_match; });

                if (externalMatches.length === 1) return externalMatches[0].card;
                if (matches.length === 1) return matches[0].card;
                if (externalMatches.length > 1 || matches.length > 1) {
                    throw new Error('TMDB resolved multiple matching media cards; refusing an ambiguous import.');
                }

                var identityErrors = results.filter(function (result) {
                    return result && result.error && result.error.code === 'SIMKL_TMDB_IDENTITY_MISMATCH';
                });
                if (identityErrors.length) {
                    var preferred = identityErrors.find(function (result) {
                        return result.endpoint === 'movie';
                    }) || identityErrors[0];
                    throw preferred.error;
                }
                throw new Error('TMDB could not resolve the external identifier unambiguously.');
            });
        }

        function resolveByExternalId() {
            if (!externalId) {
                return Promise.reject(new Error('No TMDB, IMDb or TVDB identifier is available.'));
            }
            return tmdbGet('find/' + encodeURIComponent(String(externalId)) +
                '?external_source=' + externalSource).then(function (data) {
                var methods = collection === 'anime' ? ['movie', 'tv'] : [method];
                var candidates = [];
                methods.forEach(function (candidateMethod) {
                    var results = data && data[candidateMethod + '_results'];
                    if (!Array.isArray(results) || !results.length) return;
                    var selected = results;
                    if (year) {
                        var sameYear = results.filter(function (item) {
                            var date = String(item.release_date || item.first_air_date || '');
                            return date.slice(0, 4) === String(year);
                        });
                        if (sameYear.length) selected = sameYear;
                    }
                    selected.forEach(function (item) {
                        if (item && item.id) candidates.push({ id: item.id, method: candidateMethod });
                    });
                });
                return selectResolvedCandidates(candidates, 'external_id');
            });
        }

        if (tmdbId) {
            var methods = collection === 'anime' ? ['movie', 'tv'] : [method];
            var candidates = methods.map(function (candidateMethod) {
                return { id: tmdbId, method: candidateMethod };
            });
            return selectResolvedCandidates(candidates, 'tmdb_id').catch(function (error) {
                if (!error || error.code !== 'SIMKL_TMDB_IDENTITY_MISMATCH') throw error;
                if (!externalId) {
                    logEvent('WARN', 'favorites.remote_plan_to_watch_identity_mismatch',
                        error.identity_mismatch || {});
                    throw error;
                }
                logEvent('WARN', 'favorites.remote_plan_to_watch_tmdb_id_mismatch',
                    error.identity_mismatch || {});
                return resolveByExternalId().catch(function (fallbackError) {
                    if (fallbackError && fallbackError.code === 'SIMKL_TMDB_IDENTITY_MISMATCH') {
                        logEvent('WARN', 'favorites.remote_plan_to_watch_identity_mismatch',
                            fallbackError.identity_mismatch || {});
                    }
                    throw fallbackError;
                });
            });
        }

        return resolveByExternalId().catch(function (error) {
            if (error && error.code === 'SIMKL_TMDB_IDENTITY_MISMATCH') {
                logEvent('WARN', 'favorites.remote_plan_to_watch_identity_mismatch',
                    error.identity_mismatch || {});
            }
            throw error;
        });
    }

    function favoriteMutation(method, card) {
        if (!Lampa.Favorite || typeof Lampa.Favorite[method] !== 'function') {
            throw new Error('Lampa Favorite.' + method + ' is unavailable.');
        }

        favoriteMutationDepth++;
        try {
            Lampa.Favorite[method]('wath', card);
        }
        finally {
            favoriteMutationDepth--;
        }
    }


    function favoriteTitleAliases(value) {
        if (!isObject(value)) return [];
        return [value.title, value.name, value.original_title, value.original_name]
            .map(normalizeSimklMatchTitle)
            .filter(Boolean);
    }


    function favoriteTitleKeysForLink(media, card) {
        var keys = favoriteTitleAliases(media).concat(favoriteTitleAliases(card));
        return keys.filter(function (key, index) {
            return key && keys.indexOf(key) === index;
        });
    }


    function favoriteTitlesMatch(left, right) {
        var leftTitles = favoriteTitleAliases(left);
        var rightTitles = favoriteTitleAliases(right);
        return leftTitles.some(function (title) {
            return rightTitles.indexOf(title) >= 0;
        });
    }


    function favoriteTitlesMatchKeys(card, titleKeys) {
        var aliases = favoriteTitleAliases(card);
        return Array.isArray(titleKeys) && titleKeys.some(function (key) {
            return Boolean(key && aliases.indexOf(String(key)) >= 0);
        });
    }


    function favoriteTitleAndYearMatch(left, right) {
        if (!favoriteTitlesMatch(left, right)) return false;
        var leftYear = mediaYear(left);
        var rightYear = mediaYear(right);
        return !(leftYear && rightYear && leftYear !== rightYear);
    }


    function favoriteMutationIsApplied(pending) {
        var cards = favoriteCards();
        var expectedCollection = lampaFavoriteCollection(pending.card);
        var matching = cards.find(function (item) {
            return item && String(item.id) === pending.cardId &&
                lampaFavoriteCollection(item, expectedCollection) === expectedCollection &&
                favoriteTitleAndYearMatch(pending.card, item);
        }) || null;
        if (pending.method !== 'add') return !matching;
        if (!matching || findFavoriteCardIdCollision(pending.card, cards)) return false;

        // CUB's changelog action="update" only moves a bookmark; it does not
        // replace card.data. Do not confirm an add/replace until the poster and
        // other persisted identity fields match the requested card payload.
        ['poster_path', 'backdrop_path', 'imdb_id'].forEach(function (field) {
            var expected = cleanString(pending.card && pending.card[field] || '', 240);
            if (expected && cleanString(matching[field] || '', 240) !== expected) matching = null;
        });
        return Boolean(matching);
    }


    function findFavoriteCardIdCollision(expectedCard, cards) {
        if (!expectedCard || expectedCard.id === null || typeof expectedCard.id === 'undefined') return null;
        var source = Array.isArray(cards) ? cards : favoriteCards();
        var expectedCollection = lampaFavoriteCollection(expectedCard);
        for (var i = 0; i < source.length; i++) {
            var candidate = source[i];
            if (!candidate || String(candidate.id) !== String(expectedCard.id)) continue;
            if (lampaFavoriteCollection(candidate, expectedCollection) !== expectedCollection ||
                !favoriteTitleAndYearMatch(expectedCard, candidate)) return candidate;
        }
        return null;
    }


    function remoteCollisionCardTitle(card) {
        var title = cleanString(card && (card.title || card.name || card.original_title || card.original_name || ''), 180);
        var year = mediaYear(card);
        return title + (year ? ' (' + year + ')' : '');
    }


    function queueRemoteFavoriteIdCollisionDialog(expectedCard, existingCard) {
        var result = remoteCollisionDialogQueue.then(function () {
            return showRemoteFavoriteIdCollisionDialog(expectedCard, existingCard);
        });
        remoteCollisionDialogQueue = result.then(function () {}, function () {});
        return result;
    }


    function showRemoteFavoriteIdCollisionDialog(expectedCard, existingCard) {
        if (!Lampa.Modal || typeof Lampa.Modal.open !== 'function') return Promise.resolve('later');

        return new Promise(function (resolve) {
            var settled = false;
            var returnController = currentControllerName() || 'content';
            var html = '<div class="lampa-simkl-id-conflict" style="line-height:1.45;padding:4px 2px;">';
            html += '<p>' + escapeHtml(tr('remote_id_collision_description')) + '</p>';
            html += '<p><strong>' + escapeHtml(tr('remote_id_collision_existing')) + ':</strong><br>' +
                escapeHtml(remoteCollisionCardTitle(existingCard)) + '</p>';
            html += '<p><strong>' + escapeHtml(tr('remote_id_collision_target')) + ':</strong><br>' +
                escapeHtml(remoteCollisionCardTitle(expectedCard)) + '</p></div>';

            function finish(choice) {
                if (settled) return;
                settled = true;
                closeModalAndRestoreController(returnController);
                resolve(choice);
            }

            try {
                Lampa.Modal.open({
                    title: tr('remote_id_collision_title'),
                    html: $(html),
                    size: 'medium',
                    mask: true,
                    buttons_position: 'outside',
                    buttons: [{
                        name: tr('remote_id_collision_replace'),
                        onSelect: function () { finish('replace'); }
                    }, {
                        name: tr('remote_id_collision_keep'),
                        onSelect: function () { finish('keep'); }
                    }, {
                        name: tr('remote_id_collision_later'),
                        onSelect: function () { finish('later'); }
                    }],
                    onBack: function () { finish('later'); }
                });
                logEvent('WARN', 'favorites.remote_plan_to_watch_collision_dialog_opened', {
                    target: favoriteCardDiagnostics(expectedCard),
                    existing: favoriteCardDiagnostics(existingCard)
                });
            }
            catch (error) {
                logEvent('WARN', 'favorites.remote_plan_to_watch_collision_dialog_failed', errorDetails(error));
                finish('later');
            }
        });
    }


    function replaceFavoriteCardConfirmed(existingCard, replacementCard) {
        return favoriteMutationConfirmed('remove', existingCard).then(function () {
            return favoriteMutationConfirmed('add', replacementCard).catch(function (addError) {
                return favoriteMutationConfirmed('remove', replacementCard).catch(function () {})
                    .then(function () {
                        return favoriteMutationConfirmed('add', existingCard);
                    }).then(function () {
                        var restoredError = new Error('Replacement failed; the previous Lampa card was restored: ' +
                            cleanString(addError && addError.message || addError, 220));
                        restoredError.replacementRestored = true;
                        throw restoredError;
                    }, function (restoreError) {
                        var rollbackError = new Error('Replacement failed and the previous Lampa card could not be restored. Replacement: ' +
                            cleanString(addError && addError.message || addError, 180) + '; restore: ' +
                            cleanString(restoreError && restoreError.message || restoreError, 180));
                        rollbackError.rollbackFailed = true;
                        throw rollbackError;
                    });
            });
        });
    }


    function finishPendingFavoriteMutation(pending, error) {
        if (!pending || pending.completed) return;
        pending.completed = true;
        if (pending.timer !== null) clearTimeout(pending.timer);
        pendingFavoriteMutations = pendingFavoriteMutations.filter(function (item) {
            return item !== pending;
        });
        if (error) pending.reject(error);
        else pending.resolve({ confirmed: true, method: pending.method, card_id: pending.cardId });
    }


    function cubBookmarkWriteNeedsFullRefresh(pending) {
        var result = lastCubBookmarkApiResult;
        return Boolean(result && result.secuses === true && result.write === 'update' &&
            String(result.card_id) === String(pending && pending.cardId) &&
            result.type === 'wath' && Number(result.received_at || 0) >= Number(pending && pending.started_at || 0));
    }


    function forceCubBookmarksFullRefresh(pending) {
        return new Promise(function (resolve, reject) {
            var account = Lampa.Account;
            var indexedDB = window.indexedDB || window.webkitIndexedDB || window.mozIndexedDB;
            var databaseName = 'lampa_cache';
            var storeName = 'other';
            var trackerKey = 'account_bookmarks_sync';
            var profile = account && account.Permit && account.Permit.account &&
                account.Permit.account.profile;
            var profileId = profile && profile.id || null;

            if (!indexedDB || typeof indexedDB.open !== 'function') {
                reject(new Error('IndexedDB is unavailable; cannot force the CUB bookmarks dump.'));
                return;
            }
            if (!account || !account.Bookmarks || typeof account.Bookmarks.update !== 'function') {
                reject(new Error('Lampa Account.Bookmarks.update is unavailable.'));
                return;
            }

            var openRequest;
            try {
                openRequest = indexedDB.open(databaseName);
            }
            catch (error) {
                reject(error);
                return;
            }
            var settled = false;
            function fail(error) {
                if (settled) return;
                settled = true;
                reject(error instanceof Error ? error : new Error(String(error || 'CUB bookmarks cache access failed.')));
            }

            openRequest.onupgradeneeded = function (event) {
                try {
                    if (event && event.target && event.target.transaction) {
                        event.target.transaction.abort();
                    }
                }
                catch (error) {}
                fail(new Error('Lampa cache database does not exist; refusing to create a new cache database.'));
            };
            openRequest.onerror = function () {
                fail(openRequest.error || new Error('Could not open Lampa cache database.'));
            };
            openRequest.onsuccess = function () {
                var db = openRequest.result;
                if (!db || !db.objectStoreNames || !db.objectStoreNames.contains(storeName)) {
                    if (db && typeof db.close === 'function') db.close();
                    fail(new Error('Lampa cache database has no expected bookmarks store.'));
                    return;
                }

                var transaction;
                try {
                    transaction = db.transaction([storeName], 'readwrite');
                }
                catch (error) {
                    if (typeof db.close === 'function') db.close();
                    fail(error);
                    return;
                }

                var previousTime = null;
                var trackerFound = false;
                var store = transaction.objectStore(storeName);
                var getRequest = store.get(trackerKey);
                getRequest.onerror = function () {
                    fail(getRequest.error || new Error('Could not read the CUB bookmarks tracker.'));
                };
                getRequest.onsuccess = function () {
                    var row = getRequest.result;
                    var trackerRow;
                    if (row && isObject(row.value)) {
                        trackerFound = true;
                        previousTime = Number(row.value.time) || 0;
                        trackerRow = row;
                        trackerRow.value.time = 0;
                        trackerRow.time = Date.now();
                    }
                    else {
                        // No persisted tracker means Lampa may still hold a non-zero
                        // in-memory timestamp. Seed an explicit zero-time tracker so
                        // the next public Bookmarks.update() must take the dump path.
                        trackerRow = {
                            key: trackerKey,
                            value: { version: 0, time: 0 },
                            time: Date.now()
                        };
                    }
                    var putRequest = store.put(trackerRow);
                    putRequest.onerror = function () {
                        fail(putRequest.error || new Error('Could not reset the CUB bookmarks tracker time.'));
                    };
                };
                transaction.onerror = function () {
                    if (typeof db.close === 'function') db.close();
                    fail(transaction.error || new Error('CUB bookmarks tracker transaction failed.'));
                };
                transaction.onabort = function () {
                    if (typeof db.close === 'function') db.close();
                    fail(transaction.error || new Error('CUB bookmarks tracker transaction was aborted.'));
                };
                transaction.oncomplete = function () {
                    if (typeof db.close === 'function') db.close();
                    if (settled) return;

                    logEvent('WARN', 'favorites.cub_full_refresh_started', {
                        card_id: pending && pending.cardId || '',
                        profile_id: profileId,
                        tracker_found: trackerFound,
                        previous_tracker_time: previousTime,
                        reason: 'CUB reported write=update but the updated bookmark is absent from Lampa local cache'
                    });

                    try {
                        account.Bookmarks.update(function () {
                            var confirmed = favoriteMutationIsApplied(pending);
                            logEvent(confirmed ? 'INFO' : 'WARN',
                                'favorites.cub_full_refresh_completed', {
                                    card_id: pending && pending.cardId || '',
                                    profile_id: profileId,
                                    confirmed: confirmed
                                });
                            if (settled) return;
                            settled = true;
                            resolve({ confirmed: confirmed });
                        });
                    }
                    catch (error) {
                        fail(error);
                    }
                };
            };
        });
    }


    function favoriteMutationConfirmed(method, card) {
        if (!card || card.id === null || typeof card.id === 'undefined') {
            return Promise.reject(new Error('Lampa card ID is missing.'));
        }

        return new Promise(function (resolve, reject) {
            var pending = {
                method: method,
                cardId: String(card.id),
                card: card,
                resolve: resolve,
                reject: reject,
                timer: null,
                completed: false,
                started_at: Date.now()
            };

            lastCubBookmarkApiResult = null;
            pendingFavoriteMutations.push(pending);
            pending.timer = setTimeout(function () {
                if (pending.completed) return;

                var account = Lampa.Account;
                var permit = account && account.Permit;
                var bookmarks = account && account.Bookmarks;
                if (permit && permit.sync && bookmarks && typeof bookmarks.update === 'function') {
                    try {
                        bookmarks.update(function () {
                            if (favoriteMutationIsApplied(pending)) {
                                finishPendingFavoriteMutation(pending);
                                return;
                            }

                            if (cubBookmarkWriteNeedsFullRefresh(pending)) {
                                forceCubBookmarksFullRefresh(pending).then(function (result) {
                                    if (result && result.confirmed) {
                                        finishPendingFavoriteMutation(pending);
                                    }
                                    else {
                                        finishPendingFavoriteMutation(pending,
                                            new Error('CUB full bookmarks dump completed, but Lampa Watch Later still does not contain card ' + pending.cardId + '.'));
                                    }
                                }).catch(function (error) {
                                    logEvent('WARN', 'favorites.cub_full_refresh_failed', {
                                        card_id: pending.cardId,
                                        error: errorDetails(error)
                                    });
                                    finishPendingFavoriteMutation(pending,
                                        new Error('CUB reported write=update, but its full bookmarks refresh failed: ' +
                                            cleanString(error && error.message || error, 240)));
                                });
                                return;
                            }

                            finishPendingFavoriteMutation(pending,
                                new Error('Lampa Watch Later did not contain card ' + pending.cardId + ' after CUB refresh.'));
                        });
                    }
                    catch (error) {
                        finishPendingFavoriteMutation(pending, error);
                    }
                }
                else if (favoriteMutationIsApplied(pending)) {
                    finishPendingFavoriteMutation(pending);
                }
                else {
                    finishPendingFavoriteMutation(pending,
                        new Error('Lampa Watch Later did not confirm card ' + pending.cardId + '.'));
                }
            }, FAVORITE_MUTATION_CONFIRM_TIMEOUT_MS);

            try {
                favoriteMutation(method, card);
            }
            catch (error) {
                finishPendingFavoriteMutation(pending, error);
                return;
            }

            // Without CUB sync, Favorite.add/remove updates Favorite.get immediately.
            // With CUB sync enabled, the current list is stale until the queued API
            // request and Bookmarks.update complete; only state:changed may confirm it.
            var account = Lampa.Account;
            var cubSyncEnabled = Boolean(account && account.Permit && account.Permit.sync);
            if (!cubSyncEnabled && favoriteMutationIsApplied(pending)) {
                finishPendingFavoriteMutation(pending);
            }
        });
    }


    function cubPremiumDays() {
        try {
            var account = Lampa.Account;
            if (account && typeof account.hasPremium === 'function') {
                var days = Number(account.hasPremium());
                return isFinite(days) ? days : null;
            }
        }
        catch (error) {}
        return null;
    }


    function favoriteCardDiagnostics(card) {
        var account = Lampa.Account;
        var permit = account && account.Permit;
        return {
            id: card && card.id,
            title: cleanString(card && (card.title || card.name || ''), 180),
            original_title: cleanString(card && (card.original_title || card.original_name || ''), 180),
            year: mediaYear(card) || null,
            source: card && card.source || '',
            imdb_id: cleanString(card && (card.imdb_id ||
                card.external_ids && card.external_ids.imdb_id || ''), 40),
            has_release_date: Boolean(card && card.release_date),
            has_first_air_date: Boolean(card && card.first_air_date),
            has_poster_path: Boolean(card && card.poster_path),
            media_type: cleanString(card && card.media_type || '', 40),
            has_simkl_ids: Boolean(card && card.ids),
            cub_sync_enabled: permit ? Boolean(permit.sync) : null,
            cub_premium_days: cubPremiumDays()
        };
    }


    function cubBookmarkRequestContext(path, post) {
        var context = { path: String(path || '') };
        if (!post || typeof post !== 'object') return context;
        if (typeof post.type !== 'undefined') context.type = cleanString(post.type, 40);
        if (typeof post.card_id !== 'undefined') context.card_id = post.card_id;
        if (typeof post.id !== 'undefined') context.bookmark_id = post.id;
        if (typeof post.data === 'string') {
            try {
                var card = JSON.parse(post.data);
                context.title = cleanString(card.title || card.name || '', 180);
                context.source = cleanString(card.source || '', 40);
                context.release_date = cleanString(card.release_date || '', 20);
                context.first_air_date = cleanString(card.first_air_date || '', 20);
            }
            catch (error) {}
        }
        return context;
    }


    function cubBookmarkRowSummary(row) {
        if (!isObject(row)) return { row_type: typeof row };
        var card = null;
        if (isObject(row.data)) card = row.data;
        else if (typeof row.data === 'string') {
            try { card = JSON.parse(row.data); }
            catch (error) {}
        }
        return {
            action: cleanString(row.action || '', 24),
            bookmark_id: typeof row.id !== 'undefined' ? row.id :
                (typeof row.entity_id !== 'undefined' ? row.entity_id : null),
            type: cleanString(row.type || '', 40),
            card_id: typeof row.card_id !== 'undefined' ? row.card_id :
                (card && typeof card.id !== 'undefined' ? card.id : null),
            updated_at: cleanString(row.updated_at || '', 40),
            title: cleanString(card && (card.title || card.name || ''), 180),
            original_title: cleanString(card && (card.original_title || card.original_name || ''), 180),
            source: cleanString(card && card.source || '', 40),
            year: mediaYear(card) || null
        };
    }


    function cubBookmarkResponseSummary(response) {
        if (!isObject(response)) return { response_type: typeof response };
        var summary = {
            response_keys: Object.keys(response).slice(0, 20),
            flags: sanitizeDiagnosticValue(pick(response, [
                'secuses', 'success', 'limited', 'error', 'code', 'status',
                'message', 'detail', 'id', 'version', 'total', 'write'
            ]), 0, 'response_flags')
        };
        if (isObject(response.bookmark)) {
            summary.bookmark = cubBookmarkRowSummary(response.bookmark);
        }
        else if (Array.isArray(response.bookmark)) {
            summary.bookmark = {
                count: response.bookmark.length,
                entries: response.bookmark.slice(0, 10).map(cubBookmarkRowSummary)
            };
        }
        if (Array.isArray(response.changelog)) {
            summary.changelog = {
                count: response.changelog.length,
                entries: response.changelog.slice(0, 10).map(cubBookmarkRowSummary)
            };
        }
        if (typeof response.write !== 'undefined' &&
            (typeof response.write === 'boolean' || typeof response.write === 'number' ||
                typeof response.write === 'string')) {
            summary.write = response.write;
        }
        return summary;
    }


    function installCubBookmarkApiDiagnostics() {
        var account = Lampa.Account;
        if (!account) return;
        var api = account.Api;
        if (!api || typeof api.load !== 'function') {
            logEvent('WARN', 'favorites.cub_api_diagnostics_unavailable', {
                account_api_available: Boolean(api),
                load_available: Boolean(api && typeof api.load === 'function')
            });
            return;
        }
        if (api.load.__bylampaSimklWatchlistDiagnostics) return;

        var originalLoad = api.load;
        var wrappedLoad = function (path, params, post) {
            var requestPath = String(path || '');
            var isBookmarkRequest = /^bookmarks\/(add|remove)$/.test(requestPath);
            var isBookmarkRefresh = /^bookmarks\/(changelog|dump)/.test(requestPath);
            var relevant = isBookmarkRequest || isBookmarkRefresh;
            if (!relevant) return originalLoad.apply(this, arguments);

            var context = cubBookmarkRequestContext(requestPath, post);
            context.cub_sync_enabled = Boolean(account.Permit && account.Permit.sync);
            context.cub_premium_days = cubPremiumDays();

            var request;
            try {
                request = originalLoad.apply(this, arguments);
            }
            catch (error) {
                logEvent('WARN', isBookmarkRequest
                    ? 'favorites.cub_bookmark_api_rejected'
                    : 'favorites.cub_bookmarks_refresh_rejected', {
                    request: context,
                    error: errorDetails(error)
                });
                throw error;
            }

            if (!request || typeof request.then !== 'function') return request;
            return request.then(function (response) {
                if (requestPath === 'bookmarks/add') {
                    lastCubBookmarkApiResult = {
                        card_id: context.card_id,
                        type: context.type || '',
                        bookmark_id: response && response.bookmark && response.bookmark.id || null,
                        write: response && response.write || '',
                        secuses: Boolean(response && response.secuses === true),
                        received_at: Date.now()
                    };
                }
                logEvent('INFO', isBookmarkRequest
                    ? 'favorites.cub_bookmark_api_resolved'
                    : 'favorites.cub_bookmarks_refresh_resolved', {
                    request: context,
                    response: cubBookmarkResponseSummary(response)
                });
                return response;
            }, function (error) {
                if (requestPath === 'bookmarks/add') lastCubBookmarkApiResult = null;
                var details = errorDetails(error);
                details.decode_code = error && (error.decode_code || error.code) || 0;
                details.status_text = cleanString(error && error.statusText || '', 160);
                details.response_text = cleanString(sanitizeDiagnosticValue(error && error.responseText || '', 0, 'responseText'), 700);
                logEvent('WARN', isBookmarkRequest
                    ? 'favorites.cub_bookmark_api_rejected'
                    : 'favorites.cub_bookmarks_refresh_rejected', {
                    request: context,
                    error: details
                });
                throw error;
            });
        };
        wrappedLoad.__bylampaSimklWatchlistDiagnostics = true;
        wrappedLoad.__bylampaSimklWatchlistOriginal = originalLoad;
        api.load = wrappedLoad;

        logEvent('INFO', 'favorites.cub_api_diagnostics_installed', {
            cub_sync_enabled: Boolean(account.Permit && account.Permit.sync),
            cub_premium_days: cubPremiumDays()
        });
    }


    function addSimklPlanToWatchToLampa(target, response) {
        var existing = findSimklFavoriteCard(target.item, target.collection, favoriteCards());
        var localCard = existing || target.card;
        var added = !existing;

        if (added) {
            try {
                favoriteMutation('add', target.card);
            }
            catch (error) {
                logEvent('WARN', 'favorites.status_plantowatch_lampa_add_failed', {
                    collection: target.collection,
                    ids: target.item.ids,
                    message: cleanString(error && error.message || error, 180)
                });
                return { added: false, error: error };
            }
        }

        try {
            var state = simklFavoritesState();
            var cachedMatch = findCachedSimklEntry(target);
            var media = cachedMatch && simklFavoriteMedia(cachedMatch.entry);
            var resolvedIds = copySimklIds(
                media && media.ids ||
                addedSimklResponseIds(response, target) ||
                target.item.ids
            );

            clearSimklFavoriteSuppression(state, resolvedIds, target.collection);

            var preferredKey = cachedMatch
                ? simklFavoriteKey(cachedMatch.collection, cachedMatch.entry)
                : simklFavoriteKey(target.collection, { ids: resolvedIds });
            var matchedLinkKey = '';
            var duplicateLinkKeys = [];

            Object.keys(state.links).forEach(function (key) {
                var link = state.links[key];
                if (!link || (link.collection && link.collection !== target.collection)) return;

                var sameCard = localCard && localCard.id !== null &&
                    typeof localCard.id !== 'undefined' &&
                    String(link.lampa_id) === String(localCard.id);
                var sameIds = simklIdsMatch(link.ids || {}, resolvedIds, link.collection || target.collection, target.collection);
                if (!sameCard && !sameIds) return;

                if (!matchedLinkKey) matchedLinkKey = key;
                else if (key !== matchedLinkKey) duplicateLinkKeys.push(key);
            });

            var linkKey = preferredKey || matchedLinkKey;
            if (!linkKey) {
                linkKey = target.collection + ':local:' +
                    (localCard && localCard.id !== null && typeof localCard.id !== 'undefined'
                        ? String(localCard.id)
                        : JSON.stringify(resolvedIds));
            }

            duplicateLinkKeys.forEach(function (key) {
                if (key !== linkKey) delete state.links[key];
            });

            state.links[linkKey] = {
                collection: cachedMatch ? cachedMatch.collection : target.collection,
                ids: resolvedIds,
                title_keys: favoriteTitleKeysForLink(media, localCard),
                year: mediaYear(media) || mediaYear(localCard) || null,
                lampa_collection: lampaFavoriteCollection(localCard),
                poster_path: cleanString(localCard && localCard.poster_path || '', 500),
                poster_checked_at: 0,
                lampa_id: localCard && localCard.id,
                imported: false
            };
            saveSimklFavoritesState(state);
        }
        catch (error) {
            logEvent('WARN', 'favorites.status_plantowatch_link_save_failed', {
                collection: target.collection,
                ids: target.item.ids,
                message: cleanString(error && error.message || error, 180)
            });
        }

        logEvent('INFO', added
            ? 'favorites.status_plantowatch_added_to_lampa'
            : 'favorites.status_plantowatch_already_in_lampa', {
            collection: target.collection,
            ids: target.item.ids,
            lampa_id: localCard && localCard.id,
            imported: false
        });

        return { added: added };
    }


    function addedSimklResponseIds(response, target) {
        var rows = response && response.added && response.added[target.collection];
        if (!Array.isArray(rows)) return null;

        for (var i = 0; i < rows.length; i++) {
            var ids = responseItemIds(rows[i]);
            if (simklIdsMatch(ids, target.item.ids, target.collection, target.collection)) return ids;
        }
        return rows.length === 1 ? responseItemIds(rows[0]) : null;
    }


    function remoteWatchlistCache() {
        var accountId = currentSimklAccountId();
        if (!accountId) throw new Error(tr('favorites_sync_account_unavailable'));
        ensureSimklWatchlistCacheAccount();
        var cache = simklWatchlistCache();
        if (!isObject(cache) || String(cache.account_id || '') !== accountId) {
            cache = { account_id: accountId };
            Lampa.Storage.set(SIMKL_WATCHLIST_CACHE_KEY, cache);
            logEvent('INFO', 'favorites.remote_cache_initialized', { account_id: accountId });
        }

        // The remote cache was a duplicate of the per-card cache in <=0.4.22.
        // Import it once only for the active account, then use the canonical key.
        if (cache.legacy_remote_watchlist_migrated_account_id !== accountId) {
            var legacy = Lampa.Storage.get(REMOTE_WATCHLIST_SYNC_CACHE_KEY, {});
            if (isObject(legacy) && String(legacy.account_id || '') === accountId) {
                REMOTE_WATCHLIST_TYPES.forEach(function (type) {
                    if (!Array.isArray(cache[type]) && Array.isArray(legacy[type])) cache[type] = legacy[type];
                    var snapshotKey = simklWatchlistSnapshotKey(type);
                    if (!isObject(cache[snapshotKey]) && isObject(legacy[snapshotKey])) {
                        cache[snapshotKey] = legacy[snapshotKey];
                    }
                });
                if (!isObject(cache.remote_activity_snapshot) && isObject(legacy.remote_activity_snapshot)) {
                    cache.remote_activity_snapshot = legacy.remote_activity_snapshot;
                }
                if (Lampa.Storage && typeof Lampa.Storage.remove === 'function') {
                    try { Lampa.Storage.remove(REMOTE_WATCHLIST_SYNC_CACHE_KEY); }
                    catch (error) { /* The legacy key is inert after the migration marker is saved. */ }
                }
            }
            cache.legacy_remote_watchlist_migrated_account_id = accountId;
            Lampa.Storage.set(SIMKL_WATCHLIST_CACHE_KEY, cache);
        }
        if (!Array.isArray(cache.shows)) cache.shows = [];
        if (!Array.isArray(cache.movies)) cache.movies = [];
        if (!Array.isArray(cache.anime)) cache.anime = [];
        return cache;
    }


    function remoteWatchlistCacheNeedsLocalReconciliation(cache) {
        var state;
        try {
            state = simklFavoritesState();
        }
        catch (error) {
            return false;
        }

        var cards = favoriteCards();
        return REMOTE_WATCHLIST_TYPES.some(function (collection) {
            var items = cache && Array.isArray(cache[collection]) ? cache[collection] : [];
            if (items.some(function (entry) {
                if (!entry || entry.status !== 'plantowatch') return false;
                var media = simklFavoriteMedia(entry);
                if (!media || !isObject(media.ids) || isSimklFavoriteSuppressed(state, media, collection)) return false;
                return !findSimklFavoriteCard(media, collection, cards);
            })) return true;

            return Object.keys(state.links || {}).some(function (key) {
                var link = state.links[key];
                if (!remoteLinkCollectionMatches(key, link, collection)) return false;
                var entry = findRemoteEntryForLink(link, items, collection);
                if (entry && entry.status === 'plantowatch') return false;
                return Boolean(findSimklFavoriteCardByLink(link, cards, entry && simklFavoriteMedia(entry)));
            });
        });
    }


    function remoteWatchlistInitialSyncCompleted() {
        try {
            var accountId = currentSimklAccountId();
            if (!accountId) return false;
            var state = Lampa.Storage.get(SIMKL_FAVORITES_SYNC_KEY, {});
            return Boolean(isObject(state) && String(state.account_id || '') === accountId &&
                state.initial_sync_completed_at &&
                String(state.initial_sync_account_id || state.account_id || '') === accountId &&
                (parseInteger(state.initial_sync_revision) || 0) >= INITIAL_SYNC_REVISION);
        }
        catch (error) {
            return false;
        }
    }


    function remoteWatchlistPlaybackActive() {
        if (remoteWatchlistSyncState.playerStateKnown) return Boolean(remoteWatchlistSyncState.playerActive);
        try {
            return Boolean(Lampa.Player && typeof Lampa.Player.playdata === 'function' && Lampa.Player.playdata());
        }
        catch (error) {
            return false;
        }
    }


    function remoteWatchlistNeedsBootstrap(cache) {
        var value = cache || remoteWatchlistCache();
        if (!isObject(value.remote_activity_snapshot)) return true;
        return REMOTE_WATCHLIST_TYPES.some(function (type) {
            return !Array.isArray(value[type]);
        });
    }


    function remoteWatchlistActivityChanges(activities, previous) {
        var result = { bootstrap: false, globalChanged: false, listChanged: false, removedChanged: false };
        if (!isObject(activities)) {
            throw new Error('Simkl activities response is invalid.');
        }
        if (!isObject(previous)) {
            result.bootstrap = true;
            return result;
        }
        if (!previous.all) {
            if (activities.all) result.bootstrap = true;
            return result;
        }
        if (!activities.all) {
            throw new Error('Simkl activities global timestamp unexpectedly became empty.');
        }
        if (activities.all === previous.all) return result;
        result.globalChanged = true;

        var statusKeys = ['watching', 'plantowatch', 'hold', 'completed', 'dropped'];
        REMOTE_WATCHLIST_TYPES.forEach(function (type) {
            var block = simklWatchlistBlock(type);
            var before = isObject(previous[block]) ? previous[block] : {};
            var after = activities && isObject(activities[block]) ? activities[block] : {};
            if (statusKeys.some(function (key) {
                return (after[key] || null) !== (before[key] || null);
            })) result.listChanged = true;
            if ((after.removed_from_list || null) !== (before.removed_from_list || null)) {
                result.removedChanged = true;
            }
        });
        return result;
    }


    function mergeRemoteWatchlistItems(previousItems, deltaItems) {
        var byId = {};
        (Array.isArray(previousItems) ? previousItems : []).forEach(function (entry, index) {
            var key = simklItemKey(entry);
            if (key) byId[key] = entry;
            else byId['legacy:' + index] = entry;
        });
        (Array.isArray(deltaItems) ? deltaItems : []).forEach(function (entry, index) {
            var key = simklItemKey(entry);
            if (key) byId[key] = entry;
            else byId['delta:' + index] = entry;
        });
        return Object.keys(byId).map(function (key) { return byId[key]; });
    }


    function requestRemoteWatchlistData(path) {
        if (remoteWatchlistPlaybackActive()) return Promise.resolve({ deferred: true });
        return simklApi.request('GET', path).then(function (response) {
            if (remoteWatchlistPlaybackActive()) return { deferred: true };
            return { response: response || {} };
        });
    }


    function saveInitialSimklWatchlistCache(library, activities) {
        if (!isObject(activities)) {
            throw new Error('Cannot save the initial Simkl cache without an activities snapshot.');
        }
        var cache = remoteWatchlistCache();
        cache.remote_activity_snapshot = JSON.parse(JSON.stringify(activities));
        REMOTE_WATCHLIST_TYPES.forEach(function (type) {
            var items = Array.isArray(library && library[type]) ? library[type] : [];
            var block = simklWatchlistBlock(type);
            var snapshot = activities && isObject(activities[block]) ? activities[block] : {};
            cache[type] = items;
            cache[simklWatchlistSnapshotKey(type)] = snapshot;
            var state = watchlistSyncState[type] || { items: null, syncedAt: 0, promise: null };
            state.items = items;
            state.syncedAt = Date.now();
            state.promise = null;
            watchlistSyncState[type] = state;
        });
        Lampa.Storage.set(SIMKL_WATCHLIST_CACHE_KEY, cache);
        logEvent('INFO', 'favorites.initial_sync_cache_saved', {
            global_all: activities.all,
            counts: {
                shows: cache.shows.length,
                movies: cache.movies.length,
                anime: cache.anime.length
            }
        });
    }


    function setRemoteWatchlistCache(cache, activities) {
        var latest = isObject(cache) ? cache : remoteWatchlistCache();
        latest.remote_activity_snapshot = JSON.parse(JSON.stringify(activities || {}));
        REMOTE_WATCHLIST_TYPES.forEach(function (type) {
            var block = simklWatchlistBlock(type);
            latest[simklWatchlistSnapshotKey(type)] = activities && isObject(activities[block])
                ? activities[block]
                : {};
            var state = watchlistSyncState[type] || { items: null, syncedAt: 0, promise: null };
            state.items = Array.isArray(latest[type]) ? latest[type] : [];
            state.syncedAt = Date.now();
            state.promise = null;
            watchlistSyncState[type] = state;
        });
        Lampa.Storage.set(SIMKL_WATCHLIST_CACHE_KEY, latest);
    }


    function syncRemoteWatchlistData(activities, forceFullPull) {
        var accountId = currentSimklAccountId();
        var cache = remoteWatchlistCache();
        var previous = isObject(cache.remote_activity_snapshot) ? cache.remote_activity_snapshot : null;
        var changes = remoteWatchlistActivityChanges(activities, previous);
        var bootstrap = changes.bootstrap || remoteWatchlistNeedsBootstrap(cache);
        var working = {};
        REMOTE_WATCHLIST_TYPES.forEach(function (type) {
            working[type] = Array.isArray(cache[type]) ? cache[type].slice() : [];
        });

        var request = Promise.resolve();
        if (forceFullPull) {
            // Manual retry must refresh the reconciliation source of truth even
            // when /sync/activities has not advanced. Keep the old cache intact
            // until every required collection has returned a valid array.
            REMOTE_WATCHLIST_TYPES.forEach(function (type) {
                request = request.then(function () {
                    if (remoteWatchlistPlaybackActive()) return { deferred: true };
                    return requestRemoteWatchlistData('/sync/all-items/' + type).then(function (result) {
                        if (result.deferred) return result;
                        if (!result.response || !Array.isArray(result.response[type])) {
                            throw new Error('Simkl full ' + type + ' response is invalid.');
                        }
                        working[type] = result.response[type];
                    });
                });
            });
        }
        else if (bootstrap) {
            // Simkl requires the first multi-type library read to be sequential.
            REMOTE_WATCHLIST_TYPES.forEach(function (type) {
                request = request.then(function () {
                    if (remoteWatchlistPlaybackActive()) return { deferred: true };
                    return requestRemoteWatchlistData('/sync/all-items/' + type).then(function (result) {
                        if (result.deferred) return result;
                        working[type] = result.response && Array.isArray(result.response[type])
                            ? result.response[type]
                            : [];
                    });
                });
            });
        }
        else if (changes.listChanged) {
            var deltaPath = '/sync/all-items' + (previous.all
                ? '?date_from=' + encodeURIComponent(previous.all)
                : '');
            request = request.then(function () {
                return requestRemoteWatchlistData(deltaPath);
            }).then(function (result) {
                if (result.deferred) return result;
                REMOTE_WATCHLIST_TYPES.forEach(function (type) {
                    var delta = result.response && result.response[type];
                    if (Array.isArray(delta)) working[type] = mergeRemoteWatchlistItems(working[type], delta);
                });
            });
        }

        if (!bootstrap && changes.removedChanged) {
            request = request.then(function () {
                return requestRemoteWatchlistData('/sync/all-items?extended=simkl_ids_only');
            }).then(function (result) {
                if (result.deferred) return result;
                REMOTE_WATCHLIST_TYPES.forEach(function (type) {
                    var ids = {};
                    var rows = result.response && Array.isArray(result.response[type]) ? result.response[type] : [];
                    rows.forEach(function (entry) {
                        var key = simklItemKey(entry);
                        if (key) ids[key] = true;
                    });
                    working[type] = working[type].filter(function (entry) {
                        var key = simklItemKey(entry);
                        return Boolean(key && ids[key]);
                    });
                });
            });
        }

        return request.then(function (result) {
            if (result && result.deferred || remoteWatchlistPlaybackActive()) {
                remoteWatchlistSyncState.pending = true;
                remoteWatchlistSyncState.pendingActivities = activities;
                logEvent('INFO', 'favorites.remote_sync_deferred_for_playback', {
                    account_id: accountId,
                    reason: 'playback_started_during_fetch'
                });
                return { deferred: true };
            }
            if (currentSimklAccountId() !== accountId) {
                throw new Error('Simkl account changed during reverse synchronization.');
            }

            var latestCache = remoteWatchlistCache();
            REMOTE_WATCHLIST_TYPES.forEach(function (type) {
                latestCache[type] = working[type];
            });
            setRemoteWatchlistCache(latestCache, activities);

            logEvent('INFO', 'favorites.remote_delta_loaded', {
                account_id: accountId,
                bootstrap: bootstrap,
                list_changed: changes.listChanged,
                removed_changed: changes.removedChanged,
                counts: {
                    shows: working.shows.length,
                    movies: working.movies.length,
                    anime: working.anime.length
                }
            });
            return { deferred: false, cache: latestCache, bootstrap: bootstrap };
        });
    }


    function remoteLinkCollectionMatches(key, link, collection) {
        return Boolean(link && (link.collection === collection ||
            (!link.collection && String(key).indexOf(collection + ':') === 0)));
    }


    function findRemoteEntryForLink(link, items, collection) {
        for (var i = 0; Array.isArray(items) && i < items.length; i++) {
            var media = simklFavoriteMedia(items[i]);
            if (media && simklIdsMatch(media.ids || {}, link && link.ids || {}, collection, link && link.collection || collection)) return items[i];
        }
        return null;
    }


    function saveRemoteSimklFavoriteLink(state, collection, entry, card, imported) {
        var media = simklFavoriteMedia(entry);
        var ids = copySimklIds(media && media.ids || {});
        var key = simklFavoriteKey(collection, entry);
        if (!key) key = collection + ':local:' + String(card && card.id);
        var previousImported = null;
        var previousPosterPath = '';
        var previousPosterCheckedAt = 0;
        var duplicateKeys = [];

        Object.keys(state.links).forEach(function (existingKey) {
            var link = state.links[existingKey];
            if (!link || !remoteLinkCollectionMatches(existingKey, link, collection)) return;
            var sameCard = card && card.id !== null && typeof card.id !== 'undefined' &&
                String(link.lampa_id) === String(card.id);
            var sameIds = simklIdsMatch(link.ids || {}, ids, link.collection || collection, collection);
            if (!sameCard && !sameIds) return;
            if (existingKey === key) {
                previousImported = link.imported === true;
                previousPosterPath = cleanString(link.poster_path || '', 500);
                previousPosterCheckedAt = parseInteger(link.poster_checked_at) || 0;
            }
            else duplicateKeys.push(existingKey);
        });

        duplicateKeys.forEach(function (existingKey) { delete state.links[existingKey]; });
        state.links[key] = {
            collection: collection,
            ids: ids,
            title_keys: favoriteTitleKeysForLink(media, card),
            year: mediaYear(media) || mediaYear(card) || null,
            lampa_collection: lampaFavoriteCollection(card),
            poster_path: cleanString(card && card.poster_path || previousPosterPath, 500),
            poster_checked_at: previousPosterCheckedAt,
            lampa_id: card && card.id,
            imported: typeof imported === 'boolean' ? imported : Boolean(previousImported)
        };
    }


    function reconcileLinkedAnimePoster(state, collection, entry, link, linkedCard, summary) {
        if (collection !== 'anime' || !link || link.imported !== true) {
            saveRemoteSimklFavoriteLink(state, collection, entry, linkedCard, link && link.imported);
            return Promise.resolve();
        }

        var currentPoster = cleanString(linkedCard && linkedCard.poster_path || '', 500);
        var storedPoster = cleanString(link.poster_path || '', 500);
        var checkedAt = parseInteger(link.poster_checked_at) || 0;
        var verificationFresh = checkedAt > 0 && Date.now() - checkedAt < 30 * 24 * 60 * 60 * 1000;
        if (verificationFresh && storedPoster && currentPoster === storedPoster) return Promise.resolve();

        // Older links predate poster verification. Resolve from TMDB once per verification interval.
        // If CUB has the old card payload, remove it first so the next write is
        // an insert (changelog action="add" with data), not update (timestamp only).
        var repairEntry = entry;
        if (collection === 'anime' && (link.lampa_collection === 'movies' || link.lampa_collection === 'shows')) {
            repairEntry = Object.assign({}, entry, {
                anime: Object.assign({}, simklFavoriteMedia(entry), {
                    anime_type: link.lampa_collection === 'movies' ? 'movie' : 'tv'
                })
            });
        }

        return resolveSimklFavoriteCard({ collection: collection, entry: repairEntry }).then(function (resolvedCard) {
            var resolvedPoster = cleanString(resolvedCard && resolvedCard.poster_path || '', 500);
            if (!resolvedPoster || resolvedPoster === currentPoster) {
                saveRemoteSimklFavoriteLink(state, collection, entry, resolvedCard || linkedCard, true);
                var verifiedKey = simklFavoriteKey(collection, entry);
                if (state.links[verifiedKey]) {
                    state.links[verifiedKey].poster_path = resolvedPoster || currentPoster;
                    state.links[verifiedKey].poster_checked_at = Date.now();
                }
                return;
            }

            return replaceFavoriteCardConfirmed(linkedCard, resolvedCard).then(function () {
                saveRemoteSimklFavoriteLink(state, collection, entry, resolvedCard, true);
                var repairedKey = simklFavoriteKey(collection, entry);
                if (state.links[repairedKey]) {
                    state.links[repairedKey].poster_path = resolvedPoster;
                    state.links[repairedKey].poster_checked_at = Date.now();
                }
                summary.repaired = (summary.repaired || 0) + 1;
                logEvent('INFO', 'favorites.remote_anime_poster_repaired', {
                    simkl_id: simklItemKey(entry),
                    lampa_id: resolvedCard.id,
                    previous_poster_path: currentPoster,
                    poster_path: resolvedPoster
                });
            }).catch(function (error) {
                summary.failed++;
                remoteWatchlistSyncState.pending = true;
                logEvent('WARN', 'favorites.remote_anime_poster_repair_failed', {
                    simkl_id: simklItemKey(entry),
                    lampa_id: linkedCard && linkedCard.id,
                    previous_poster_path: currentPoster,
                    poster_path: resolvedPoster,
                    error: errorDetails(error),
                    replacement_restored: error && error.replacementRestored === true,
                    rollback_failed: error && error.rollbackFailed === true
                });
            });
        }).catch(function (error) {
            summary.failed++;
            remoteWatchlistSyncState.pending = true;
            logEvent('WARN', 'favorites.remote_anime_poster_lookup_failed', {
                simkl_id: simklItemKey(entry),
                lampa_id: linkedCard && linkedCard.id,
                error: errorDetails(error)
            });
        });
    }


    function reconcileRemoteWatchLaterCollection(state, collection, items, summary) {
        var cards = favoriteCards();
        var linkKeys = Object.keys(state.links);

        var removeLinks = linkKeys.reduce(function (promise, key) {
            return promise.then(function () {
                var link = state.links[key];
                if (!remoteLinkCollectionMatches(key, link, collection)) return;
                var currentEntry = findRemoteEntryForLink(link, items, collection);
                if (currentEntry && currentEntry.status === 'plantowatch') return;

                var linkedCard = findSimklFavoriteCardByLink(link, cards, currentEntry && simklFavoriteMedia(currentEntry));
                if (!linkedCard) {
                    var sameId = cards.some(function (card) {
                        return card && String(card.id) === String(link.lampa_id);
                    });
                    if (sameId) {
                        summary.failed++;
                        remoteWatchlistSyncState.pending = true;
                        logEvent('WARN', 'favorites.remote_lampa_remove_ambiguous', {
                            collection: collection,
                            ids: copySimklIds(link.ids || {}),
                            lampa_id: link.lampa_id,
                            lampa_collection: link.lampa_collection || ''
                        });
                        return;
                    }
                    // The exact linked card is already absent; only the stale
                    // link is safe to discard.
                    delete state.links[key];
                    return;
                }

                return favoriteMutationConfirmed('remove', linkedCard).then(function () {
                    summary.removed++;
                    delete state.links[key];
                    logEvent('INFO', 'favorites.remote_plan_to_watch_removed', {
                        collection: collection,
                        ids: copySimklIds(link.ids || {}),
                        lampa_id: linkedCard.id,
                        reason: currentEntry ? 'status_changed' : 'removed_from_simkl',
                        confirmation: 'favorite_state_changed_or_local_readback'
                    });
                }).catch(function (error) {
                    summary.failed++;
                    remoteWatchlistSyncState.pending = true;
                    logEvent('WARN', 'favorites.remote_lampa_remove_unconfirmed', {
                        collection: collection,
                        ids: copySimklIds(link.ids || {}),
                        lampa_id: linkedCard.id,
                        error: errorDetails(error),
                        retryable: true
                    });
                });
            });
        }, Promise.resolve());

        var planItems = (Array.isArray(items) ? items : []).filter(function (entry) {
            return entry && entry.status === 'plantowatch' && simklFavoriteMedia(entry);
        });

        return removeLinks.then(function () { return planItems.reduce(function (promise, entry) {
            return promise.then(function () {
                if (remoteWatchlistPlaybackActive()) {
                    summary.failed++;
                    remoteWatchlistSyncState.pending = true;
                    return;
                }

                var media = simklFavoriteMedia(entry);
                if (!media || !isObject(media.ids)) return;
                if (isSimklFavoriteSuppressed(state, media, collection)) {
                    logEvent('DEBUG', 'favorites.remote_plan_to_watch_suppressed', {
                        collection: collection,
                        ids: copySimklIds(media.ids)
                    });
                    return;
                }

                var expectedLinkKey = simklFavoriteKey(collection, entry);
                var linkedCard = null;
                var linkedLink = null;
                Object.keys(state.links).some(function (linkKey) {
                    var link = state.links[linkKey];
                    if (!remoteLinkCollectionMatches(linkKey, link, collection)) return false;
                    if (linkKey !== expectedLinkKey && !simklIdsMatch(link.ids || {}, media.ids || {}, link.collection || collection, collection)) return false;
                    linkedCard = findSimklFavoriteCardByLink(link, favoriteCards(), media);
                    if (linkedCard) {
                        linkedLink = link;
                        return true;
                    }
                    return false;
                });
                if (linkedCard) {
                    return reconcileLinkedAnimePoster(state, collection, entry, linkedLink, linkedCard, summary);
                }

                var existing = findSimklFavoriteCard(media, collection, favoriteCards());
                if (existing) {
                    saveRemoteSimklFavoriteLink(state, collection, entry, existing, undefined);
                    return;
                }

                return resolveSimklFavoriteCard({ collection: collection, entry: entry }).then(function (card) {
                    if (remoteWatchlistPlaybackActive()) {
                        summary.failed++;
                        remoteWatchlistSyncState.pending = true;
                        return;
                    }

                    var current = findSimklFavoriteCard(media, collection, favoriteCards());
                    if (current) {
                        saveRemoteSimklFavoriteLink(state, collection, entry, current, false);
                        return;
                    }

                    var idCollision = findFavoriteCardIdCollision(card, favoriteCards());
                    if (idCollision) {
                        summary.failed++;
                        remoteWatchlistSyncState.pending = true;
                        var invalidatedLinks = [];
                        Object.keys(state.links).forEach(function (linkKey) {
                            var link = state.links[linkKey];
                            if (!link || !remoteLinkCollectionMatches(linkKey, link, collection)) return;
                            if (String(link.lampa_id) === String(idCollision.id) &&
                                simklIdsMatch(link.ids || {}, media.ids || {}, link.collection || collection, collection)) {
                                delete state.links[linkKey];
                                invalidatedLinks.push(linkKey);
                            }
                        });
                        if (invalidatedLinks.length) saveSimklFavoritesState(state);
                        logEvent('WARN', 'favorites.remote_plan_to_watch_id_collision', {
                            collection: collection,
                            simkl_id: simklItemKey(entry),
                            target: favoriteCardDiagnostics(card),
                            existing: favoriteCardDiagnostics(idCollision),
                            invalidated_links: invalidatedLinks
                        });
                        return queueRemoteFavoriteIdCollisionDialog(card, idCollision).then(function (choice) {
                            if (choice === 'keep') {
                                addSimklFavoriteSuppression(state, collection, media.ids, true);
                                saveSimklFavoritesState(state);
                                summary.skipped++;
                                logEvent('INFO', 'favorites.remote_plan_to_watch_collision_kept', {
                                    collection: collection,
                                    simkl_id: simklItemKey(entry),
                                    kept: favoriteCardDiagnostics(idCollision),
                                    skipped: favoriteCardDiagnostics(card)
                                });
                                return;
                            }
                            if (choice !== 'replace') {
                                summary.failed++;
                                remoteWatchlistSyncState.pending = true;
                                logEvent('INFO', 'favorites.remote_plan_to_watch_collision_deferred', {
                                    collection: collection,
                                    simkl_id: simklItemKey(entry),
                                    choice: 'later'
                                });
                                return;
                            }

                            return replaceFavoriteCardConfirmed(idCollision, card).then(function () {
                                saveRemoteSimklFavoriteLink(state, collection, entry, card, true);
                                summary.added++;
                                logEvent('INFO', 'favorites.remote_plan_to_watch_collision_replaced', {
                                    collection: collection,
                                    simkl_id: simklItemKey(entry),
                                    replaced: favoriteCardDiagnostics(idCollision),
                                    imported: favoriteCardDiagnostics(card)
                                });
                            }).catch(function (replaceError) {
                                summary.failed++;
                                remoteWatchlistSyncState.pending = true;
                                logEvent('ERROR', 'favorites.remote_plan_to_watch_collision_replace_failed', {
                                    collection: collection,
                                    simkl_id: simklItemKey(entry),
                                    replacement_restored: replaceError && replaceError.replacementRestored === true,
                                    rollback_failed: replaceError && replaceError.rollbackFailed === true,
                                    error: errorDetails(replaceError)
                                });
                                notify(cleanString(replaceError && replaceError.message || replaceError, 240));
                            });
                        });
                    }

                    var cardDiagnostics = favoriteCardDiagnostics(card);
                    logEvent('INFO', 'favorites.remote_plan_to_watch_add_requested', {
                        collection: collection,
                        simkl_id: simklItemKey(entry),
                        title: cleanString(media.title || media.name || card.title || card.name || '', 180),
                        card: cardDiagnostics
                    });

                    return favoriteMutationConfirmed('add', card).then(function () {
                        saveRemoteSimklFavoriteLink(state, collection, entry, card, true);
                        summary.added++;
                        logEvent('INFO', 'favorites.remote_plan_to_watch_imported', {
                            collection: collection,
                            simkl_id: simklItemKey(entry),
                            title: cleanString(media.title || media.name || card.title || card.name || '', 180),
                            lampa_id: card.id,
                            confirmation: 'favorite_state_changed_or_local_readback',
                            card: cardDiagnostics
                        });
                    }).catch(function (error) {
                        summary.failed++;
                        remoteWatchlistSyncState.pending = true;
                        logEvent('WARN', 'favorites.remote_plan_to_watch_add_unconfirmed', {
                            collection: collection,
                            simkl_id: simklItemKey(entry),
                            title: cleanString(media.title || media.name || card.title || card.name || '', 180),
                            lampa_id: card.id,
                            card: cardDiagnostics,
                            error: errorDetails(error)
                        });
                    });
                }).catch(function (error) {
                    summary.failed++;
                    logEvent('WARN', 'favorites.remote_plan_to_watch_import_failed', {
                        collection: collection,
                        simkl_id: simklItemKey(entry),
                        title: cleanString(media.title || media.name || '', 180),
                        error: errorDetails(error)
                    });
                });
            });
        }, Promise.resolve()); });
    }


    function reconcileRemoteWatchLaterFromCache() {
        if (remoteWatchlistPlaybackActive()) {
            remoteWatchlistSyncState.pending = true;
            return Promise.resolve({ deferred: true });
        }
        var state;
        var cache = remoteWatchlistCache();
        try {
            state = simklFavoritesState();
        }
        catch (error) {
            return Promise.reject(error);
        }

        var summary = { added: 0, removed: 0, repaired: 0, failed: 0 };
        return REMOTE_WATCHLIST_TYPES.reduce(function (promise, collection) {
            return promise.then(function () {
                if (remoteWatchlistPlaybackActive()) {
                    summary.failed++;
                    remoteWatchlistSyncState.pending = true;
                    return;
                }
                return reconcileRemoteWatchLaterCollection(state, collection,
                    Array.isArray(cache[collection]) ? cache[collection] : [], summary);
            });
        }, Promise.resolve()).then(function () {
            saveSimklFavoritesState(state);
            if (summary.added || summary.removed) refreshWatchLaterActivity();
            remoteWatchlistSyncState.pending = summary.failed > 0;
            if (!remoteWatchlistSyncState.pending) remoteWatchlistSyncState.pendingActivities = null;
            logEvent(summary.failed ? 'WARN' : 'INFO', 'favorites.remote_sync_reconciled', {
                account_id: currentSimklAccountId(),
                added: summary.added,
                removed: summary.removed,
                repaired: summary.repaired,
                failed: summary.failed
            });
            return summary;
        });
    }


    function runRemoteWatchLaterSync(activities, reason, forceFullPull) {
        if (remoteWatchlistPlaybackActive()) {
            remoteWatchlistSyncState.pending = true;
            if (activities) remoteWatchlistSyncState.pendingActivities = activities;
            return Promise.resolve({ deferred: true });
        }
        if (remoteWatchlistSyncState.applying) return remoteWatchlistSyncState.promise || Promise.resolve();
        if (!remoteWatchlistInitialSyncCompleted() || !simklApi.isConnected()) return Promise.resolve();

        var accountId = currentSimklAccountId();
        remoteWatchlistSyncState.applying = true;
        logEvent('INFO', 'favorites.remote_sync_started', {
            account_id: accountId,
            reason: reason || 'activity_poll',
            has_activity_snapshot: Boolean(activities)
        });

        var request = activities
            ? syncRemoteWatchlistData(activities, forceFullPull === true)
            : Promise.resolve({ deferred: false, cache: remoteWatchlistCache(), retry_only: true });

        remoteWatchlistSyncState.promise = request.then(function (result) {
            if (result && result.deferred) {
                remoteWatchlistSyncState.pending = true;
                if (activities) remoteWatchlistSyncState.pendingActivities = activities;
                return result;
            }
            if (currentSimklAccountId() !== accountId || remoteWatchlistPlaybackActive()) {
                remoteWatchlistSyncState.pending = true;
                if (activities) remoteWatchlistSyncState.pendingActivities = activities;
                return { deferred: true };
            }
            if (activities) remoteWatchlistSyncState.pendingActivities = null;
            return reconcileRemoteWatchLaterFromCache();
        }).catch(function (error) {
            remoteWatchlistSyncState.pending = true;
            if (activities) remoteWatchlistSyncState.pendingActivities = activities;
            logEvent('WARN', 'favorites.remote_sync_failed', {
                account_id: accountId,
                http_status: error && error.status || 0,
                api_code: error && error.apiCode || '',
                message: cleanString(error && error.message || error, 180)
            });
            return { failed: true, error: error };
        }).then(function (result) {
            remoteWatchlistSyncState.applying = false;
            remoteWatchlistSyncState.promise = null;
            return result;
        }, function (error) {
            remoteWatchlistSyncState.applying = false;
            remoteWatchlistSyncState.promise = null;
            throw error;
        });

        return remoteWatchlistSyncState.promise;
    }


    function pollRemoteWatchLater(reason) {
        if (remoteWatchlistSyncState.checking || remoteWatchlistSyncState.applying ||
            favoritesSyncState.promise || !simklApi.isConnected() ||
            !remoteWatchlistInitialSyncCompleted()) return Promise.resolve();

        var accountId = currentSimklAccountId();
        if (!accountId) return Promise.resolve();
        if (reason !== 'startup' && reason !== 'manual' && remoteWatchlistSyncState.lastPollAt &&
            Date.now() - remoteWatchlistSyncState.lastPollAt < REMOTE_WATCHLIST_MIN_POLL_INTERVAL_MS) {
            return Promise.resolve();
        }
        if (remoteWatchlistSyncState.accountId !== accountId) {
            remoteWatchlistSyncState.accountId = accountId;
            remoteWatchlistSyncState.pending = false;
            remoteWatchlistSyncState.pendingActivities = null;
            remoteWatchlistSyncState.lastPollAt = 0;
        }

        remoteWatchlistSyncState.checking = true;
        return simklApi.request('GET', '/sync/activities').then(function (activities) {
            remoteWatchlistSyncState.lastPollAt = Date.now();
            var cache = remoteWatchlistCache();
            var previous = isObject(cache.remote_activity_snapshot) ? cache.remote_activity_snapshot : null;
            var changes = remoteWatchlistActivityChanges(activities, previous);
            var bootstrap = changes.bootstrap || remoteWatchlistNeedsBootstrap(cache);

            if (reason === 'manual') {
                if (remoteWatchlistPlaybackActive()) {
                    remoteWatchlistSyncState.pending = true;
                    remoteWatchlistSyncState.pendingActivities = activities;
                    return null;
                }
                remoteWatchlistSyncState.pending = true;
                remoteWatchlistSyncState.pendingActivities = activities;
                return runRemoteWatchLaterSync(activities, 'manual', true);
            }

            if (!bootstrap && !changes.globalChanged) {
                if (remoteWatchlistSyncState.pending || remoteWatchlistCacheNeedsLocalReconciliation(cache)) {
                    remoteWatchlistSyncState.pending = true;
                    if (!remoteWatchlistPlaybackActive()) {
                        return runRemoteWatchLaterSync(remoteWatchlistSyncState.pendingActivities, 'retry');
                    }
                }
                return null;
            }
            if (!bootstrap && !changes.listChanged && !changes.removedChanged) {
                cache.remote_activity_snapshot = JSON.parse(JSON.stringify(activities));
                REMOTE_WATCHLIST_TYPES.forEach(function (type) {
                    var block = simklWatchlistBlock(type);
                    cache[simklWatchlistSnapshotKey(type)] = activities[block] || {};
                });
                Lampa.Storage.set(SIMKL_WATCHLIST_CACHE_KEY, cache);
                logEvent('DEBUG', 'favorites.remote_activity_snapshot_advanced', {
                    account_id: accountId,
                    reason: 'no_watchlist_bucket_changed'
                });
                if (remoteWatchlistSyncState.pending || remoteWatchlistCacheNeedsLocalReconciliation(cache)) {
                    remoteWatchlistSyncState.pending = true;
                    if (!remoteWatchlistPlaybackActive()) {
                        return runRemoteWatchLaterSync(remoteWatchlistSyncState.pendingActivities, 'retry');
                    }
                }
                return null;
            }

            if (bootstrap || changes.listChanged || changes.removedChanged) {
                remoteWatchlistSyncState.pending = true;
                remoteWatchlistSyncState.pendingActivities = activities;
                logEvent('INFO', 'favorites.remote_changes_detected', {
                    account_id: accountId,
                    bootstrap: bootstrap,
                    list_changed: changes.listChanged,
                    removed_changed: changes.removedChanged,
                    reason: reason || 'interval'
                });
            }

            if (remoteWatchlistSyncState.pending && !remoteWatchlistPlaybackActive()) {
                return runRemoteWatchLaterSync(remoteWatchlistSyncState.pendingActivities || activities, reason || 'activity_poll');
            }
            if (remoteWatchlistSyncState.pending && remoteWatchlistPlaybackActive()) {
                logEvent('INFO', 'favorites.remote_changes_waiting_for_player', {
                    account_id: accountId,
                    reason: reason || 'interval'
                });
            }
            return null;
        }).catch(function (error) {
            logEvent('WARN', 'favorites.remote_activity_check_failed', {
                account_id: accountId,
                http_status: error && error.status || 0,
                api_code: error && error.apiCode || '',
                message: cleanString(error && error.message || error, 180)
            });
            if (reason === 'manual') throw error;
            return null;
        }).then(function (result) {
            remoteWatchlistSyncState.checking = false;
            return result;
        }, function (error) {
            remoteWatchlistSyncState.checking = false;
            throw error;
        });
    }


    function runManualRemoteWatchLaterRetry() {
        if (!simklApi.isConnected()) {
            notify(tr('remote_retry_not_connected'));
            logEvent('WARN', 'favorites.remote_manual_retry_rejected', { reason: 'simkl_not_connected' });
            return;
        }
        if (!remoteWatchlistInitialSyncCompleted()) {
            notify(tr('remote_retry_initial_sync_required'));
            logEvent('WARN', 'favorites.remote_manual_retry_rejected', { reason: 'initial_sync_not_completed' });
            return;
        }
        if (remoteWatchlistPlaybackActive()) {
            notify(tr('remote_retry_player_active'));
            logEvent('WARN', 'favorites.remote_manual_retry_rejected', { reason: 'player_active' });
            return;
        }
        if (remoteWatchlistSyncState.checking || remoteWatchlistSyncState.applying || favoritesSyncState.promise) {
            notify(tr('remote_retry_busy'));
            logEvent('WARN', 'favorites.remote_manual_retry_rejected', { reason: 'sync_busy' });
            return;
        }

        logEvent('INFO', 'favorites.remote_manual_retry_started', {
            account_id: currentSimklAccountId(),
            cached_reconciliation_needed: remoteWatchlistCacheNeedsLocalReconciliation(remoteWatchlistCache())
        });
        notify(tr('remote_retry_started'));
        pollRemoteWatchLater('manual').then(function () {
            logEvent('INFO', 'favorites.remote_manual_retry_completed', {
                account_id: currentSimklAccountId(),
                pending: Boolean(remoteWatchlistSyncState.pending)
            });
            notify(tr('remote_retry_completed'));
        }).catch(function (error) {
            logEvent('ERROR', 'favorites.remote_manual_retry_failed', errorDetails(error));
            notify(tr('remote_retry_failed') + cleanString(error && error.message || error, 180));
        });
    }


    function scheduleRemoteWatchLaterPoll() {
        if (remoteWatchlistSyncState.pollTimer !== null) {
            clearTimeout(remoteWatchlistSyncState.pollTimer);
        }
        remoteWatchlistSyncState.pollTimer = setTimeout(function () {
            remoteWatchlistSyncState.pollTimer = null;
            pollRemoteWatchLater('interval').then(function () {
                scheduleRemoteWatchLaterPoll();
            });
        }, REMOTE_WATCHLIST_SYNC_INTERVAL_MS);
        if (remoteWatchlistSyncState.pollTimer && typeof remoteWatchlistSyncState.pollTimer.unref === 'function') {
            remoteWatchlistSyncState.pollTimer.unref();
        }
    }


    function onRemoteWatchLaterPlayerStart() {
        remoteWatchlistSyncState.playerStateKnown = true;
        remoteWatchlistSyncState.playerActive = true;
        if (remoteWatchlistSyncState.resumeTimer !== null) {
            clearTimeout(remoteWatchlistSyncState.resumeTimer);
            remoteWatchlistSyncState.resumeTimer = null;
        }
        logEvent('DEBUG', 'favorites.remote_player_started', {});
    }


    function onRemoteWatchLaterPlayerEnd() {
        if (remoteWatchlistSyncState.playerStateKnown && !remoteWatchlistSyncState.playerActive &&
            remoteWatchlistSyncState.resumeTimer === null) return;
        if (remoteWatchlistSyncState.resumeTimer !== null) {
            clearTimeout(remoteWatchlistSyncState.resumeTimer);
        }
        remoteWatchlistSyncState.resumeTimer = setTimeout(function () {
            remoteWatchlistSyncState.resumeTimer = null;
            remoteWatchlistSyncState.playerStateKnown = true;
            remoteWatchlistSyncState.playerActive = false;
            if (remoteWatchlistSyncState.pending) {
                // Apply the most recent snapshot observed during playback without another API poll.
                runRemoteWatchLaterSync(remoteWatchlistSyncState.pendingActivities, 'player_closed');
            }
            else if (!remoteWatchlistSyncState.lastPollAt ||
                Date.now() - remoteWatchlistSyncState.lastPollAt >= REMOTE_WATCHLIST_SYNC_INTERVAL_MS) {
                pollRemoteWatchLater('player_closed');
            }
        }, REMOTE_WATCHLIST_RESUME_DELAY_MS);
    }


    function registerRemoteWatchLaterSync() {
        if (Lampa.Player && Lampa.Player.listener &&
            typeof Lampa.Player.listener.follow === 'function') {
            Lampa.Player.listener.follow('start', onRemoteWatchLaterPlayerStart);
            Lampa.Player.listener.follow('external', onRemoteWatchLaterPlayerStart);
            Lampa.Player.listener.follow('destroy', onRemoteWatchLaterPlayerEnd);
            Lampa.Player.listener.follow('close', onRemoteWatchLaterPlayerEnd);
        }
        else {
            logEvent('WARN', 'favorites.remote_player_listener_unavailable', {});
        }

        if (window && typeof window.addEventListener === 'function') {
            window.addEventListener('focus', function () {
                var playbackStillActive = Boolean(Lampa.Player &&
                    typeof Lampa.Player.playdata === 'function' && Lampa.Player.playdata());
                if (remoteWatchlistSyncState.playerActive && !playbackStillActive) {
                    remoteWatchlistSyncState.playerStateKnown = true;
                    remoteWatchlistSyncState.playerActive = false;
                    if (remoteWatchlistSyncState.pending) {
                        runRemoteWatchLaterSync(remoteWatchlistSyncState.pendingActivities, 'player_focus');
                        return;
                    }
                }
                if (!remoteWatchlistSyncState.lastPollAt ||
                    Date.now() - remoteWatchlistSyncState.lastPollAt >= REMOTE_WATCHLIST_MIN_POLL_INTERVAL_MS) {
                    pollRemoteWatchLater('app_focus');
                }
            });
        }

        if (!remoteWatchlistSyncState.playerStateKnown && remoteWatchlistPlaybackActive()) {
            remoteWatchlistSyncState.playerActive = true;
        }
        scheduleRemoteWatchLaterPoll();
        var startupPollTimer = setTimeout(function () {
            pollRemoteWatchLater('startup');
        }, 5000);
        if (startupPollTimer && typeof startupPollTimer.unref === 'function') startupPollTimer.unref();
        logEvent('INFO', 'favorites.remote_sync_registered', {
            interval_ms: REMOTE_WATCHLIST_SYNC_INTERVAL_MS,
            playback_policy: 'activities_only_during_playback'
        });
    }


    function isWatchLaterActivityActive() {
        try {
            var active = Lampa.Activity && typeof Lampa.Activity.active === 'function'
                ? Lampa.Activity.active()
                : null;
            return Boolean(active && active.component === 'favorite' && active.type === 'wath');
        }
        catch (error) {
            return false;
        }
    }


    function refreshWatchLaterActivity() {
        if (!isWatchLaterActivityActive() || !Lampa.Listener ||
            typeof Lampa.Listener.send !== 'function') return;
        Lampa.Listener.send('state:changed', {
            target: 'favorite',
            reason: 'read'
        });
    }


    function onLampaFavoriteStateChanged(event) {
        if (!event || event.target !== 'favorite' || event.reason !== 'update' ||
            event.type !== 'wath') return;

        var method = event.method === 'added' ? 'add' : event.method;
        var cardId = event.card && event.card.id;
        if ((method === 'add' || method === 'remove') && cardId !== null && typeof cardId !== 'undefined') {
            pendingFavoriteMutations.slice().forEach(function (pending) {
                if (pending.method === method && pending.cardId === String(cardId) &&
                    favoriteMutationIsApplied(pending)) {
                    finishPendingFavoriteMutation(pending);
                }
            });
        }

        if (favoriteRefreshTimer !== null) return;
        favoriteRefreshTimer = setTimeout(function () {
            favoriteRefreshTimer = null;
            refreshWatchLaterActivity();
        }, 100);
    }


    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }


    function buildInitialSyncReport(summary, issues) {
        var rows = [
            [tr('sync_result_lampa_total'), summary.local_total || 0],
            [tr('sync_result_supported'), summary.local_supported || 0],
            [tr('sync_result_uploaded'), summary.uploaded || 0],
            [tr('sync_result_matched'), summary.matched || 0],
            [tr('sync_result_conflicts_total'), summary.conflicts_total || 0],
            [tr('sync_result_conflicts_to_lampa'), summary.conflicts_to_lampa || 0],
            [tr('sync_result_conflicts_to_simkl'), summary.conflicts_to_simkl || 0],
            [tr('sync_result_imported'), summary.imported || 0],
            [tr('sync_result_not_found'), summary.upload_not_found || 0],
            [tr('sync_result_unsupported'), summary.local_unsupported || 0],
            [tr('sync_result_skipped'), summary.skipped || 0],
            [tr('sync_result_failed_count'), summary.failed || 0]
        ];
        var lines = [
            'Lampa Simkl Watchlist v' + VERSION,
            new Date().toISOString(),
            '',
            rows.map(function (row) { return row[0] + ': ' + row[1]; }).join('\n')
        ];
        var problemList = Array.isArray(issues) ? issues : [];
        lines.push('', tr('sync_result_problems') + ':');
        if (!problemList.length) {
            lines.push(tr('sync_result_no_problems'));
        }
        else {
            problemList.forEach(function (issue, index) {
                var label = cleanString(issue.title || tr('sync_result_problems'), 180);
                if (issue.year) label += ' (' + issue.year + ')';
                lines.push((index + 1) + '. ' + label);
                if (issue.reason) lines.push('   ' + cleanString(issue.reason, 500));
            });
        }
        return lines.join('\n');
    }


    function copyInitialSyncReport(summary, issues) {
        var report = buildInitialSyncReport(summary, issues);
        var success = function () {
            notify(tr('sync_result_copy_success'));
        };
        var failure = function () {
            notify(tr('sync_result_copy_failed'));
        };

        try {
            if (Lampa.Utils && typeof Lampa.Utils.copyTextToClipboard === 'function') {
                Lampa.Utils.copyTextToClipboard(report, success, failure);
                return;
            }
        }
        catch (error) {}

        try {
            if (window.navigator && navigator.clipboard &&
                typeof navigator.clipboard.writeText === 'function') {
                navigator.clipboard.writeText(report).then(success).catch(failure);
                return;
            }
        }
        catch (error) {}

        failure();
    }


    function simklSearchType(collection) {
        return collection === 'shows' ? 'tv' : (collection === 'anime' ? 'anime' : 'movie');
    }


    function simklSearchResultYearDifference(result, target) {
        var targetYear = parseInteger(target.item && target.item.year);
        var resultYear = parseInteger(result && result.year);
        if (!targetYear || !resultYear) return null;
        return Math.abs(resultYear - targetYear);
    }


    function simklSearchResultMatchesTarget(result, target) {
        if (!isObject(result)) return false;
        var yearDifference = simklSearchResultYearDifference(result, target);
        // Lampa and Simkl may use different release-year conventions for the same movie.
        // Allow only a one-year difference; the exact title and a unique Simkl ID remain mandatory.
        if (yearDifference === null || yearDifference > 1) return false;

        var resultTitles = [result.title];
        if (Array.isArray(result.all_titles)) resultTitles = resultTitles.concat(result.all_titles);
        var normalizedResults = resultTitles.map(normalizeSimklMatchTitle).filter(Boolean);
        var targetTitles = Array.isArray(target.alternateTitles) ? target.alternateTitles.slice() : [];
        if (target.item && target.item.title) targetTitles.push(target.item.title);
        return targetTitles.some(function (title) {
            var normalized = normalizeSimklMatchTitle(title);
            return normalized && normalizedResults.indexOf(normalized) >= 0;
        });
    }


    function resolveInitialSyncTargetBySimklSearch(target) {
        if (!target || !target.item || !target.item.year ||
            !Array.isArray(target.alternateTitles) || !target.alternateTitles.length) {
            return Promise.resolve(null);
        }

        var queryTitles = target.alternateTitles.slice(0, 4);
        var searchType = simklSearchType(target.collection);
        var index = 0;
        var ambiguous = false;

        function searchNext() {
            if (index >= queryTitles.length) {
                target.catalog_ambiguous = ambiguous;
                return Promise.resolve(null);
            }
            var queryTitle = queryTitles[index++];
            // Do not append Lampa's year to the query: that can hide the correct
            // Simkl record when the catalogs use adjacent release years.
            var query = queryTitle;
            var path = '/search/' + searchType + '?q=' + encodeURIComponent(query) +
                '&limit=50&extended=full';

            return simklApi.search(path).then(function (results) {
                if (!Array.isArray(results)) return searchNext();

                var matches = results.filter(function (result) {
                    return simklSearchResultMatchesTarget(result, target);
                });
                var candidatesById = {};
                matches.forEach(function (result) {
                    var ids = result && result.ids || {};
                    var id = ids.simkl_id || ids.simkl;
                    if (id === null || typeof id === 'undefined' || id === '') return;
                    var key = String(id);
                    var difference = simklSearchResultYearDifference(result, target);
                    if (!candidatesById[key] || difference < candidatesById[key].year_difference) {
                        candidatesById[key] = {
                            result: result,
                            year_difference: difference
                        };
                    }
                });

                var unique = Object.keys(candidatesById).map(function (key) {
                    return candidatesById[key];
                });
                if (unique.length) {
                    var bestDifference = Math.min.apply(null, unique.map(function (candidate) {
                        return candidate.year_difference;
                    }));
                    var best = unique.filter(function (candidate) {
                        return candidate.year_difference === bestDifference;
                    });

                    if (best.length > 1) {
                        ambiguous = true;
                        logEvent('WARN', 'favorites.initial_sync_title_search_ambiguous', {
                            collection: target.collection,
                            title: queryTitle,
                            year: target.item.year,
                            best_year_difference: bestDifference,
                            matches: best.map(function (candidate) {
                                var result = candidate.result;
                                return {
                                    title: cleanString(result.title || '', 180),
                                    year: result.year,
                                    year_difference: candidate.year_difference,
                                    simkl_id: result.ids && (result.ids.simkl_id || result.ids.simkl)
                                };
                            })
                        });
                        return searchNext();
                    }

                    var result = best[0].result;
                    var simklId = result.ids.simkl_id || result.ids.simkl;
                    var resolvedIds = cardIds({ ids: result.ids });
                    resolvedIds.simkl = simklId;
                    // Search results are authoritative. Do not retain the stale ID from Lampa.
                    target.item.ids = resolvedIds;
                    target.catalog_ambiguous = false;
                    target.simkl_search_match = {
                        simkl_id: simklId,
                        title: cleanString(result.title || '', 180),
                        year: parseInteger(result.year) || undefined,
                        year_difference: bestDifference
                    };
                    logEvent('INFO', 'favorites.initial_sync_title_search_resolved', {
                        collection: target.collection,
                        local_card: target.diagnostic || favoriteCardDiagnostic(target.card),
                        simkl_match: target.simkl_search_match,
                        matched_alias: queryTitle
                    });
                    return target.simkl_search_match;
                }

                return searchNext();
            }).catch(function (error) {
                logEvent('WARN', 'favorites.initial_sync_title_search_failed', {
                    collection: target.collection,
                    title: queryTitle,
                    year: target.item.year,
                    error: errorDetails(error)
                });
                var searchError = new Error(cleanString(error && error.message || error, 220));
                searchError.catalogSearchTarget = {
                    title: cleanString(target.diagnostic && target.diagnostic.title || target.item.title || queryTitle, 180),
                    year: parseInteger(target.item.year) || undefined
                };
                throw searchError;
            });
        }

        return searchNext();
    }


    function resolveInitialSyncTargetsByCatalog(targets, allEntries) {
        return mapSimklFavorites(targets, 3, function (target) {
            var existing = allEntries.some(function (entry) {
                return simklWatchlistEntryMatches(entry, target);
            });
            if (existing) return Promise.resolve();
            return resolveInitialSyncTargetBySimklSearch(target).then(function () {});
        });
    }


    function currentControllerName() {
        try {
            var controller = Lampa.Controller;
            if (!controller || typeof controller.enabled !== 'function') return '';
            var active = controller.enabled();
            return active && active.name ? String(active.name) : '';
        }
        catch (error) { return ''; }
    }


    function closeModalAndRestoreController(controllerName) {
        try {
            if (Lampa.Modal && typeof Lampa.Modal.close === 'function') Lampa.Modal.close();
        }
        catch (error) {
            logEvent('WARN', 'favorites.initial_sync_modal_close_failed', errorDetails(error));
        }
        if (!controllerName) return;
        try {
            if (Lampa.Controller && typeof Lampa.Controller.toggle === 'function') {
                Lampa.Controller.toggle(controllerName, true);
            }
        }
        catch (error) {
            logEvent('WARN', 'favorites.initial_sync_controller_restore_failed', {
                controller: controllerName, error: errorDetails(error)
            });
        }
    }


    function closeSettingsBeforeInitialSync() {
        var controller = Lampa.Controller;
        if (!controller || typeof controller.enabled !== 'function' ||
            typeof controller.toggle !== 'function') return false;
        var active = currentControllerName();
        if (active !== 'settings' && active !== 'settings_component') return false;
        try {
            controller.toggle('content', true);
            logEvent('INFO', 'favorites.initial_sync_settings_closed', {
                previous_controller: active, restored_controller: currentControllerName()
            });
            return true;
        }
        catch (error) {
            logEvent('WARN', 'favorites.initial_sync_settings_close_failed', errorDetails(error));
            return false;
        }
    }


    function showInitialSyncResult(summary, issues) {
        var titleKey = summary.failed > 0
            ? 'sync_result_title_failed'
            : (summary.skipped > 0 || summary.upload_not_found > 0
                ? 'sync_result_title_partial'
                : 'sync_result_title_success');
        var title = tr(titleKey);
        var returnController = currentControllerName() || 'content';
        var rows = [
            [tr('sync_result_lampa_total'), summary.local_total || 0],
            [tr('sync_result_supported'), summary.local_supported || 0],
            [tr('sync_result_uploaded'), summary.uploaded || 0],
            [tr('sync_result_matched'), summary.matched || 0],
            [tr('sync_result_conflicts_total'), summary.conflicts_total || 0],
            [tr('sync_result_conflicts_to_lampa'), summary.conflicts_to_lampa || 0],
            [tr('sync_result_conflicts_to_simkl'), summary.conflicts_to_simkl || 0],
            [tr('sync_result_imported'), summary.imported || 0],
            [tr('sync_result_not_found'), summary.upload_not_found || 0],
            [tr('sync_result_unsupported'), summary.local_unsupported || 0],
            [tr('sync_result_skipped'), summary.skipped || 0],
            [tr('sync_result_failed_count'), summary.failed || 0]
        ];
        var html = '<div class="bylampa-simkl-sync-result" style="line-height:1.5;padding:4px 2px;">';
        if (summary.failed > 0) {
            html += '<p style="margin:0 0 12px;">' + escapeHtml(tr('sync_result_retry_note')) + '</p>';
        }
        html += '<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:7px 18px;">';
        rows.forEach(function (row) {
            html += '<div>' + escapeHtml(row[0]) + '</div><div style="text-align:right;font-weight:600;">' +
                escapeHtml(row[1]) + '</div>';
        });
        html += '</div>';

        var problemList = Array.isArray(issues) ? issues : [];
        if (problemList.length) {
            html += '<h3 style="margin:18px 0 8px;">' + escapeHtml(tr('sync_result_problems')) +
                ' (' + problemList.length + ')</h3><ul style="margin:0;padding-left:22px;">';
            problemList.slice(0, 20).forEach(function (issue) {
                var label = cleanString(issue.title || tr('sync_result_problems'), 180);
                if (issue.year) label += ' (' + issue.year + ')';
                html += '<li style="margin:0 0 8px;"><strong>' + escapeHtml(label) + '</strong>';
                if (issue.reason) html += '<div style="opacity:.8;">' + escapeHtml(issue.reason) + '</div>';
                html += '</li>';
            });
            if (problemList.length > 20) {
                html += '<li>' + escapeHtml(tr('sync_result_more').replace('{count}', String(problemList.length - 20))) + '</li>';
            }
            html += '</ul>';
        }
        else {
            html += '<p style="margin:16px 0 0;">' + escapeHtml(tr('sync_result_no_problems')) + '</p>';
        }
        html += '</div>';

        try {
            if (Lampa.Modal && typeof Lampa.Modal.open === 'function') {
                Lampa.Modal.open({
                    title: title,
                    html: $(html),
                    size: 'large',
                    mask: true,
                    buttons_position: 'outside',
                    buttons: [{
                        name: tr('sync_result_copy'),
                        onSelect: function () {
                            copyInitialSyncReport(summary, issues);
                        }
                    }, {
                        name: tr('sync_result_close'),
                        onSelect: function () {
                            closeModalAndRestoreController(returnController);
                        }
                    }],
                    onBack: function () {
                        closeModalAndRestoreController(returnController);
                    }
                });
                return true;
            }
        }
        catch (error) {
            logEvent('WARN', 'favorites.initial_sync_result_modal_failed', errorDetails(error));
        }

        notify(title + '. ' + rows.map(function (row) {
            return row[0] + ': ' + row[1];
        }).join('; '));
        return false;
    }


    function countSyncResponseItems(group) {
        if (!isObject(group)) return 0;
        return ['movies', 'shows', 'anime'].reduce(function (total, collection) {
            return total + (Array.isArray(group[collection]) ? group[collection].length : 0);
        }, 0);
    }


    function responseItemIds(item) {
        if (!isObject(item)) return {};
        var media = item.movie || item.show || item.anime || item;
        return isObject(media.ids) ? media.ids : {};
    }


    function uploadInitialSyncTargets(targets, summary, issues) {
        if (!targets.length) return Promise.resolve();

        var payload = {};
        targets.forEach(function (target) {
            var item = {};
            Object.keys(target.item).forEach(function (key) { item[key] = target.item[key]; });
            if (item.ids && !Object.keys(item.ids).length) delete item.ids;
            item.to = 'plantowatch';
            if (!Array.isArray(payload[target.collection])) payload[target.collection] = [];
            payload[target.collection].push(item);
        });

        return simklApi.request('POST', '/sync/add-to-list', payload).then(function (result) {
            if (!isObject(result) || !isObject(result.added) || !isObject(result.not_found)) {
                throw new Error('Simkl returned an incomplete add-to-list response.');
            }

            var addedCount = countSyncResponseItems(result.added);
            var notFoundCount = countSyncResponseItems(result.not_found);
            summary.uploaded += addedCount;
            summary.upload_not_found += notFoundCount;
            summary.skipped += notFoundCount;

            ['movies', 'shows', 'anime'].forEach(function (collection) {
                var notFound = Array.isArray(result.not_found[collection]) ? result.not_found[collection] : [];
                notFound.forEach(function (entry) {
                    var ids = responseItemIds(entry);
                    var responseMedia = entry && (entry.movie || entry.show || entry.anime || entry);
                    var target = targets.find(function (candidate) {
                        return candidate.collection === collection && simklIdsMatch(candidate.item.ids, ids, candidate.collection, collection);
                    }) || targets.find(function (candidate) {
                        return candidate.collection === collection && simklTitleYearMatches(responseMedia, candidate);
                    });
                    var diagnostic = target && target.diagnostic || {};
                    var title = entry && (entry.title || entry.name) || diagnostic.title || '';
                    var year = parseInteger(entry && entry.year) || diagnostic.year || undefined;
                    var isConflictUpdate = Boolean(target && target.isConflict);
                    var issue = {
                        title: cleanString(title, 180),
                        year: year,
                        reason: isConflictUpdate ? tr('sync_issue_conflict_update_not_found') : tr('sync_issue_simkl_not_found')
                    };
                    if (isConflictUpdate) summary.failed++;
                    issues.push(issue);
                    logEvent('WARN', 'favorites.initial_sync_upload_not_found', {
                        collection: collection,
                        local_card: diagnostic,
                        title: issue.title,
                        year: year,
                        ids: copySimklIds(ids),
                        response: sanitizeDiagnosticValue(entry, 0, '')
                    });
                });
            });

            var accountedCount = addedCount + notFoundCount;
            if (accountedCount !== targets.length) {
                summary.failed++;
                targets.forEach(function (target) {
                    var hasNotFound = ['movies', 'shows', 'anime'].some(function (collection) {
                        var entries = Array.isArray(result.not_found[collection]) ? result.not_found[collection] : [];
                        return entries.some(function (entry) {
                            return target.collection === collection && simklIdsMatch(target.item.ids, responseItemIds(entry), target.collection, collection);
                        });
                    });
                    if (!hasNotFound) {
                        issues.push({
                            title: target.diagnostic && target.diagnostic.title || target.item.title || '',
                            year: target.diagnostic && target.diagnostic.year || target.item.year,
                            reason: tr('sync_issue_unaccounted')
                        });
                    }
                });
                logEvent('ERROR', 'favorites.initial_sync_upload_response_mismatch', {
                    attempted: targets.length,
                    added: addedCount,
                    not_found: notFoundCount,
                    response: sanitizeDiagnosticValue(result, 0, '')
                });
            }

            logEvent('INFO', 'favorites.initial_sync_upload_result', {
                attempted: targets.length,
                added: addedCount,
                not_found: notFoundCount,
                response: sanitizeDiagnosticValue(result, 0, '')
            });
        }).catch(function (error) {
            summary.failed++;
            logEvent('ERROR', 'favorites.initial_sync_upload_failed', {
                attempted: targets.length,
                error: errorDetails(error)
            });
            targets.forEach(function (target) {
                issues.push({
                    title: target.diagnostic && target.diagnostic.title || target.item.title || '',
                    year: target.diagnostic && target.diagnostic.year || target.item.year,
                    reason: tr('sync_issue_upload_failed').replace('{error}', cleanString(error && error.message || error, 180))
                });
            });
        });
    }



    function simklStatusLabel(status) {
        var labels = {
            watching: tr('status_watching'),
            plantowatch: tr('status_planned'),
            completed: tr('status_completed'),
            hold: tr('status_on_hold'),
            dropped: tr('status_dropped')
        };
        return labels[status] || cleanString(status || '', 80) || String(status || '');
    }


    function buildInitialSyncConflictHtml(conflicts) {
        var total = conflicts.length;
        var countText = tr('sync_conflict_selected_count').replace('{selected}', '0').replace('{total}', String(total));
        var html = '<div class="bylampa-simkl-conflicts">';
        html += '<style>';
        html += '.bylampa-simkl-conflicts{line-height:1.35;padding:4px 2px;}';
        html += '.bylampa-simkl-conflict-topline{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:2px 0 8px;}';
        html += '.bylampa-simkl-conflict-bulk-heading{font-size:.92em;font-weight:600;opacity:.85;}';
        html += '.bylampa-simkl-conflict-count{white-space:nowrap;padding:5px 10px;border-radius:18px;background:rgba(127,127,127,.16);font-size:.86em;}';
        html += '.bylampa-simkl-conflict-description{margin:0 0 10px;opacity:.8;font-size:.92em;}';
        html += '.bylampa-simkl-conflict-bulk{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px;}';
        html += '.bylampa-simkl-conflict-bulk .selector{flex:1 1 210px;min-width:170px;padding:9px 12px;border:1px solid rgba(127,127,127,.48);border-radius:8px;text-align:center;font-weight:600;}';
        html += '.bylampa-simkl-conflict-list{display:flex;flex-direction:column;gap:10px;}';
        html += '.bylampa-simkl-conflict-card{padding:11px 12px;border:1px solid rgba(127,127,127,.35);border-radius:9px;background:rgba(127,127,127,.055);}';
        html += '.bylampa-simkl-conflict-card-header{display:flex;align-items:center;gap:9px;margin:0 0 9px;}';
        html += '.bylampa-simkl-conflict-number{display:inline-flex;align-items:center;justify-content:center;flex:0 0 26px;height:26px;border-radius:50%;background:rgba(127,127,127,.18);font-size:.84em;font-weight:700;}';
        html += '.bylampa-simkl-conflict-title{font-weight:600;min-width:0;overflow-wrap:anywhere;}';
        html += '.bylampa-simkl-conflict-statuses{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 9px;}';
        html += '.bylampa-simkl-conflict-status{display:inline-flex;gap:5px;align-items:center;padding:4px 8px;border-radius:6px;background:rgba(127,127,127,.13);font-size:.83em;}';
        html += '.bylampa-simkl-conflict-choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}';
        html += '.bylampa-simkl-conflict-choice{min-width:0;padding:8px 10px;border:1px solid rgba(127,127,127,.45);border-radius:7px;}';
        html += '.bylampa-simkl-conflict-choice-label{display:block;font-weight:700;margin:0 0 3px;}';
        html += '.bylampa-simkl-conflict-choice-effect{display:block;font-size:.82em;line-height:1.3;opacity:.78;}';
        html += '.bylampa-simkl-conflict-choice.selected,.bylampa-simkl-conflict-action.selected{border:2px solid currentColor!important;background:rgba(128,128,128,.22);padding:7px 9px;}';
        html += '.bylampa-simkl-conflict-choice.selected .bylampa-simkl-conflict-choice-label:after{content:" ✓";}';
        html += '@media(max-width:560px){.bylampa-simkl-conflict-choices{grid-template-columns:1fr;}.bylampa-simkl-conflict-bulk .selector{flex-basis:100%;}}';
        html += '</style>';
        html += '<div class="bylampa-simkl-conflict-topline"><div class="bylampa-simkl-conflict-bulk-heading">' + escapeHtml(tr('sync_conflict_bulk_heading')) + '</div><div class="bylampa-simkl-conflict-count">' + escapeHtml(countText) + '</div></div>';
        html += '<p class="bylampa-simkl-conflict-description">' + escapeHtml(tr('sync_conflict_description')) + '</p>';
        html += '<div class="bylampa-simkl-conflict-bulk">';
        html += '<div class="selector bylampa-simkl-conflict-action" data-sync-action="bulk" data-choice="lampa" tabindex="0">' + escapeHtml(tr('sync_conflict_bulk_lampa')) + '</div>';
        html += '<div class="selector bylampa-simkl-conflict-action" data-sync-action="bulk" data-choice="simkl" tabindex="0">' + escapeHtml(tr('sync_conflict_bulk_simkl')) + '</div></div>';
        html += '<div class="bylampa-simkl-conflict-list">';
        conflicts.forEach(function (conflict, index) {
            var diagnostic = conflict.target.diagnostic || {};
            var title = cleanString(diagnostic.title || conflict.media.title || conflict.media.name || '', 180);
            if (diagnostic.year) title += ' (' + diagnostic.year + ')';
            var simklStatus = simklStatusLabel(conflict.entry.status);
            html += '<div class="bylampa-simkl-conflict-card" data-conflict-row="' + index + '">';
            html += '<div class="bylampa-simkl-conflict-card-header"><span class="bylampa-simkl-conflict-number">' + String(index + 1) + '</span><div class="bylampa-simkl-conflict-title">' + escapeHtml(title) + '</div></div>';
            html += '<div class="bylampa-simkl-conflict-statuses">';
            html += '<span class="bylampa-simkl-conflict-status">' + escapeHtml(tr('sync_conflict_lampa_status')) + '</span>';
            html += '<span class="bylampa-simkl-conflict-status">' + escapeHtml(tr('sync_conflict_simkl_status').replace('{status}', simklStatus)) + '</span></div>';
            html += '<div class="bylampa-simkl-conflict-choices">';
            html += '<div class="selector bylampa-simkl-conflict-choice" data-sync-action="choice" data-conflict-index="' + index + '" data-choice="lampa" tabindex="0"><span class="bylampa-simkl-conflict-choice-label">' + escapeHtml(tr('sync_conflict_lampa_choice')) + '</span><span class="bylampa-simkl-conflict-choice-effect">' + escapeHtml(tr('sync_conflict_lampa_effect')) + '</span></div>';
            html += '<div class="selector bylampa-simkl-conflict-choice" data-sync-action="choice" data-conflict-index="' + index + '" data-choice="simkl" tabindex="0"><span class="bylampa-simkl-conflict-choice-label">' + escapeHtml(tr('sync_conflict_simkl_choice')) + '</span><span class="bylampa-simkl-conflict-choice-effect">' + escapeHtml(tr('sync_conflict_simkl_effect')) + '</span></div>';
            html += '</div></div>';
        });
        html += '</div></div>';
        return html;
    }

    function showInitialSyncConflictResolver(conflicts) {
        if (!conflicts.length) return Promise.resolve([]);
        if (!Lampa.Modal || typeof Lampa.Modal.open !== 'function') {
            return Promise.reject(new Error('Lampa conflict-resolution dialog is unavailable.'));
        }

        return new Promise(function (resolve, reject) {
            var choices = {};
            var settled = false;
            var returnController = currentControllerName() || 'content';
            var content = $(buildInitialSyncConflictHtml(conflicts));

            function closeWith(result) {
                if (settled) return;
                settled = true;
                closeModalAndRestoreController(returnController);
                resolve(result);
            }

            function updateSelectionUi() {
                var selected = Object.keys(choices).filter(function (key) { return key !== '__bulk'; }).length;
                conflicts.forEach(function (conflict, index) {
                    ['lampa', 'simkl'].forEach(function (choice) {
                        content.find('[data-sync-action="choice"][data-conflict-index="' + index + '"][data-choice="' + choice + '"]').toggleClass('selected', choices[index] === choice);
                    });
                });
                ['lampa', 'simkl'].forEach(function (choice) {
                    content.find('[data-sync-action="bulk"][data-choice="' + choice + '"]').toggleClass('selected', choices.__bulk === choice);
                });
                content.find('.bylampa-simkl-conflict-count').text(
                    tr('sync_conflict_selected_count').replace('{selected}', String(selected)).replace('{total}', String(conflicts.length))
                );
            }

            function applyChoices() {
                var selected = conflicts.filter(function (conflict, index) {
                    return choices[index] === 'lampa' || choices[index] === 'simkl';
                }).length;
                if (selected < conflicts.length) {
                    notify(tr('sync_conflict_choose_all'));
                    return;
                }
                var decisions = conflicts.map(function (conflict, index) {
                    return { index: index, choice: choices[index] };
                });
                closeWith(decisions);
            }

            var options = {
                title: tr('sync_conflict_title') + ' (' + conflicts.length + ')',
                html: content,
                size: 'full',
                mask: true,
                buttons_position: 'outside',
                onSelect: function (element) {
                    var action = element && typeof element.attr === 'function' ? element.attr('data-sync-action') : '';
                    var choice = element && typeof element.attr === 'function' ? element.attr('data-choice') : '';
                    if (action === 'apply') {
                        applyChoices();
                        return;
                    }
                    if (action === 'bulk' && (choice === 'lampa' || choice === 'simkl')) {
                        choices = { __bulk: choice };
                        conflicts.forEach(function (conflict, index) { choices[index] = choice; });
                        updateSelectionUi();
                        return;
                    }
                    if (action === 'choice' && (choice === 'lampa' || choice === 'simkl')) {
                        var index = parseInteger(element.attr('data-conflict-index'));
                        if (index === null || index < 0 || index >= conflicts.length) return;
                        choices[index] = choice;
                        updateSelectionUi();
                    }
                },
                buttons: [{
                    name: tr('sync_conflict_apply'),
                    onSelect: applyChoices
                }, {
                    name: tr('sync_conflict_cancel'),
                    onSelect: function () { closeWith(null); }
                }],
                onBack: function () { closeWith(null); }
            };

            try {
                Lampa.Modal.open(options);
                logEvent('INFO', 'favorites.initial_sync_conflict_resolver_opened', {
                    conflict_count: conflicts.length
                });
            }
            catch (error) {
                settled = true;
                reject(error);
            }
        });
    }

    function resetInitialSyncFlag() {
        if (!simklApi.isConnected()) {
            notify(tr('initial_sync_not_connected'));
            return;
        }

        var accountId = currentSimklAccountId();
        if (!accountId) {
            notify(tr('initial_sync_not_connected'));
            return;
        }

        if (favoritesSyncState.promise) {
            notify(tr('reset_initial_sync_busy'));
            return;
        }

        if (!Lampa.Modal || typeof Lampa.Modal.open !== 'function') {
            notify(tr('reset_initial_sync_confirmation_unavailable'));
            return;
        }

        var state;
        try {
            state = simklFavoritesState();
        }
        catch (error) {
            notify(cleanString(error && error.message || error, 220));
            return;
        }

        if (!state.initial_sync_completed_at) {
            notify(tr('reset_initial_sync_not_done'));
            return;
        }

        var returnController = currentControllerName() || 'settings_component';
        var warning = $('<div style="line-height:1.6;padding:0.5em 0.2em;"></div>')
            .text(tr('reset_initial_sync_warning'));

        try {
            Lampa.Modal.open({
                title: tr('reset_initial_sync_confirm_title'),
                html: warning,
                size: 'large',
                mask: true,
                buttons: [
                    {
                        name: tr('reset_initial_sync_cancel_action'),
                        onSelect: function () {
                            closeModalAndRestoreController(returnController);
                        }
                    },
                    {
                        name: tr('reset_initial_sync_confirm_action'),
                        onSelect: function () {
                            closeModalAndRestoreController(returnController);
                            if (currentSimklAccountId() !== accountId) {
                                notify(tr('reset_initial_sync_account_changed'));
                                return;
                            }
                            if (favoritesSyncState.promise) {
                                notify(tr('reset_initial_sync_busy'));
                                return;
                            }

                            var currentState;
                            try {
                                currentState = simklFavoritesState();
                            }
                            catch (error) {
                                notify(cleanString(error && error.message || error, 220));
                                return;
                            }
                            if (!currentState.initial_sync_completed_at) {
                                notify(tr('reset_initial_sync_not_done'));
                                return;
                            }

                            var previousCompletedAt = currentState.initial_sync_completed_at;
                            currentState.initial_sync_completed_at = '';
                            currentState.initial_sync_account_id = '';
                            if (!saveSimklFavoritesState(currentState)) {
                                notify(tr('reset_initial_sync_failed'));
                                return;
                            }

                            ['shows', 'movies', 'anime'].forEach(function (collection) {
                                clearSimklWatchlistCache({ collection: collection });
                            });
                            favoritesSyncState.syncedAt = 0;

                            logEvent('WARN', 'favorites.initial_sync_reset_by_user', {
                                account_id: accountId,
                                previous_completed_at: previousCompletedAt,
                                retained_link_count: Object.keys(currentState.links || {}).length,
                                retained_suppressed_count: currentState.suppressed.length
                            });
                            notify(tr('reset_initial_sync_done'));
                        }
                    }
                ],
                onBack: function () {
                    closeModalAndRestoreController(returnController);
                }
            });
        }
        catch (error) {
            logEvent('WARN', 'favorites.initial_sync_reset_confirmation_failed', {
                message: cleanString(error && error.message, 180)
            });
            notify(tr('reset_initial_sync_confirmation_unavailable'));
        }
    }


    function runInitialSync() {
        if (!simklApi.isConnected()) {
            notify(tr('initial_sync_not_connected'));
            return;
        }

        if (!simklApi.isSearchAvailable()) {
            notify(tr('main_plugin_search_api_missing'));
            return;
        }

        var accountId = currentSimklAccountId();
        if (!accountId) {
            notify(tr('initial_sync_not_connected'));
            return;
        }

        var state;
        try {
            state = simklFavoritesState();
        }
        catch (error) {
            notify(cleanString(error && error.message || error, 220));
            return;
        }

        if (state.initial_sync_completed_at &&
            (parseInteger(state.initial_sync_revision) || 0) < INITIAL_SYNC_REVISION) {
            logEvent('WARN', 'favorites.initial_sync_revision_reset', {
                account_id: accountId,
                previous_revision: state.initial_sync_revision || 0
            });
            state.initial_sync_completed_at = '';
            state.initial_sync_account_id = '';
            saveSimklFavoritesState(state);
        }

        if (state.initial_sync_completed_at) {
            notify(tr('initial_sync_already_done'));
            return;
        }

        if (favoritesSyncState.accountId !== accountId) {
            favoritesSyncState.accountId = accountId;
            favoritesSyncState.syncedAt = 0;
            favoritesSyncState.promise = null;
        }
        if (favoritesSyncState.promise) return;
        closeSettingsBeforeInitialSync();
        ensureSimklWatchlistCacheAccount();

        var collections = ['shows', 'movies', 'anime'];
        var library = {};
        var summary = {
            local_total: 0,
            local_supported: 0,
            local_unsupported: 0,
            uploaded: 0,
            upload_not_found: 0,
            imported: 0,
            matched: 0,
            conflicts_total: 0,
            conflicts_to_lampa: 0,
            conflicts_to_simkl: 0,
            skipped: 0,
            failed: 0
        };
        var issues = [];
        var cancelled = false;
        var localCards = favoriteCards();
        var localTargets = [];
        summary.local_total = localCards.length;

        localCards.forEach(function (card) {
            try {
                var target = simklWatchlistTarget(card);
                target.card = card;
                target.diagnostic = favoriteCardDiagnostic(card);
                if (!localTargets.some(function (item) {
                    return item.collection === target.collection && simklIdsMatch(item.item.ids, target.item.ids, item.collection, target.collection);
                })) {
                    localTargets.push(target);
                }
                else {
                    logEvent('DEBUG', 'favorites.initial_sync_local_duplicate', {
                        card: target.diagnostic,
                        reason: 'duplicate_external_ids_in_lampa_watch_later'
                    });
                }
            }
            catch (error) {
                summary.skipped++;
                summary.local_unsupported++;
                var skippedCard = favoriteCardDiagnostic(card);
                issues.push({
                    title: skippedCard.title,
                    year: skippedCard.year,
                    reason: tr('sync_issue_no_external_id')
                });
                logEvent('DEBUG', 'favorites.initial_sync_local_item_skipped', {
                    card: skippedCard,
                    skip_reason: cleanString(error && error.message || error, 180)
                });
            }
        });
        summary.local_supported = localTargets.length;

        logEvent('INFO', 'favorites.initial_sync_started', {
            account_id: accountId,
            local_total_count: summary.local_total,
            local_count: summary.local_supported,
            local_without_supported_ids: summary.local_unsupported
        });

        var initialActivities = null;
        var request = simklApi.request('GET', '/sync/activities').then(function (activities) {
            if (!isObject(activities)) {
                throw new Error('Simkl activities response is invalid.');
            }
            initialActivities = activities;

            // Phase 1: take one global snapshot, then pull each collection sequentially.
            // Keep all results in memory until every full pull has succeeded.
            return collections.reduce(function (promise, collection) {
                return promise.then(function () {
                    return simklApi.request('GET', '/sync/all-items/' + collection).then(function (response) {
                        library[collection] = response && Array.isArray(response[collection])
                            ? response[collection]
                            : [];
                    });
                });
            }, Promise.resolve());
        });

        favoritesSyncState.promise = request.then(function () {
            var allEntries = [];
            collections.forEach(function (collection) {
                (library[collection] || []).forEach(function (entry) {
                    var media = simklFavoriteMedia(entry);
                    if (media) allEntries.push({ collection: collection, entry: entry, media: media });
                });
            });

            return resolveInitialSyncTargetsByCatalog(localTargets, allEntries).then(function () {
            var uploads = [];
            var conflicts = [];
            localTargets.forEach(function (target) {
                var match = null;
                for (var i = 0; i < allEntries.length; i++) {
                    if (simklWatchlistEntryMatches(allEntries[i].entry, target)) {
                        match = allEntries[i];
                        break;
                    }
                }
                if (!match) uploads.push(target);
                else if (match.entry.status === 'plantowatch') {
                    var matchedKey = simklFavoriteKey(match.collection, match.entry);
                    saveSimklFavoriteLocalLink(state, matchedKey, match, target);
                    summary.matched++;
                    logEvent('INFO', 'favorites.initial_sync_local_matched', {
                        collection: target.collection,
                        local_card: target.diagnostic,
                        simkl_item: {
                            simkl_id: simklItemKey(match.entry),
                            title: cleanString(match.media.title || match.media.name || '', 180),
                            year: parseInteger(match.media.year) || undefined,
                            ids: copySimklIds(match.media.ids),
                            status: match.entry.status
                        }
                    });
                }
                else {
                    var conflictKey = simklFavoriteKey(match.collection, match.entry);
                    saveSimklFavoriteLocalLink(state, conflictKey, match, target);
                    conflicts.push({ target: target, collection: match.collection, entry: match.entry, media: match.media });
                    summary.conflicts_total++;
                    logEvent('WARN', 'favorites.initial_sync_conflict_detected', {
                        collection: match.collection,
                        local_card: target.diagnostic,
                        lampa_status: 'plantowatch',
                        simkl_item: {
                            simkl_id: simklItemKey(match.entry),
                            title: cleanString(match.media.title || match.media.name || '', 180),
                            year: parseInteger(match.media.year) || undefined,
                            ids: copySimklIds(match.media.ids),
                            status: match.entry.status
                        }
                    });
                }
            });

            return showInitialSyncConflictResolver(conflicts).then(function (decisions) {
                if (decisions === null) {
                    cancelled = true;
                    logEvent('INFO', 'favorites.initial_sync_conflict_resolution_cancelled', { conflict_count: conflicts.length });
                    return;
                }
                var conflictUploads = [];
                decisions.forEach(function (decision) {
                    var conflict = conflicts[decision.index];
                    if (!conflict) return;
                    var conflictIds = conflict.media && conflict.media.ids || conflict.target.item.ids;
                    if (decision.choice === 'lampa') {
                        conflict.target.collection = conflict.collection;
                        conflict.target.isConflict = true;
                        conflictUploads.push(conflict.target);
                        summary.conflicts_to_lampa++;
                        logEvent('INFO', 'favorites.initial_sync_conflict_resolved', {
                            choice: 'lampa', collection: conflict.collection, ids: copySimklIds(conflictIds),
                            previous_simkl_status: conflict.entry.status, new_simkl_status: 'plantowatch',
                            title: cleanString(conflict.media.title || conflict.media.name || conflict.target.diagnostic.title || '', 180)
                        });
                    }
                    else if (decision.choice === 'simkl') {
                        try {
                            favoriteMutation('remove', conflict.target.card);
                            Object.keys(state.links).forEach(function (key) {
                                var link = state.links[key];
                                if (link && link.collection === conflict.collection && simklIdsMatch(link.ids || {}, conflictIds, link.collection, conflict.collection)) delete state.links[key];
                            });
                            summary.conflicts_to_simkl++;
                            logEvent('INFO', 'favorites.initial_sync_conflict_resolved', {
                                choice: 'simkl', collection: conflict.collection, ids: copySimklIds(conflictIds),
                                simkl_status: conflict.entry.status, lampa_action: 'removed_from_watch_later',
                                title: cleanString(conflict.media.title || conflict.media.name || conflict.target.diagnostic.title || '', 180)
                            });
                        }
                        catch (error) {
                            summary.failed++;
                            issues.push({
                                title: conflict.target.diagnostic.title,
                                year: conflict.target.diagnostic.year,
                                reason: tr('sync_issue_conflict_remove_failed').replace('{error}', cleanString(error && error.message || error, 180))
                            });
                            logEvent('ERROR', 'favorites.initial_sync_conflict_local_remove_failed', {
                                ids: copySimklIds(conflictIds), error: errorDetails(error)
                            });
                        }
                    }
                });
                uploads = uploads.concat(conflictUploads);
                return uploadInitialSyncTargets(uploads, summary, issues).then(function () {
                var planItems = [];
                allEntries.forEach(function (item) {
                    if (item.entry.status !== 'plantowatch') return;
                    var key = simklFavoriteKey(item.collection, item.entry);
                    if (!key) {
                        summary.skipped++;
                        var noSimklIdTitle = cleanString(item.media.title || item.media.name || '', 180);
                        issues.push({
                            title: noSimklIdTitle,
                            year: parseInteger(item.media.year) || undefined,
                            reason: tr('sync_issue_missing_simkl_id')
                        });
                        logEvent('DEBUG', 'favorites.initial_sync_simkl_item_skipped', {
                            collection: item.collection,
                            simkl_item: {
                                title: noSimklIdTitle,
                                year: parseInteger(item.media.year) || undefined,
                                ids: copySimklIds(item.media.ids),
                                status: item.entry.status
                            },
                            skip_reason: 'missing_simkl_id'
                        });
                        return;
                    }
                    planItems.push({
                        collection: item.collection,
                        entry: item.entry,
                        media: item.media,
                        key: key
                    });
                });

                return mapSimklFavorites(planItems, 3, function (item) {
                    var existing = findSimklFavoriteCardByLink(state.links[item.key], favoriteCards(), item.media) ||
                        findSimklFavoriteCard(item.media, item.collection, favoriteCards());
                    if (existing) {
                        state.links[item.key] = {
                            collection: item.collection,
                            ids: copySimklIds(item.media.ids),
                            title_keys: favoriteTitleKeysForLink(item.media, existing),
                            year: mediaYear(item.media) || mediaYear(existing) || null,
                            lampa_collection: lampaFavoriteCollection(existing),
                            poster_path: cleanString(existing.poster_path || '', 500),
                            poster_checked_at: 0,
                            lampa_id: existing.id,
                            imported: false
                        };
                        return;
                    }

                    if (isSimklFavoriteSuppressed(state, item.media, item.collection)) {
                        summary.skipped++;
                        var suppressedTitle = cleanString(item.media.title || item.media.name || '', 180);
                        issues.push({
                            title: suppressedTitle,
                            year: parseInteger(item.media.year) || undefined,
                            reason: tr('sync_issue_locally_hidden')
                        });
                        logEvent('INFO', 'favorites.initial_sync_simkl_item_suppressed', {
                            collection: item.collection,
                            simkl_item: {
                                simkl_id: simklItemKey(item.entry),
                                title: suppressedTitle,
                                year: parseInteger(item.media.year) || undefined,
                                ids: copySimklIds(item.media.ids),
                                status: item.entry.status
                            },
                            skip_reason: 'locally_hidden_by_user'
                        });
                        return;
                    }

                    return resolveSimklFavoriteCard(item).then(function (card) {
                        var current = findSimklFavoriteCard(item.media, item.collection, favoriteCards());
                        if (current) {
                            state.links[item.key] = {
                                collection: item.collection,
                                ids: copySimklIds(item.media.ids),
                                title_keys: favoriteTitleKeysForLink(item.media, current),
                                year: mediaYear(item.media) || mediaYear(current) || null,
                                lampa_collection: lampaFavoriteCollection(current),
                                poster_path: cleanString(current.poster_path || '', 500),
                                poster_checked_at: 0,
                                lampa_id: current.id,
                                imported: false
                            };
                            return;
                        }

                        var idCollision = findFavoriteCardIdCollision(card, favoriteCards());
                        if (idCollision) {
                            return queueRemoteFavoriteIdCollisionDialog(card, idCollision).then(function (choice) {
                                if (choice === 'keep') {
                                    addSimklFavoriteSuppression(state, item.collection, item.media.ids, true);
                                    summary.skipped++;
                                    issues.push({
                                        title: cleanString(item.media.title || item.media.name || '', 180),
                                        year: parseInteger(item.media.year) || undefined,
                                        reason: tr('sync_issue_id_collision_kept')
                                    });
                                    logEvent('INFO', 'favorites.initial_sync_id_collision_kept', {
                                        collection: item.collection,
                                        simkl_id: simklItemKey(item.entry),
                                        existing: favoriteCardDiagnostics(idCollision),
                                        skipped: favoriteCardDiagnostics(card)
                                    });
                                    return;
                                }
                                if (choice !== 'replace') {
                                    summary.failed++;
                                    summary.skipped++;
                                    issues.push({
                                        title: cleanString(item.media.title || item.media.name || '', 180),
                                        year: parseInteger(item.media.year) || undefined,
                                        reason: tr('sync_issue_id_collision_deferred')
                                    });
                                    logEvent('WARN', 'favorites.initial_sync_id_collision_deferred', {
                                        collection: item.collection,
                                        simkl_id: simklItemKey(item.entry),
                                        existing: favoriteCardDiagnostics(idCollision),
                                        target: favoriteCardDiagnostics(card)
                                    });
                                    return;
                                }

                                return replaceFavoriteCardConfirmed(idCollision, card).then(function () {
                                    state.links[item.key] = {
                                        collection: item.collection,
                                        ids: copySimklIds(item.media.ids),
                                        title_keys: favoriteTitleKeysForLink(item.media, card),
                                        year: mediaYear(item.media) || mediaYear(card) || null,
                                        lampa_collection: lampaFavoriteCollection(card),
                                        poster_path: cleanString(card.poster_path || '', 500),
                                        poster_checked_at: 0,
                                        lampa_id: card.id,
                                        imported: true
                                    };
                                    summary.imported++;
                                    logEvent('INFO', 'favorites.initial_sync_id_collision_replaced', {
                                        collection: item.collection,
                                        simkl_id: simklItemKey(item.entry),
                                        replaced: favoriteCardDiagnostics(idCollision),
                                        imported: favoriteCardDiagnostics(card)
                                    });
                                }).catch(function (replaceError) {
                                    summary.failed++;
                                    summary.skipped++;
                                    issues.push({
                                        title: cleanString(item.media.title || item.media.name || '', 180),
                                        year: parseInteger(item.media.year) || undefined,
                                        reason: tr('sync_issue_import_failed').replace('{error}', cleanString(replaceError && replaceError.message || replaceError, 180))
                                    });
                                    logEvent('ERROR', 'favorites.initial_sync_id_collision_replace_failed', {
                                        collection: item.collection,
                                        simkl_id: simklItemKey(item.entry),
                                        replacement_restored: replaceError && replaceError.replacementRestored === true,
                                        rollback_failed: replaceError && replaceError.rollbackFailed === true,
                                        error: errorDetails(replaceError)
                                    });
                                });
                            });
                        }

                        favoriteMutation('add', card);
                        state.links[item.key] = {
                            collection: item.collection,
                            ids: copySimklIds(item.media.ids),
                            title_keys: favoriteTitleKeysForLink(item.media, card),
                            year: mediaYear(item.media) || mediaYear(card) || null,
                            lampa_collection: lampaFavoriteCollection(card),
                            poster_path: cleanString(card.poster_path || '', 500),
                            poster_checked_at: 0,
                            lampa_id: card.id,
                            imported: true
                        };
                        summary.imported++;
                        logEvent('INFO', 'favorites.initial_sync_imported', {
                            collection: item.collection,
                            simkl_id: simklItemKey(item.entry),
                            title: cleanString(item.media.title || item.media.name || card.title || card.name || '', 180),
                            year: parseInteger(item.media.year) || mediaYear(card) || undefined,
                            ids: copySimklIds(item.media.ids),
                            lampa_id: card.id,
                            lampa_card: favoriteCardDiagnostic(card)
                        });
                    }).catch(function (error) {
                        summary.failed++;
                        summary.skipped++;
                        var failedTitle = cleanString(item.media.title || item.media.name || '', 180);
                        issues.push({
                            title: failedTitle,
                            year: parseInteger(item.media.year) || undefined,
                            reason: tr('sync_issue_import_failed').replace('{error}', cleanString(error && error.message || error, 180))
                        });
                        logEvent('WARN', 'favorites.initial_sync_import_failed', {
                            collection: item.collection,
                            simkl_id: simklItemKey(item.entry),
                            title: failedTitle,
                            year: parseInteger(item.media.year) || undefined,
                            ids: copySimklIds(item.media.ids),
                            error: errorDetails(error)
                        });
                    });
                });
                });
            });
            });
        }).then(function () {
            if (cancelled) {
                collections.forEach(function (collection) {
                    clearSimklWatchlistCache({ collection: collection });
                });
                favoritesSyncState.syncedAt = 0;
                logEvent('INFO', 'favorites.initial_sync_cancelled', summary);
                notify(tr('sync_conflicts_cancelled'));
                return summary;
            }
            if (summary.failed === 0) {
                state.initial_sync_completed_at = new Date().toISOString();
                state.initial_sync_account_id = accountId;
                state.initial_sync_revision = INITIAL_SYNC_REVISION;
                saveInitialSimklWatchlistCache(library, initialActivities);
            }
            else {
                collections.forEach(function (collection) {
                    clearSimklWatchlistCache({ collection: collection });
                });
                var incompleteCache = simklWatchlistCache();
                delete incompleteCache.remote_activity_snapshot;
                Lampa.Storage.set(SIMKL_WATCHLIST_CACHE_KEY, incompleteCache);
                favoritesSyncState.syncedAt = 0;
            }
            saveSimklFavoritesState(state);

            logEvent('INFO', 'favorites.initial_sync_completed', summary);
            showInitialSyncResult(summary, issues);
            return summary;
        }).catch(function (error) {
            summary.failed++;
            var failedSearchTarget = error && error.catalogSearchTarget || {};
            issues.push({
                title: cleanString(failedSearchTarget.title || '', 180),
                year: parseInteger(failedSearchTarget.year) || undefined,
                reason: cleanString(error && error.message || error, 220)
            });
            logEvent('ERROR', 'favorites.initial_sync_failed', errorDetails(error));
            showInitialSyncResult(summary, issues);
            throw error;
        }).then(function (result) {
            favoritesSyncState.promise = null;
            return result;
        }, function (error) {
            favoritesSyncState.promise = null;
            throw error;
        });

        return favoritesSyncState.promise;
    }


    function mapSimklFavorites(items, limit, mapper) {
        var index = 0;
        var workers = [];

        function worker() {
            var current = index++;
            if (current >= items.length) return Promise.resolve();
            return Promise.resolve().then(function () {
                return mapper(items[current]);
            }).then(worker);
        }

        for (var i = 0; i < Math.min(limit, items.length); i++) workers.push(worker());
        return Promise.all(workers);
    }


    function onLampaFavoriteAdded(event) {
        if (favoriteMutationDepth || !event || event.where !== 'wath') return;

        var target;
        try {
            target = simklWatchlistTarget(event.card);
        }
        catch (error) {
            logEvent('DEBUG', 'favorites.local_add_without_simkl_ids', {
                message: cleanString(error && error.message || error, 160)
            });
            return;
        }

        if (!simklApi.isConnected()) return;

        try {
            var state = simklFavoritesState();
            clearSimklFavoriteSuppression(state, target.item.ids, target.collection);
            saveSimklFavoritesState(state);
        }
        catch (error) {}

        var cached = findCachedSimklEntry(target);
        var collection = cached ? cached.collection : target.collection;
        var item = {};
        Object.keys(target.item).forEach(function (key) { item[key] = target.item[key]; });
        if (item.ids && !Object.keys(item.ids).length) delete item.ids;
        item.to = 'plantowatch';

        var payload = {};
        payload[collection] = [item];

        logEvent('INFO', 'favorites.local_add_to_simkl_started', {
            collection: collection,
            ids: target.item.ids
        });

        simklApi.request('POST', '/sync/add-to-list', payload).then(function (result) {
            clearSimklWatchlistCache({ collection: collection });
            favoritesSyncState.syncedAt = 0;
            logEvent('INFO', 'favorites.local_add_to_simkl_succeeded', {
                collection: collection,
                result: pick(result, ['added', 'not_found', 'already_in_list'])
            });
        }).catch(function (error) {
            logEvent('WARN', 'favorites.local_add_to_simkl_failed', {
                collection: collection,
                http_status: error.status || 0,
                api_code: error.apiCode || '',
                message: cleanString(error && error.message || error, 180)
            });
            notify(tr('favorites_to_simkl_failed') + cleanString(error && error.message || error, 180));
        });
    }


    function onLampaFavoriteRemoved(event) {
        if (favoriteMutationDepth || !event || event.where !== 'wath' || event.method !== 'id') return;

        var target;
        try {
            target = simklWatchlistTarget(event.card);
        }
        catch (error) {
            return;
        }

        var state;
        try {
            state = simklFavoritesState();
        }
        catch (error) {
            return;
        }

        var active = false;
        var removedLinks = [];
        Object.keys(state.links).forEach(function (key) {
            var link = state.links[key];
            if (!link || (link.collection && link.collection !== target.collection)) return;
            var sameCard = link.lampa_id !== null &&
                typeof link.lampa_id !== 'undefined' &&
                String(link.lampa_id) === String(event.card && event.card.id);
            var sameIds = simklIdsMatch(link.ids || {}, target.item.ids, link.collection || target.collection, target.collection);
            if (sameCard || sameIds) {
                active = true;
                addSimklFavoriteSuppression(state, link.collection, link.ids, true);
                removedLinks.push(key);
            }
        });
        removedLinks.forEach(function (key) { delete state.links[key]; });

        var cached = findCachedSimklEntry(target);
        if (cached && cached.entry && cached.entry.status === 'plantowatch') active = true;
        addSimklFavoriteSuppression(state, target.collection, target.item.ids, active);
        saveSimklFavoritesState(state);

        logEvent('INFO', 'favorites.local_remove_hidden', {
            collection: target.collection,
            ids: target.item.ids,
            matched_links: removedLinks.length,
            active_plan_to_watch: active
        });
    }


    function registerSimklWatchLaterSync() {
        installCubBookmarkApiDiagnostics();

        if (Lampa.Favorite && Lampa.Favorite.listener &&
            typeof Lampa.Favorite.listener.follow === 'function') {
            Lampa.Favorite.listener.follow('add,added', onLampaFavoriteAdded);
            Lampa.Favorite.listener.follow('remove', onLampaFavoriteRemoved);
        }
        else {
            logEvent('WARN', 'favorites.listener_unavailable', {});
        }

        if (Lampa.Listener && typeof Lampa.Listener.follow === 'function') {
            Lampa.Listener.follow('state:changed', onLampaFavoriteStateChanged);
        }
        else {
            logEvent('WARN', 'favorites.state_listener_unavailable', {});
        }

        logEvent('INFO', 'favorites.incremental_listener_registered', {
            direction: 'lampa_to_simkl',
            event: 'watch_later_add'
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
            throw new Error(tr('context_menu_unavailable'));
        }

        for (var i = Lampa.Manifest.plugins.length - 1; i >= 0; i--) {
            if (Lampa.Manifest.plugins[i] && Lampa.Manifest.plugins[i].id === PLUGIN_ID) {
                Lampa.Manifest.plugins.splice(i, 1);
            }
        }

        Lampa.Manifest.plugins.push({
            id: PLUGIN_ID,
            type: 'video',
            name: tr('status_menu'),
            onContextMenu: function () {
                return { title: tr('context_menu') };
            },
            onContextLauch: function (card) {
                showSimklWatchlistMenu(card);
            }
        });
    }

    function renderSimklButton(button, status, mode, errorMessage) {
        if (!button || !button.length) return;

        var label;
        var title;
        var icon = status && BUTTON_ICONS[status] ? status : 'none';

        if (mode === 'loading') {
            icon = 'loading';
            label = tr('button_loading');
            title = tr('button_loading');
        }
        else if (mode === 'disconnected') {
            icon = 'disconnected';
            label = tr('button_connected');
            title = tr('connect_first');
        }
        else if (mode === 'error') {
            icon = 'error';
            label = tr('button_connected');
            title = tr('status_read_failed') + cleanString(errorMessage || '', 180);
        }
        else if (status) {
            var labels = {
                watching: tr('status_watching'),
                plantowatch: tr('status_planned'),
                completed: tr('status_completed'),
                hold: tr('status_on_hold'),
                dropped: tr('status_dropped')
            };
            label = labels[status] || tr('button_connected');
            title = tr('current_status') + ': ' + label;
        }
        else {
            icon = 'none';
            label = tr('button_add');
            title = tr('button_add_title');
        }

        button.attr('data-simkl-status', status || mode || 'none');
        button.attr('title', title);
        button.find('svg').html(BUTTON_ICONS[icon] || BUTTON_ICONS.none);
        button.find('span').text(label);
    }


    function refreshSimklButtonStatus(button, card) {
        var target;
        try {
            target = simklWatchlistTarget(card, true);
        }
        catch (error) {
            renderSimklButton(button, null, 'error', error.message);
            return;
        }

        if (!simklApi.isConnected()) {
            renderSimklButton(button, null, 'disconnected');
            return;
        }

        var cached = simklCachedStatus(target);
        renderSimklButton(button, cached.status, cached.available ? 'ready' : 'loading');

        simklWatchlistSyncCached(target).then(function (items) {
            var status = simklStatusFromItems(items, target);
            renderSimklButton(button, status, 'ready');
            logEvent('DEBUG', 'full_button.status_loaded', {
                lampa_id: card && card.id,
                title: cleanString(card && (card.title || card.name || ''), 160),
                media_type: cleanString(card && (card.media_type || card.type || ''), 40),
                collection: target.collection,
                linked: target.linked === true,
                simkl_id: target.item && target.item.ids && target.item.ids.simkl || null,
                tmdb_id: target.item && target.item.ids && target.item.ids.tmdb || null,
                item_count: Array.isArray(items) ? items.length : 0,
                status: status || ''
            });
        }).catch(function (error) {
            logEvent('WARN', 'full_button.status_read_failed', {
                collection: target.collection,
                http_status: error.status || 0,
                api_code: error.apiCode || '',
                message: cleanString(error && error.message, 180)
            });
            if (!cached.available) renderSimklButton(button, null, 'error', error && error.message);
        });
    }


    function registerFullButton() {
        if (!Lampa.Listener || typeof Lampa.Listener.follow !== 'function') {
            logEvent('WARN', 'full_button.listener_unavailable', {});
            return;
        }

        Lampa.Listener.follow('full', function (event) {
            if (!event) return;

            // Lampa emits full:start after Api.full() and before building Start.
            // Restore a missing detail poster from the already-saved Watch Later
            // card so Start receives poster_path and does not overwrite img with
            // the broken-image placeholder. No extra TMDB/Simkl request is made.
            if (event.type === 'start') {
                try {
                    var fullMovie = event.data && event.data.movie;
                    if (fullMovie && !cleanString(fullMovie.poster_path || '', 500)) {
                        var restoredPoster = restoreFullCardPosterFromFavorites(fullMovie, favoriteCards());
                        logEvent(restoredPoster ? 'INFO' : 'DEBUG',
                            restoredPoster ? 'full.poster_restored_from_watch_later' : 'full.poster_restore_not_found', {
                                lampa_id: fullMovie.id,
                                title: cleanString(fullMovie.title || fullMovie.name || '', 160),
                                collection: lampaFavoriteCollection(fullMovie),
                                source_lampa_id: restoredPoster && restoredPoster.source_id,
                                poster_path: restoredPoster && restoredPoster.poster_path
                            });
                    }
                }
                catch (error) {
                    logEvent('WARN', 'full.poster_restore_failed', errorDetails(error));
                }
                return;
            }
            if (event.type !== 'complite') return;


            try {
                var card = event.data && event.data.movie;
                var activity = event.object && event.object.activity;
                var view = activity && typeof activity.render === 'function'
                    ? activity.render()
                    : null;

                if (!card || !view || typeof view.find !== 'function') {
                    logEvent('WARN', 'full_button.card_or_view_missing', {
                        has_card: Boolean(card),
                        has_activity: Boolean(activity)
                    });
                    return;
                }

                var actions = view.find('.full-start-new__buttons');
                if (!actions.length || actions.find('.bylampa-simkl-watchlist-button').length) return;

                var button = $(
                    '<div class="full-start__button selector bylampa-simkl-watchlist-button">' +
                        '<svg viewBox="0 0 24 24" aria-hidden="true"></svg>' +
                        '<span></span>' +
                    '</div>'
                );

                renderSimklButton(button, null, 'loading');
                button.on('hover:enter', function () {
                    showSimklWatchlistMenu(card, function (status) {
                        renderSimklButton(button, status, 'ready');
                    }, true);
                });

                var favoriteButton = actions.find('.button--book').last();
                if (favoriteButton.length) favoriteButton.after(button);
                else actions.append(button);

                refreshSimklButtonStatus(button, card);

                logEvent('INFO', 'full_button.added', {
                    media_id: card.id,
                    media_type: card.media_type || card.type || ''
                });
            }
            catch (error) {
                logEvent('WARN', 'full_button.add_failed', errorDetails(error));
            }
        });

        logEvent('INFO', 'full_button.listener_registered', {});
    }

    function init() {
        getDiagnosticLogs();
        setInstalledPluginName();
        installSettings();
        registerMenu();
        registerSimklWatchLaterSync();
        registerFullButton();
        registerRemoteWatchLaterSync();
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
            notify(tr('init_failed') + cleanString(error && error.message, 180));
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