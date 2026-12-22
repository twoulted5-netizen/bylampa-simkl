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

function smoke(languageValue) {
    const values = new Map([['language', languageValue]]);
    const components = [];
    const params = [];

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
        setTimeout(callback) {
            callback();
            return 1;
        },
        clearTimeout() {}
    };

    vm.runInNewContext(source, context, { timeout: 2000 });

    assert.equal(window.__bylampa_simkl_instance.state, 'initialized', 'Plugin did not initialize for ' + languageValue);
    assert.equal(window.__bylampaSimkl.version, versionRuntime[1], 'Public API version mismatch');
    assert.equal(components.length, 1, 'Settings component was not registered exactly once');
    assert.equal(params.length, 12, 'Unexpected settings parameter count');

    const connect = params.find(item => item.param && item.param.name === 'bylampa_simkl_connect');
    assert.ok(connect, 'Connect setting is missing');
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
        assert.ok(registeredText.every(value => !/[А-Яа-яЁё]/.test(String(value))), 'Russian UI text leaked into English settings');
    } else {
        assert.equal(connect.field.name, 'Подключить Simkl');
    }

    return {
        locale: languageValue,
        version: window.__bylampaSimkl.version,
        settings: params.length,
        initialized: window.__bylampa_simkl_instance.state
    };
}

const results = [
    smoke('en-US'),
    smoke('ru_RU'),
    smoke('fr')
];

process.stdout.write(
    'Main plugin smoke tests passed: ' +
    results.map(item => item.locale + ' (' + item.settings + ' settings)').join(', ') +
    '; ' + ruKeys.length + ' RU/EN translation keys validated.\n'
);
