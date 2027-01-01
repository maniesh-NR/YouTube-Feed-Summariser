import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { buildLiveFollowUpSetupPayload } from '../userscript-helpers';
import {
  SIM_STORAGE_SCHEMA_KEY,
  SIM_CACHE_DATA_KEY,
  SIM_CACHE_INDEX_KEY,
  safeSimSetString,
  safeSimRemove,
  type SimStorageLike
} from '../simulator-storage';
import { wrapAuthorizedUserscriptSource } from './vm-harness';
test('131. 4D-2 Live FollowUp setup payload supports object & string signatures and simulator-storage safeSimSetString/safeSimRemove enforce STORE-OBS-02', () => {
  // 1. Live WebSocket setup payload regression: object-arg form must never emit models/[object Object]
  const objForm = buildLiveFollowUpSetupPayload({
    model: 'gemini-3.8-live',
    title: 'Battery Architecture Review',
    summaryContext: 'Solid-state separator durability at high cycling rates.'
  } as any);
  assert.equal(objForm.setup.model, 'models/gemini-3.8-live');
  assert.deepEqual(objForm.setup.generationConfig.responseModalities, ['AUDIO']);
  const sysTextObj = objForm.setup.systemInstruction?.parts?.[0]?.text || '';
  assert.ok(sysTextObj.includes('Battery Architecture Review'));
  assert.ok(sysTextObj.includes('Solid-state separator'));

  const strForm = buildLiveFollowUpSetupPayload('gemini-3.8-live', {
    title: 'Battery Architecture Review',
    summaryContext: 'Solid-state separator durability at high cycling rates.'
  });
  assert.deepEqual(strForm, objForm);

  // 2. AUD-08 VM parity on buildLiveFollowUpSetupPayload
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const source = fs.readFileSync(userscriptPath, 'utf8');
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
  vm.runInContext(wrapAuthorizedUserscriptSource(source), ctx, { filename: 'youtube-feed-summariser.user.js' });
  const u = win.__yt_summariser_test;
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.buildLiveFollowUpSetupPayload({ model: 'gemini-3.8-live', title: 'Battery Architecture Review', summaryContext: 'Solid-state separator durability at high cycling rates.' }))),
    objForm
  );

  // 3. STORE-OBS-02: safeSimSetString & safeSimRemove defer writes under version > 1 and recover QuotaExceededError
  const storeMap = new Map<string, string>();
  let triggerQuota = true;
  const simStore: SimStorageLike = {
    get length() {
      return storeMap.size;
    },
    key(i: number) {
      return Array.from(storeMap.keys())[i] ?? null;
    },
    getItem(k: string) {
      return storeMap.has(k) ? storeMap.get(k)! : null;
    },
    setItem(k: string, v: string) {
      if (k === 'yt_ui_accent_color' && triggerQuota) {
        triggerQuota = false;
        const err: any = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      storeMap.set(k, String(v));
    },
    removeItem(k: string) {
      storeMap.delete(k);
    }
  };
  storeMap.set(SIM_STORAGE_SCHEMA_KEY, JSON.stringify({ version: 1, status: 'complete' }));
  storeMap.set(SIM_CACHE_DATA_KEY, JSON.stringify({ v1: { id: 'v1', title: 'Old', timestamp: 1 } }));
  storeMap.set(SIM_CACHE_INDEX_KEY, JSON.stringify({ v1: 1 }));
  const recovered = safeSimSetString(simStore, 'yt_ui_accent_color', '#8ab4f8');
  assert.equal(recovered.ok, true);
  assert.equal(recovered.quotaRecovered, true);
  assert.equal(storeMap.get('yt_ui_accent_color'), '#8ab4f8');

  // Upgrade schema to future version > 1 -> safeSimSetString & safeSimRemove defer without modifying storage
  storeMap.set(SIM_STORAGE_SCHEMA_KEY, JSON.stringify({ version: 9, status: 'complete' }));
  const futPref = safeSimSetString(simStore, 'yt_app_theme_mode', 'dark');
  assert.equal(futPref.ok, false);
  assert.equal(futPref.reason, 'future_schema_deferred');
  assert.equal(storeMap.has('yt_app_theme_mode'), false);
  assert.equal(safeSimRemove(simStore, 'yt_ui_accent_color'), false);
  assert.equal(storeMap.get('yt_ui_accent_color'), '#8ab4f8');
});

