import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  SETTINGS_CATEGORY_SEARCH_KEYWORDS,
  evaluateSettingsSectionSearch,
  formatSettingsSearchSummary,
  matchesSettingsSearch,
  tokenizeSettingsSearch
} from '../userscript-helpers';
import { getCachedUserscriptSource, runUserscriptVmInContext } from './vm-harness';
test('Settings quick search helpers match multi-token queries with userscript parity', () => {
  assert.deepEqual(tokenizeSettingsSearch('  Accent   WHEEL color '), ['accent', 'wheel', 'color']);
  assert.deepEqual(tokenizeSettingsSearch(''), []);
  assert.equal(matchesSettingsSearch('UI Accent Color Wheel', ''), true);
  assert.equal(matchesSettingsSearch(SETTINGS_CATEGORY_SEARCH_KEYWORDS.summaries, 'prompt template'), true);
  assert.equal(matchesSettingsSearch(SETTINGS_CATEGORY_SEARCH_KEYWORDS.titles, 'dearrow channel'), true);
  assert.equal(matchesSettingsSearch(SETTINGS_CATEGORY_SEARCH_KEYWORDS.appearance, 'podcast host'), false);

  const { rawSource: source } = getCachedUserscriptSource();
  const makeMockEl = (tag: string): any => {
    const attrs: Record<string, string> = {};
    const children: any[] = [];
    return {
      tagName: String(tag || 'div').toUpperCase(),
      style: {},
      dataset: {},
      className: '',
      textContent: '',
      children,
      childNodes: children,
      isConnected: true,
      classList: { add: () => {}, remove: () => {}, contains: () => false, toggle: () => false },
      setAttribute: (k: string, v: string) => { attrs[k] = String(v); },
      getAttribute: (k: string) => (k in attrs ? attrs[k] : null),
      hasAttribute: (k: string) => k in attrs,
      removeAttribute: (k: string) => { delete attrs[k]; },
      appendChild: (c: any) => { children.push(c); return c; },
      insertBefore: (c: any) => { children.unshift(c); return c; },
      remove: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      querySelector: () => null,
      querySelectorAll: () => [],
      closest: () => null,
      attachShadow: () => makeMockEl('shadow-root')
    };
  };
  const mockDocument: any = {
    readyState: 'complete',
    documentElement: makeMockEl('html'),
    head: makeMockEl('head'),
    body: makeMockEl('body'),
    createElement: (tag: string) => makeMockEl(tag),
    createElementNS: (_ns: string, tag: string) => makeMockEl(tag),
    createTextNode: (t: string) => ({ nodeType: 3, textContent: String(t || '') }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  const mockWindow: any = {
    location: { href: 'https://www.youtube.com/', pathname: '/', search: '', origin: 'https://www.youtube.com' },
    innerWidth: 1440,
    innerHeight: 900,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    navigator: { userAgent: 'node-vm', clipboard: { writeText: async () => {} } },
    speechSynthesis: { getVoices: () => [], cancel: () => {} },
    document: mockDocument
  };
  mockWindow.window = mockWindow;
  const ctx: Record<string, any> = {
    window: mockWindow,
    self: mockWindow,
    globalThis: mockWindow,
    document: mockWindow.document,
    navigator: mockWindow.navigator,
    location: mockWindow.location,
    localStorage: mockWindow.localStorage,
    console,
    setTimeout: (fn: (...a: any[]) => void, ms?: number, ...rest: any[]) => {
      const h = setTimeout(fn, ms, ...rest);
      h?.unref?.();
      return h;
    },
    clearTimeout,
    setInterval: (fn: (...a: any[]) => void, ms?: number, ...rest: any[]) => {
      const h = setInterval(fn, ms, ...rest);
      h?.unref?.();
      return h;
    },
    clearInterval,
    URL, Blob, Promise, JSON, Math, Date, RegExp, Error, Map, Set, Array, Object, String, Number, Boolean,
    CSS: { escape: (s: string) => String(s) },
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
  const u = mockWindow.__yt_summariser_test;

  assert.deepEqual(
    JSON.parse(JSON.stringify(u.SETTINGS_CATEGORY_SEARCH_KEYWORDS)),
    JSON.parse(JSON.stringify(SETTINGS_CATEGORY_SEARCH_KEYWORDS))
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.tokenizeSettingsSearch('DeArrow  Clickbait'))),
    tokenizeSettingsSearch('DeArrow  Clickbait')
  );
  assert.equal(u.matchesSettingsSearch('Prompt Template Presets', 'template preset'), true);
  assert.equal(u.matchesSettingsSearch('Prompt Template Presets', 'dearrow'), false);

  // Verify 09a split modules and key symbols exist in assembled bundle
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/09a-alt-titles-and-thumbnails.js')), false);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/09a1-alt-titles-generation.js')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/09a2-dearrow-and-thumbnails.js')), false);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/09a2a-dearrow-formatting-and-thumbnails.js')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/09a2b-dearrow-dom-inspection-and-sync.js')), true);
  for (const sym of [
    'function generateAlternativeTitle',
    'function getCardVideoId',
    'function applyPairedAiThumbnailForCard',
    'function resetRecycledFeedCardState'
  ]) {
    assert.ok(source.includes(sym), `Assembled bundle missing ${sym} after 09a split`);
  }

  // Verify accessibility & safe DOM hygiene across Settings search, PromptTemplatesManager, and vite.config.ts
  const settingsTsx = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
  const tplTsx = fs.readFileSync(path.resolve(process.cwd(), 'src/components/settings/PromptTemplatesManager.tsx'), 'utf8');
  const src08a1 =
    fs.readFileSync(path.resolve(process.cwd(), 'userscript/src/08a1a1-settings-dialog-shell-and-search.js'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'userscript/src/08a1a2-settings-dialog-appearance-and-accent.js'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'userscript/src/08a1b1-settings-dialog-summaries-and-templates.js'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'userscript/src/08a1b2-settings-dialog-language-and-titles.js'), 'utf8');
  const viteCfg = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');

  assert.ok(settingsTsx.includes('settings-search-input'));
  assert.ok(settingsTsx.includes('ArrowRight') && settingsTsx.includes('ArrowLeft'));
  assert.ok(!/\.innerHTML\s*=|\balert\(|\bconfirm\(/.test(settingsTsx));

  assert.ok(tplTsx.includes('aria-pressed'));
  assert.ok(tplTsx.includes('handleCancelDelete'));
  assert.ok(tplTsx.includes('nameInputRef?.focus()'));

  assert.ok(src08a1.includes('yt-settings-search-input'));
  assert.ok(src08a1.includes("'aria-pressed'"));
  assert.ok(src08a1.includes('afterConfirmFocusEl: tplNameInput'));
  assert.ok(src08a1.includes('ArrowRight') && src08a1.includes('ArrowLeft'));
  assert.ok(!/\.innerHTML\s*=|\balert\(|\bconfirm\(/.test(src08a1));

  assert.ok(!viteCfg.includes('__dirname'), 'vite.config.ts must not use __dirname under Vite 8 native configLoader');

  // Row-level Settings search evaluation & summary formatting parity
  const sampleRows = [
    'Default Summary Model gemini-3.8-flash',
    'Default Summary Persona executive technical quiz',
    'Output Language English'
  ];
  const rowMatch = evaluateSettingsSectionSearch('summaries video', sampleRows, 'persona');
  assert.deepEqual(rowMatch, {
    showSection: true,
    matchedRowCount: 1,
    visibleRowIndices: [1],
    matchedByCategoryOnly: false
  });
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.evaluateSettingsSectionSearch('summaries video', sampleRows, 'persona'))),
    rowMatch
  );

  const catFallback = evaluateSettingsSectionSearch('summaries prompt template', sampleRows, 'template');
  assert.deepEqual(catFallback, {
    showSection: true,
    matchedRowCount: 0,
    visibleRowIndices: [0, 1, 2],
    matchedByCategoryOnly: true
  });
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.evaluateSettingsSectionSearch('summaries prompt template', sampleRows, 'template'))),
    catFallback
  );

  const miss = evaluateSettingsSectionSearch('summaries', sampleRows, 'zzzz-miss');
  assert.deepEqual(miss, {
    showSection: false,
    matchedRowCount: 0,
    visibleRowIndices: [],
    matchedByCategoryOnly: false
  });
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.evaluateSettingsSectionSearch('summaries', sampleRows, 'zzzz-miss'))),
    miss
  );

  for (const args of [
    { isSearching: false, sectionCount: 7, matchedRowCount: 0 },
    { isSearching: true, sectionCount: 1, matchedRowCount: 1 },
    { isSearching: true, sectionCount: 2, matchedRowCount: 5 },
    { isSearching: true, sectionCount: 1, matchedRowCount: 0 },
    { isSearching: true, sectionCount: 0, matchedRowCount: 0 }
  ]) {
    assert.equal(u.formatSettingsSearchSummary(args), formatSettingsSearchSummary(args));
  }
  assert.equal(formatSettingsSearchSummary({ isSearching: true, sectionCount: 1, matchedRowCount: 1 }), '1 match · 1 section');
  assert.equal(formatSettingsSearchSummary({ isSearching: true, sectionCount: 0, matchedRowCount: 0 }), '0 matches');

  // Verify 11a/11b and 10a2/10a3 module splits and assembled bundle integrity
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/11-events-sync-and-init.js')), false);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/11a-events-sync-and-commands.js')), false);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/11a1-keyboard-and-escape-events.js')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/11a2-cross-tab-sync-and-commands.js')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/11b1-migration-and-init.js')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/10a2-styles-podcast-and-transcript.js')), false);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/10a2-styles-podcast-studio.js')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/10a3-styles-toolbar-tts-and-transcript.js')), false);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/10a3a-styles-toolbar-and-tts-controls.js')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/10a3b-styles-toast-and-transcript.js')), false);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/10a3b1-styles-toast-and-transcript-bar.js')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/10a3b2-styles-chapters-and-transcript-lines.js')), true);
  for (const needle of [
    'function setupKeyboardListeners',
    'function setupCrossTabSync',
    'function runStorageMigrationIfNeeded',
    'function onDomReady',
    '.yt-podcast-gen-badge',
    '.yt-transcript-highlight',
    '.yt-settings-search-hidden'
  ]) {
    assert.ok(source.includes(needle), `Assembled bundle missing ${needle} after 11/10a2 split`);
  }

  // Verify 04b, 07d1, and 08a1 module splits and assembled bundle integrity
  for (const removed of [
    'userscript/src/04b-caches-ratings-and-window-bounds.js',
    'userscript/src/04b1-window-bounds-and-history-prefs.js',
    'userscript/src/04b2-summary-cache-and-invalidation.js',
    'userscript/src/07d1-window-body-render.js',
    'userscript/src/07d1a-window-body-core-and-modes.js',
    'userscript/src/08a1-settings-dialog-general.js',
    'userscript/src/08a1a-settings-dialog-shell-and-appearance.js'
  ]) {
    assert.equal(fs.existsSync(path.resolve(process.cwd(), removed)), false, `${removed} should be removed after split`);
  }
  for (const added of [
    'userscript/src/04b1a-alt-titles-drafts-and-history-prefs.js',
    'userscript/src/04b1b-window-bounds-and-interactions.js',
    'userscript/src/04b2a-cache-index-rw-and-clear.js',
    'userscript/src/04b2b-dearrow-title-formatting-and-state.js',
    'userscript/src/07d1a1-window-body-signature-and-states.js',
    'userscript/src/07d1a2-window-body-chapters-and-translate.js',
    'userscript/src/07d1b1-window-body-factcheck-and-thread-bar.js',
    'userscript/src/07d1b2-window-body-turns-and-scroll.js',
    'userscript/src/08a1a1-settings-dialog-shell-and-search.js',
    'userscript/src/08a1a2-settings-dialog-appearance-and-accent.js',
    'userscript/src/08a1b1-settings-dialog-summaries-and-templates.js',
    'userscript/src/08a1b2-settings-dialog-language-and-titles.js'
  ]) {
    assert.equal(fs.existsSync(path.resolve(process.cwd(), added)), true, `${added} should exist after split`);
  }
  for (const needle of [
    'function extractVideoIdFromCacheKey',
    'function exportCustomPromptTemplatesBackup',
    'function parseCustomPromptTemplatesImport',
    'yt-template-export-btn',
    'yt-fact-box'
  ]) {
    assert.ok(source.includes(needle), `Assembled bundle missing ${needle} after 04b/07d1/08a1 split`);
  }
});

