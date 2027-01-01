import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

import {
  SETTINGS_EXPORT_FORMAT,
  SETTINGS_EXPORT_VERSION,
  normalizeExportedApiKeys,
  buildSettingsExportPayload,
  parseSettingsImportPayload,
  mergeImportedApiKeys
} from '../userscript-helpers';

import {
  runUserscriptVmInContext
} from './vm-harness';

test('66. Export/Import settings defaults exclude API keys, support optional key export, sanitize imports, and match userscript parity', () => {
  const sampleKeys = [
    { id: 'k_1', name: 'Primary', key: 'AIzaTestKeyPrimary1234567890' },
    { id: 'k_1', name: 'Dup Secret', key: 'AIzaTestKeyPrimary1234567890' },
    { id: 'k_2', name: 'Backup', key: 'AIzaTestKeyBackup0987654321' },
    { id: 'bad', name: 'Empty', key: '   ' }
  ];
  const normalizedKeys = normalizeExportedApiKeys(sampleKeys);
  assert.equal(normalizedKeys.length, 2);

  const snapshotInput = {
    appThemeMode: 'light' as const,
    uiAccentColor: '#a78bfa',
    summaryPersona: 'technical' as const,
    outputLanguage: 'Japanese',
    defaultSummaryModel: 'gemini-3-flash-preview',
    defaultSummarySource: 'text' as const,
    altTitleMode: 'manual' as const,
    selectedTtsModel: 'gemini-3.8-flash-tts',
    transcribeModel: 'gemini-3.5-transcribe',
    translateModel: 'gemini-3.5-live-translate-preview',
    translateTargetLang: 'French',
    liveFollowUpModel: 'gemini-3.8-live',
    decisionCoordinatorEnabled: false,
    showHistoryBottomTab: true,
    historyTabVisibility: 'always' as const,
    customModels: ['custom-gemini-test'],
    apiKeys: sampleKeys,
    lastKeyId: 'k_2'
  };

  // Default export MUST exclude API keys
  const exportNoKeys = buildSettingsExportPayload(snapshotInput);
  assert.equal(exportNoKeys.format, SETTINGS_EXPORT_FORMAT);
  assert.equal(exportNoKeys.version, SETTINGS_EXPORT_VERSION);
  assert.equal(exportNoKeys.includesApiKeys, false);
  assert.equal('apiKeys' in exportNoKeys, false);
  assert.equal('lastKeyId' in exportNoKeys, false);
  assert.equal(exportNoKeys.settings.uiAccentColor, '#A78BFA');
  assert.equal(exportNoKeys.settings.summaryPersona, 'technical');

  // Optional toggle ON includes deduplicated API keys
  const exportWithKeys = buildSettingsExportPayload(snapshotInput, { includeApiKeys: true });
  assert.equal(exportWithKeys.includesApiKeys, true);
  assert.equal(exportWithKeys.apiKeys?.length, 2);
  assert.equal(exportWithKeys.lastKeyId, 'k_2');

  // Parse round-trip without keys
  const parsedNoKeys = parseSettingsImportPayload(JSON.stringify(exportNoKeys));
  assert.equal(parsedNoKeys.ok, true);
  assert.equal(parsedNoKeys.hasApiKeys, false);
  assert.equal(parsedNoKeys.settings?.outputLanguage, 'Japanese');
  assert.equal(parsedNoKeys.settings?.altTitleMode, 'manual');

  // Parse round-trip with keys + prototype pollution & invalid value clamping
  const tamperedJson = JSON.stringify({
    format: SETTINGS_EXPORT_FORMAT,
    version: 1,
    includesApiKeys: true,
    __proto__: { polluted: true },
    settings: {
      __proto__: { evil: true },
      appThemeMode: 'dark',
      uiAccentColor: '#f472b6',
      defaultSummaryModel: 'gemini-2.5-pro-paid-invalid',
      uiFormatting: { fontSizePx: 99, density: 'relaxed' },
      genFormatting: { lineHeight: 9.5, fontSizePx: 4 },
      defaultTtsRate: 8.5,
      defaultTtsPitch: -5,
      customModels: ['my-custom-ok', 123]
    },
    apiKeys: [
      { id: 'k_imp', name: 'Imported Key', key: 'AIzaImportedSecretValue111' }
    ],
    lastKeyId: 'k_imp'
  });

  const parsedTampered = parseSettingsImportPayload(tamperedJson);
  assert.equal(parsedTampered.ok, true);
  assert.equal((parsedTampered.settings as any)?.evil, undefined);
  assert.equal(parsedTampered.settings?.defaultSummaryModel, 'gemini-3.8-flash');
  assert.equal(parsedTampered.settings?.uiFormatting?.fontSizePx, 18);
  assert.equal(parsedTampered.settings?.genFormatting?.lineHeight, 2);
  assert.equal(parsedTampered.settings?.defaultTtsRate, 2);
  assert.equal(parsedTampered.settings?.defaultTtsPitch, 0.5);
  assert.deepEqual(parsedTampered.settings?.customModels, ['my-custom-ok']);
  assert.equal(parsedTampered.hasApiKeys, true);
  assert.equal(parsedTampered.apiKeys?.length, 1);

  // Merge imported API keys safely preserves existing secrets & avoids duplicates
  const merged = mergeImportedApiKeys(
    [
      { id: 'k_1', name: 'Existing Key', key: 'AIzaExistingSecret000' },
      { id: 'k_dup', name: 'Key 2', key: 'AIzaImportedSecretValue111' }
    ],
    [
      { id: 'k_1', name: 'Colliding ID New Secret', key: 'AIzaBrandNewSecret222' },
      { id: 'k_other', name: 'Renamed Custom', key: 'AIzaImportedSecretValue111' }
    ]
  );
  assert.equal(merged.length, 3);
  assert.equal(merged[1].name, 'Renamed Custom');
  assert.notEqual(merged[2].id, 'k_1');
  assert.equal(merged[2].key, 'AIzaBrandNewSecret222');

  // Reject malformed / wrong-format / empty / future-version payloads
  assert.equal(parseSettingsImportPayload('').ok, false);
  assert.equal(parseSettingsImportPayload('{not json').ok, false);
  assert.equal(parseSettingsImportPayload(JSON.stringify({ format: 'other-app', version: 1 })).ok, false);
  assert.equal(parseSettingsImportPayload(JSON.stringify({ format: SETTINGS_EXPORT_FORMAT, version: 99 })).ok, false);

  // AUD-08 VM parity check with youtube-feed-summariser.user.js
  const makeStub = (tag = 'div'): any => ({
    tagName: tag.toUpperCase(),
    style: {},
    dataset: {},
    className: '',
    textContent: '',
    innerText: '',
    value: '',
    checked: false,
    classList: { add: () => {}, remove: () => {}, contains: () => false, toggle: () => false },
    setAttribute: () => {},
    getAttribute: () => null,
    hasAttribute: () => false,
    removeAttribute: () => {},
    appendChild: (c: any) => c,
    insertBefore: (c: any) => c,
    remove: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    attachShadow: () => makeStub('shadow-root')
  });
  const doc: any = {
    readyState: 'complete',
    documentElement: makeStub('html'),
    head: makeStub('head'),
    body: makeStub('body'),
    createElement: (t: string) => makeStub(t),
    createElementNS: (_: string, t: string) => makeStub(t),
    createTextNode: (t: string) => ({ nodeType: 3, textContent: t }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  const win: any = {
    location: { href: 'https://www.youtube.com/', pathname: '/', search: '', origin: 'https://www.youtube.com' },
    innerWidth: 1440,
    innerHeight: 900,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    navigator: { userAgent: 'node-vm' },
    speechSynthesis: { getVoices: () => [], cancel: () => {} },
    document: doc
  };
  win.window = win;
  const ctx: any = {
    window: win,
    self: win,
    globalThis: win,
    document: doc,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    console,
    setTimeout: (fn: (...a: any[]) => void, ms?: number) => {
      const h = setTimeout(fn, ms);
      h?.unref?.();
      return h;
    },
    clearTimeout,
    setInterval: (fn: (...a: any[]) => void, ms?: number) => {
      const h = setInterval(fn, ms);
      h?.unref?.();
      return h;
    },
    clearInterval,
    URL,
    Blob,
    Promise,
    JSON,
    Math,
    Date,
    RegExp,
    Error,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    CSS: { escape: (s: string) => s },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    SpeechSynthesisUtterance: class {},
    Event: class { constructor(public type: string) {} },
    CustomEvent: class { constructor(public type: string, public detail?: any) {} },
    GM_getValue: (_k: string, d: any) => d,
    GM_setValue: () => {},
    GM_deleteValue: () => {},
    GM_listValues: () => [],
    GM_addValueChangeListener: () => 1,
    GM_registerMenuCommand: () => 1,
    GM_addStyle: () => {},
    GM_setClipboard: () => {},
    GM_xmlhttpRequest: () => {}
  };
  vm.createContext(ctx);
  runUserscriptVmInContext(ctx);
  const u = win.__yt_summariser_test;

  const uExportNoKeys = JSON.parse(JSON.stringify(u.buildSettingsExportPayload(snapshotInput)));
  assert.equal(uExportNoKeys.includesApiKeys, false);
  assert.equal('apiKeys' in uExportNoKeys, false);
  assert.equal(uExportNoKeys.settings.summaryPersona, exportNoKeys.settings.summaryPersona);

  const uExportKeys = JSON.parse(JSON.stringify(u.buildSettingsExportPayload(snapshotInput, { includeApiKeys: true })));
  assert.equal(uExportKeys.includesApiKeys, true);
  assert.equal(uExportKeys.apiKeys.length, 2);

  const uParsed = JSON.parse(JSON.stringify(u.parseSettingsImportPayload(JSON.stringify(uExportKeys))));
  assert.equal(uParsed.ok, true);
  assert.equal(uParsed.hasApiKeys, true);
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.mergeImportedApiKeys(sampleKeys.slice(0, 1), [{ id: 'k_9', name: 'Nine', key: 'AIzaNewNine' }]))).length,
    2
  );
});

