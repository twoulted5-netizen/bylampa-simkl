'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(process.argv[2]), 'utf8');

async function runScenario(locale) {
    const versionHeader = source.match(/@version\s+([^\s*]+)/);
    const versionRuntime = source.match(/var VERSION = '([^']+)';/);
    assert.ok(versionHeader && versionRuntime, 'Watchlist version metadata is missing');
    assert.equal(versionHeader[1], versionRuntime[1]);

    const values = new Map();
    values.set('bylampa_simkl_account_status', { account_id: 42 });
    const activity = {
        all: '2026-12-22T10:00:00Z',
        watching: '2026-12-22T09:00:00Z',
        plantowatch: '2026-12-22T09:01:00Z',
        completed: '2026-12-22T09:02:00Z',
        hold: '2026-12-22T09:03:00Z',
        dropped: '2026-12-22T09:04:00Z',
        removed_from_list: '2026-12-22T09:05:00Z'
    };
    const cachedEntry = {
        show: { ids: { simkl: 555 } },
        status: 'completed'
    };
    values.set('language', locale);
    values.set('bylampa_simkl_watchlist_cache_v1', {
        activity_tv_shows: activity,
        shows: [cachedEntry]
    });

    const calls = [];
    const notifications = [];
    const selections = [];
    const modals = [];
    const registeredMenus = [];
    const laterCards = [];
    let favoriteAddCalls = 0;
    let removedFromSimkl = false;
    let modalCloseCount = 0;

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
            return params && params.type === 'wath' ? laterCards.slice() : [];
        },
        add(type, card) {
            assert.equal(type, 'wath');
            favoriteAddCalls += 1;
            const exists = laterCards.some(item => String(item.id) === String(card.id));
            if (!exists) laterCards.unshift(card);
            favoriteListener.send(exists ? 'added' : 'add', { where: type, card });
            listener.send('state:changed', {
                target: 'favorite', reason: 'update',
                method: exists ? 'added' : 'add', type, card
            });
        },
        remove(type, card) {
            assert.equal(type, 'wath');
            const index = laterCards.findIndex(item => String(item.id) === String(card.id));
            if (index >= 0) laterCards.splice(index, 1);
            favoriteListener.send('remove', { where: type, method: 'id', card });
            listener.send('state:changed', {
                target: 'favorite', reason: 'update', method: 'remove', type, card
            });
        }
    };

    const Lampa = {
        Storage: {
            get(key, fallback) {
                return values.has(key) ? values.get(key) : fallback;
            },
            set(key, value) {
                values.set(key, value);
            }
        },
        SettingsApi: {
            removeComponent() {},
            addComponent() {},
            addParam() {}
        },
        Manifest: { plugins: registeredMenus },
        Listener: listener,
        Favorite,
        Select: {
            show(options) {
                selections.push(options);
            }
        },
        Modal: {
            open(options) {
                modals.push(options);
            },
            close() {
                modalCloseCount += 1;
            }
        },
        Noty: {
            show(message) {
                notifications.push(message);
            }
        }
    };

    const mainPlugin = {
        api: {
            isConnected() {
                return true;
            },
            request(method, apiPath, body) {
                calls.push({ method, path: apiPath, body });
                if (method === 'GET' && apiPath === '/sync/activities') {
                    return Promise.resolve({ tv_shows: activity });
                }
                if (method === 'GET' && apiPath === '/sync/all-items/shows') {
                    return Promise.resolve({ shows: removedFromSimkl ? [] : [cachedEntry] });
                }
                if (method === 'POST' && apiPath === '/sync/add-to-list') {
                    const item = body && Array.isArray(body.shows) ? body.shows[0] : null;
                    assert.ok(item, 'Status update must include one show');
                    cachedEntry.status = item.to;
                    return Promise.resolve({
                        added: { movies: [], shows: [{ show: { ids: { simkl: 555 } }, to: item.to }], anime: [] },
                        not_found: { movies: [], shows: [], anime: [] }
                    });
                }
                if (method === 'POST' && apiPath === '/sync/history/remove') {
                    removedFromSimkl = true;
                    return Promise.resolve({ deleted: { shows: 1 } });
                }
                return Promise.reject(new Error('Unexpected API request: ' + method + ' ' + apiPath));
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

    function jqueryStub() {
        return {
            text(value) {
                this.textValue = value;
                return this;
            }
        };
    }

    const context = {
        window,
        Lampa,
        $: jqueryStub,
        console,
        setTimeout(callback, delay) {
            if (delay >= 1000) return { unref() {} };
            callback();
            return 1;
        },
        clearTimeout() {}
    };

    vm.runInNewContext(source, context, { timeout: 2000 });
    assert.equal(window.__bylampa_simkl_watchlist_plugin.state, 'initialized');

    const contextMenu = registeredMenus.find(item => item.id === 'bylampa_simkl_watchlist');
    assert.ok(contextMenu, 'Context menu was not registered');

    const card = {
        id: 555,
        ids: { simkl: 555 },
        media_type: 'tv',
        name: 'Wilma',
        year: 2024
    };

    async function openMenu() {
        contextMenu.onContextLauch(card);
        await new Promise(resolve => setImmediate(resolve));
        assert.ok(selections.length, 'Status menu was not shown');
        return selections[selections.length - 1];
    }

    const menu = await openMenu();
    const expectedRemoveLabel = locale === 'ru_RU' ? 'Удалить из Simkl' : 'Remove from Simkl';
    const expectedPlannedLabel = locale === 'ru_RU' ? 'В планах' : 'Plan to watch';
    const planEntry = menu.items.find(item => item.title === expectedPlannedLabel);
    assert.ok(planEntry, 'Plan to Watch status action is missing');

    planEntry.onSelect();
    await new Promise(resolve => setImmediate(resolve));

    const statusCalls = calls.filter(item => item.method === 'POST' && item.path === '/sync/add-to-list');
    assert.equal(statusCalls.length, 1, 'Selecting Plan to Watch must update Simkl exactly once');
    assert.equal(laterCards.length, 1, 'Setting Plan to Watch must add the card to Lampa Watch Later');
    assert.equal(laterCards[0].id, 555, 'The current Lampa card must be added to Watch Later');
    assert.ok(notifications.includes(locale === 'ru_RU'
        ? 'Статус Simkl изменён: В планах. Карточка добавлена в Lampa Watch Later.'
        : 'Simkl status changed: Plan to watch. The card was added to Lampa Watch Later.'));
    const linkState = values.get('bylampa_simkl_favorites_sync_v1');
    assert.ok(linkState && linkState.links['shows:555'], 'The manually planned card must be linked to its Lampa card');
    assert.equal(linkState.links['shows:555'].lampa_id, 555);
    assert.equal(linkState.links['shows:555'].imported, false,
        'A card added by the user must not be treated as an automatically imported card');

    // Reopen the menu to verify Plan to Watch is now the selected status.
    const plannedMenu = await openMenu();
    const selectedPlanEntry = plannedMenu.items.find(item => item.title === expectedPlannedLabel);
    assert.ok(selectedPlanEntry && selectedPlanEntry.selected,
        'Plan to Watch must be selected after the Simkl status update');
    selectedPlanEntry.onSelect();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(laterCards.length, 1, 'Reopening an already planned card must not duplicate Watch Later');
    assert.equal(favoriteAddCalls, 1, 'An existing Watch Later card must not be added again');
    assert.equal(calls.filter(item => item.method === 'POST' && item.path === '/sync/add-to-list').length, 1,
        'Selecting the already active status must not send another Simkl update');

    // Leaving Plan to Watch for any other Simkl status must remove the linked Later card.
    const completedMenu = await openMenu();
    const completedLabel = locale === 'ru_RU' ? 'Просмотрено' : 'Completed';
    const completedEntry = completedMenu.items.find(item => item.title === completedLabel);
    assert.ok(completedEntry, 'Completed status action is missing');
    completedEntry.onSelect();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(laterCards.length, 0,
        'Changing Simkl status from Plan to Watch to Completed must remove the card from Lampa Watch Later');
    const completedState = values.get('bylampa_simkl_favorites_sync_v1');
    assert.equal(Object.keys(completedState.links).length, 0,
        'Leaving Plan to Watch must clear the Lampa-Simkl link');
    assert.ok(notifications.includes(locale === 'ru_RU'
        ? 'Статус Simkl изменён: Просмотрено. Карточка удалена из Lampa Watch Later.'
        : 'Simkl status changed: Completed. The card was removed from Lampa Watch Later.'));

    // Returning to Plan to Watch must put the card back into Later.
    const replanMenu = await openMenu();
    const replanEntry = replanMenu.items.find(item => item.title === expectedPlannedLabel);
    assert.ok(replanEntry, 'Plan to Watch action disappeared after changing status');
    replanEntry.onSelect();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(laterCards.length, 1,
        'Changing Simkl status back to Plan to Watch must restore the card in Lampa Watch Later');

    const removeMenu = await openMenu();
    const removeEntry = removeMenu.items.find(item => item.title === expectedRemoveLabel);
    assert.ok(removeEntry, 'Remove action is missing for an item with a status');

    removeEntry.onSelect();
    const cancelDialog = modals[modals.length - 1];
    assert.ok(cancelDialog, 'Removal confirmation dialog was not shown');
    assert.match(String(cancelDialog.title), locale === 'ru_RU' ? /Удалить из Simkl/ : /Remove from Simkl/);
    assert.match(String(cancelDialog.html.textValue), locale === 'ru_RU' ? /истории просмотров/ : /watch history/);

    const cancelLabel = locale === 'ru_RU' ? 'Отмена' : 'Cancel';
    const cancelButton = cancelDialog.buttons.find(item => item.name === cancelLabel);
    assert.ok(cancelButton, 'Cancel action is missing');
    cancelButton.onSelect();
    assert.equal(calls.filter(item => item.path === '/sync/history/remove').length, 0, 'Cancel must not call Simkl');
    assert.equal(laterCards.length, 1, 'Cancelling Simkl deletion must keep the Lampa Watch Later card');

    const secondMenu = await openMenu();
    const secondRemoveEntry = secondMenu.items.find(item => item.title === expectedRemoveLabel);
    assert.ok(secondRemoveEntry, 'Remove action disappeared before confirmation');
    secondRemoveEntry.onSelect();

    const confirmDialog = modals[modals.length - 1];
    const confirmLabel = locale === 'ru_RU' ? 'Удалить' : 'Remove';
    const confirmButton = confirmDialog.buttons.find(item => item.name === confirmLabel);
    assert.ok(confirmButton, 'Confirm action is missing');
    confirmButton.onSelect();

    await new Promise(resolve => setImmediate(resolve));

    assert.equal(laterCards.length, 0,
        'Removing the item from Simkl must also remove its card from Lampa Watch Later');
    const cleanedState = values.get('bylampa_simkl_favorites_sync_v1');
    assert.equal(Object.keys(cleanedState.links).length, 0,
        'Paired Simkl deletion must clear the local Lampa-Simkl link');
    assert.equal(cleanedState.suppressed.length, 0,
        'Paired Simkl deletion must not leave a local-hide suppression');
    assert.equal(favoriteAddCalls, 2, 'Replanning should re-add exactly one card; paired deletion must not create another');

    const removeCalls = calls.filter(item => item.method === 'POST' && item.path === '/sync/history/remove');
    assert.equal(removeCalls.length, 1, 'Expected exactly one remove request');
    assert.deepEqual(JSON.parse(JSON.stringify(removeCalls[0].body)), {
        shows: [{ ids: { simkl: 555 }, title: 'Wilma', year: 2024 }]
    });

    const clearedCache = values.get('bylampa_simkl_watchlist_cache_v1');
    assert.equal(clearedCache.shows, undefined, 'Removed item cache was not invalidated');
    assert.equal(clearedCache.activity_tv_shows, undefined, 'Activity snapshot cache was not invalidated');
    assert.ok(modalCloseCount >= 2, 'Confirmation dialogs did not close');
    assert.ok(notifications.includes(locale === 'ru_RU'
        ? 'Тайтл удалён из Simkl. Карточка удалена из Lampa Watch Later.'
        : 'Removed from Simkl. The card was also removed from Lampa Watch Later.'));

    const menuAfterRemoval = await openMenu();
    assert.equal(menuAfterRemoval.items.some(item => item.title === expectedRemoveLabel), false, 'Remove action should be hidden when the title is no longer in the library');

    return {
        locale,
        version: versionRuntime[1],
        removeEndpoint: removeCalls[0].path,
        statusToLater: true,
        leavingPlanRemovesLater: true,
        returningToPlanRestoresLater: true,
        localLaterRemoval: true,
        linkCleanup: true,
        confirmation: true,
        cancelSafe: true,
        cacheInvalidated: true,
        removeHiddenAfterDeletion: true
    };
}

(async function main() {
    const results = await Promise.all([
        runScenario('en-US'),
        runScenario('ru_RU')
    ]);
    process.stdout.write(
        'Watchlist removal smoke tests passed: ' +
        results.map(item => item.locale + ' (' + item.removeEndpoint + ')').join(', ') +
        '. Plan to Watch adds to Later, leaving Plan removes from Later, returning to Plan restores it, Simkl deletion removes from Later, cancel safety, link cleanup and cache invalidation verified.\n'
    );
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
