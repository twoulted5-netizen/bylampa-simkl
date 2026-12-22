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
    assert.equal(versionRuntime[1], '0.2.0');

    const values = new Map();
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
        status: 'plantowatch'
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
    let modalCloseCount = 0;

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
        Listener: { follow() {} },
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
                    return Promise.resolve({ shows: [] });
                }
                if (method === 'POST' && apiPath === '/sync/history/remove') {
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
        setTimeout(callback) {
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
    const removeEntry = menu.items.find(item => item.title === expectedRemoveLabel);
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

    const removeCalls = calls.filter(item => item.method === 'POST' && item.path === '/sync/history/remove');
    assert.equal(removeCalls.length, 1, 'Expected exactly one remove request');
    assert.deepEqual(JSON.parse(JSON.stringify(removeCalls[0].body)), {
        shows: [{ ids: { simkl: 555 }, title: 'Wilma', year: 2024 }]
    });

    const clearedCache = values.get('bylampa_simkl_watchlist_cache_v1');
    assert.equal(clearedCache.shows, undefined, 'Removed item cache was not invalidated');
    assert.equal(clearedCache.activity_tv_shows, undefined, 'Activity snapshot cache was not invalidated');
    assert.ok(modalCloseCount >= 2, 'Confirmation dialogs did not close');
    assert.ok(notifications.includes(locale === 'ru_RU' ? 'Тайтл удалён из Simkl.' : 'Removed from Simkl.'));

    const menuAfterRemoval = await openMenu();
    assert.equal(menuAfterRemoval.items.some(item => item.title === expectedRemoveLabel), false, 'Remove action should be hidden when the title is no longer in the library');

    return {
        locale,
        version: versionRuntime[1],
        removeEndpoint: removeCalls[0].path,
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
        '. Confirmation, cancel safety, request payload, cache invalidation and hidden-after-removal state verified.\n'
    );
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
