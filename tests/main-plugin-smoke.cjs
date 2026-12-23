'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = path.resolve(process.argv[2] || 'ByLampa-Simkl.js');
const source = fs.readFileSync(file, 'utf8');

function extractObject(marker) {
    const start = source.indexOf(marker);
    assert.notEqual(start, -1, 'Missing ' + marker);
    const brace = source.indexOf('{', start);
    let depth = 0;
    let quote = null;
    let escaped = false;

    for (let i = brace; i < source.length; i += 1) {
        const char = source[i];
        if (quote) {
            if (escaped) escaped = false;
            else if (char === '\\') escaped = true;
            else if (char === quote) quote = null;
            continue;
        }
        if (char === "'" || char === '"' || char.charCodeAt(0) === 96) {
            quote = char;
            continue;
        }
        if (char === '{') depth += 1;
        if (char === '}' && --depth === 0) return source.slice(brace, i + 1);
    }
    throw new Error('Unclosed object: ' + marker);
}

const versionHeader = source.match(/@version\s+([^\s*]+)/);
const versionRuntime = source.match(/var VERSION = '([^']+)';/);
assert.ok(versionHeader && versionRuntime, 'Plugin version metadata is missing');
assert.equal(versionHeader[1], versionRuntime[1], 'Header/runtime versions differ');
assert.match(source, /Lampa\.Utils\.parseTime\(date\.getTime\(\)\)\.briefly/,
    'Account status timestamp must use Lampa date/time formatting');
assert.doesNotMatch(source, /date\.toLocaleString\(/,
    'Plugin must not override Lampa date/time locale formatting');
assert.match(source, /\/sync\/all-items\/shows/,
    'New-show handling must inspect the existing Simkl shows library');
assert.match(source, /\/sync\/add-to-list/,
    'New-show handling must add missing shows through Simkl Sync API');
assert.match(source, /show_watching_check_started/,
    'New-show check must run only once per playback session');

const dictionarySource = extractObject('var TEXT =');
assert.doesNotMatch(dictionarySource, /\btr\s*\(/, 'Translation dictionaries must be static data');
const dictionaries = vm.runInNewContext('(' + dictionarySource + ')', Object.create(null), { timeout: 1000 });
const ruKeys = Object.keys(dictionaries.ru);
const enKeys = Object.keys(dictionaries.en);
assert.deepEqual(ruKeys.slice().sort(), enKeys.slice().sort(), 'RU and EN dictionary keys differ');

const usedKeys = [...source.matchAll(/\btr\(\s*['"]([^'"]+)['"]/g)].map(match => match[1]);
for (const key of new Set(usedKeys)) {
    assert.ok(Object.prototype.hasOwnProperty.call(dictionaries.ru, key), 'Missing RU key: ' + key);
    assert.ok(Object.prototype.hasOwnProperty.call(dictionaries.en, key), 'Missing EN key: ' + key);
}

function placeholders(value) {
    return [...value.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map(match => match[1]).sort().join('|');
}
for (const key of ruKeys) {
    assert.equal(placeholders(dictionaries.ru[key]), placeholders(dictionaries.en[key]), 'Placeholder mismatch: ' + key);
}

async function smoke(languageValue, withAuth = false) {
    const values = new Map([['language', languageValue]]);
    if (withAuth) {
        values.set('bylampa_simkl_client_id', 'test-client-id');
        values.set('bylampa_simkl_auth_v2', {
            client_id: 'test-client-id',
            access_token: 'test-access-token',
            refresh_token: 'test-refresh-token',
            expires_at: Date.now() + 60 * 60 * 1000,
            scope: 'media:read media:write'
        });
    }
    const components = [];
    const params = [];
    const fetchCalls = [];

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
            addComponent(value) { components.push(value); },
            addParam(value) { params.push(value); },
            getParam() { return params; }
        },
        Player: {
            listener: {
                follow() {},
                remove() {}
            }
        },
        Plugins: {
            get() { return []; },
            save() {}
        },
        Listener: { follow() {} },
        Noty: { show() {} }
    };

    const window = {
        Lampa,
        appready: true,
        console: null,
        addEventListener() {}
    };

    const context = {
        window,
        Lampa,
        fetch(url, options) {
            fetchCalls.push({ url, options });
            return Promise.resolve({ ok: true, status: 200, text() { return Promise.resolve('[]'); } });
        },
        $(markup) {
            let textValue = '';
            return {
                markup,
                text(value) {
                    if (typeof value === 'undefined') return textValue;
                    textValue = String(value);
                    return this;
                }
            };
        },
        setTimeout(callback) {
            callback();
            return 1;
        },
        clearTimeout() {}
    };

    vm.runInNewContext(source, context, { timeout: 2000 });

    assert.equal(window.__bylampa_simkl_instance.state, 'initialized', 'Plugin did not initialize for ' + languageValue);
    assert.equal(window.__bylampaSimkl.version, versionRuntime[1], 'Public API version mismatch');
    assert.equal(window.__bylampaSimkl.api.version, 2, 'AUTH V2 API bridge contract version mismatch');
    assert.equal(components.length, 1, 'Settings component was not registered exactly once');
    assert.equal(params.length, 13, 'Unexpected settings parameter count');

    const setting = name => params.find(item => item.param && item.param.name === name);
    const actionSettings = [
        ['bylampa_simkl_edit_client_id', 'Client ID'],
        ['bylampa_simkl_connect', 'Connect Simkl'],
        ['bylampa_simkl_disconnect', 'Disconnect Simkl'],
        ['bylampa_simkl_log_export', 'Export log'],
        ['bylampa_simkl_log_clear', 'Clear log'],
        ['bylampa_simkl_last_error', 'Show last JS error']
    ];

    for (const [name, label] of actionSettings) {
        const item = setting(name);
        assert.ok(item, label + ' setting is missing');
        assert.equal(item.param.type, 'button', label + ' must be a command button, not a toggle');
        assert.equal(typeof item.onChange, 'function', label + ' action handler is missing');
    }

    const clientId = setting('bylampa_simkl_edit_client_id');
    assert.equal(typeof clientId.onRender, 'function', 'Client ID renderer is missing');
    let renderedValue;
    clientId.onRender({
        append(element) { renderedValue = element; }
    });
    if (withAuth) {
        assert.equal(renderedValue.text(), 'test-client-id', 'Configured Client ID must display for the authenticated fixture');
    }
    else {
        const expectedClientIdNotSet = String(languageValue).toLowerCase().startsWith('en') || String(languageValue).toLowerCase() === 'fr'
            ? 'Not set'
            : 'Не задан';
        assert.equal(renderedValue.text(), expectedClientIdNotSet, 'Empty Client ID must display the localized empty state');
        values.set('bylampa_simkl_client_id', 'test-client-id');
        clientId.onRender({
            append(element) { renderedValue = element; }
        });
        assert.equal(renderedValue.text(), 'test-client-id', 'Configured Client ID must be displayed');
    }

    const companionApi = window.__bylampaSimkl.api;
    assert.equal(typeof companionApi.search, 'function', 'Simkl Search bridge is missing');
    if (withAuth) {
        assert.equal(companionApi.isConnected(), true, 'Seeded AUTH V2 connection was not restored');
        const searchResult = await companionApi.search('/search/movie?q=Snow%20Queen');
        assert.equal(searchResult.length, 0, 'Authenticated Search response was not returned');
        const searchCalls = fetchCalls.filter(call => call.url.indexOf('/search/movie?') >= 0);
        assert.equal(searchCalls.length, 1, 'Expected exactly one authenticated Search request');
        assert.match(searchCalls[0].url, /\/search\/movie\?q=Snow%20Queen&client_id=test-client-id/);
        assert.equal(searchCalls[0].options.method, 'GET');
        assert.equal(searchCalls[0].options.headers.Authorization, 'Bearer test-access-token',
            'AUTH V2 Search request must carry the user access token');
    }
    else {
        await assert.rejects(
            companionApi.search('/search/movie?q=Snow%20Queen'),
            /Simkl is not connected or the Client ID has changed|Simkl не подключён или Client ID изменился/,
            'Search must not run anonymously under AUTH V2'
        );
        assert.equal(fetchCalls.length, 0, 'Unauthenticated Search must not make a network request');
    }
    const requestsBeforeRejectedPaths = fetchCalls.length;
    await assert.rejects(
        companionApi.search('/search/person?q=test'),
        /Only Simkl Search API media endpoints are allowed|Разрешены только поисковые endpoints Simkl Search API/,
        'Search bridge must reject non-media routes'
    );
    assert.equal(fetchCalls.length, requestsBeforeRejectedPaths, 'Rejected Search route must not make a network request');
    await assert.rejects(
        companionApi.request('GET', '/search/movie?q=Snow%20Queen'),
        /Only Simkl Sync API endpoints are allowed|Разрешены только Simkl Sync API endpoints/,
        'Existing request bridge must remain restricted to /sync/'
    );

    const autoAddShows = setting('bylampa_simkl_auto_add_show_watching');
    assert.ok(autoAddShows, 'Automatic Watching setting is missing');
    assert.equal(autoAddShows.param.type, 'trigger', 'Automatic Watching must be a toggle');
    assert.equal(autoAddShows.param.default, true, 'Automatic Watching must be enabled by default');
    assert.equal(typeof autoAddShows.onChange, 'function', 'Automatic Watching toggle handler is missing');
    autoAddShows.onChange(false);
    assert.equal(values.get('bylampa_simkl_auto_add_show_watching'), false, 'Disabling Automatic Watching must persist false');
    autoAddShows.onChange(true);
    assert.equal(values.get('bylampa_simkl_auto_add_show_watching'), true, 'Enabling Automatic Watching must persist true');

    const connect = setting('bylampa_simkl_connect');
    const accountStatus = params.find(item => item.param && item.param.name === 'bylampa_simkl_account_status');
    const accountRefresh = params.find(item => item.param && item.param.name === 'bylampa_simkl_account_status_refresh');
    assert.ok(accountStatus, 'Simkl account status setting is missing');
    assert.equal(accountStatus.param.type, 'static', 'Account status must be a read-only static setting');
    assert.equal(typeof accountStatus.onRender, 'function', 'Account status renderer is missing');
    assert.ok(accountRefresh, 'Manual account status refresh setting is missing');
    assert.equal(accountRefresh.param.type, 'button', 'Account status refresh must be a button');
    assert.equal(typeof accountRefresh.onChange, 'function', 'Account status refresh handler is missing');
    assert.match(source, /\/users\/settings\?/,
        'Simkl AUTH V2 account settings endpoint is missing');
    const registeredText = components.map(item => item.name).concat(
        params.flatMap(item => [
            item.field && item.field.name,
            item.field && item.field.description,
            ...Object.values((item.param && item.param.values) || {})
        ]).filter(Boolean)
    );

    if (String(languageValue).toLowerCase().startsWith('en') || String(languageValue).toLowerCase() === 'fr') {
        assert.equal(connect.field.name, 'Connect Simkl');
        assert.equal(clientId.field.name, 'Simkl AUTH V2 Client ID');
        assert.ok(registeredText.every(value => !/[А-Яа-яЁё]/.test(String(value))), 'Russian UI text leaked into English settings');
    } else {
        assert.equal(connect.field.name, 'Подключить Simkl');
        assert.equal(clientId.field.name, 'Simkl AUTH V2 Client ID');
    }

    return {
        locale: languageValue,
        version: window.__bylampaSimkl.version,
        settings: params.length,
        initialized: window.__bylampa_simkl_instance.state,
        authenticated: withAuth
    };
}

(async function main() {
    const results = await Promise.all([
        smoke('en-US'),
        smoke('ru_RU'),
        smoke('fr'),
        smoke('en-US', true)
    ]);

    process.stdout.write(
        'Main plugin smoke tests passed: ' +
        results.map(item => item.locale + (item.authenticated ? ' (AUTH V2 Search)' : ' (' + item.settings + ' settings)')).join(', ') +
        '; ' + ruKeys.length + ' RU/EN translation keys validated.\\n'
    );
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
