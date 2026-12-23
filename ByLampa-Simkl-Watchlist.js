/*
 * @name ByLampa Simkl Watchlist
 * @description Управление статусами библиотеки Simkl из карточек ByLampa.
 * @version 0.4.9
 */
(function () {
    'use strict';

    var VERSION = '0.4.9';
    var READY_FLAG = '__bylampa_simkl_watchlist_plugin';
    var SIMKL_WATCHLIST_CACHE_KEY = 'bylampa_simkl_watchlist_cache_v1';
    var REMOTE_WATCHLIST_SYNC_CACHE_KEY = 'bylampa_simkl_remote_watchlist_sync_v1';
    var MAIN_PLUGIN_API = '__bylampaSimkl';
    var PLUGIN_ID = 'bylampa_simkl_watchlist';
    var PLUGIN_NAME = 'ByLampa Simkl Watchlist v' + VERSION;
    var PLUGIN_REPO_MARKER = 'twoulted5-netizen.github.io/bylampa-simkl';
    var PLUGIN_FILE_MARKER = 'bylampa-simkl-watchlist.js';
    var DIAGNOSTICS_KEY = 'bylampa_simkl_watchlist_diagnostics_v1';
    var DIAGNOSTICS_EXPORT_PARAM = 'bylampa_simkl_watchlist_export_diagnostics';
    var DIAGNOSTICS_CLEAR_PARAM = 'bylampa_simkl_watchlist_clear_diagnostics';
    var SETTINGS_COMPONENT = 'bylampa_simkl_watchlist_settings_v1';
    var MAX_DIAGNOSTIC_ENTRIES = 500;
    var diagnosticLogs = null;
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
            main_plugin_missing: 'Основной плагин ByLampa ↔ Simkl не загружен или не предоставляет API.',
            main_plugin_search_api_missing: 'Обновите основной плагин ByLampa ↔ Simkl до v0.2.23: поиск Simkl AUTH V2 требует подключённый аккаунт.',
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
            sync_conflicts_cancelled: 'Начальная синхронизация отменена. Изменения не применялись.',
            initial_sync_name: 'Начальная синхронизация Watch Later',
            initial_sync_description: 'Однократно сопоставить Lampa Watch Later и Simkl Plan to Watch. Отсутствующие элементы будут добавлены в соответствующий список. Удаление записей в Simkl не выполняется.',
            remote_retry_name: 'Повторить проверку Simkl → Lampa',
            remote_retry_description: 'Принудительно запросить актуальные изменения Simkl и повторить импорт отсутствующих карточек из последнего сохранённого снимка. Не запускает начальную синхронизацию и не сбрасывает её отметку.',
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
            init_failed: 'Не удалось инициализировать ByLampa Simkl Watchlist: '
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
            main_plugin_missing: 'The main ByLampa ↔ Simkl plugin is not loaded or does not expose its API.',
            main_plugin_search_api_missing: 'Update the main ByLampa ↔ Simkl plugin to v0.2.23. Simkl AUTH V2 title search requires a connected account.',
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
            sync_conflicts_cancelled: 'Initial sync cancelled. No changes were applied.',
            initial_sync_name: 'Initial Watch Later sync',
            initial_sync_description: 'Compare Lampa Watch Later with Simkl Plan to Watch once. Missing items are added to the corresponding list. No Simkl entries are deleted.',
            remote_retry_name: 'Retry Simkl → Lampa check',
            remote_retry_description: 'Force a fresh Simkl activity check and retry importing missing cards from the last saved snapshot. Does not run initial sync or reset its completion flag.',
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
            init_failed: 'Could not initialize ByLampa Simkl Watchlist: '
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
            decode_code: error && (error.decode_code || error.code) || 0,
            status_text: cleanString(error && error.statusText || '', 160),
            response_text: cleanString(sanitizeDiagnosticValue(error && error.responseText || '', 0, 'responseText'), 700),
            stack: cleanString(error && error.stack || '', 1800)
        };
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
            plugin: 'ByLampa Simkl Watchlist',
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
            name: 'ByLampa Simkl Watchlist',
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


function simklWatchlistTarget(card) {
        if (!isObject(card)) throw new Error(tr('card_missing'));

        var ids = cardIds(card);
        var mediaType = String(card.media_type || card.type || '').toLowerCase();
        var isAnime = mediaType.indexOf('anime') >= 0 || mediaType.indexOf('аниме') >= 0 ||
            !!(ids.anidb || ids.mal || ids.anilist || ids.kitsu || ids.animeplanet || ids.anisearch);
        var hasTvFields = Boolean(card.name || card.original_name || card.first_air_date || card.number_of_seasons);
        var isMovie = mediaType.indexOf('movie') >= 0 || mediaType === 'film' ||
            (!hasTvFields && !isAnime && mediaType !== 'tv' && mediaType !== 'series');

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
            collection: isAnime ? 'anime' : (isMovie ? 'movies' : 'shows'),
            isMovie: isMovie,
            item: item,
            card: card,
            alternateTitles: alternateTitles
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
        if (simklIdsMatch(media.ids || {}, target.item && target.item.ids || {})) return true;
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
        ['shows', 'movies', 'anime', 'tv_shows', 'activity_tv_shows', 'activity_movies', 'activity_anime', 'remote_activity_snapshot'].forEach(function (key) {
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
        var snapshotKey = simklWatchlistSnapshotKey(type);
        var block = simklWatchlistBlock(type);
        var cache = simklWatchlistCache();
        var cachedSnapshot = cache[snapshotKey];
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
                    cache[snapshotKey] = nowSnapshot;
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


[executed on device: dc-agent (e70535f0-9ac3-484a-9ace-2fcd2cf81bf1)]