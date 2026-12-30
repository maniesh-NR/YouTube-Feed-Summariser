import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  COMMAND_PALETTE_CATEGORY_LABELS,
  COMMAND_PALETTE_MAX_PINNED,
  COMMAND_PALETTE_MAX_RECENT,
  DEFAULT_COMMAND_PALETTE_ITEMS,
  DEFAULT_KEYBOARD_SHORTCUTS,
  SETTINGS_CATEGORY_SEARCH_KEYWORDS,
  buildCommandPaletteSections,
  evaluateSettingsSectionSearch,
  filterCommandPaletteItems,
  formatSettingsSearchSummary,
  groupKeyboardShortcutsByScope,
  matchesSettingsSearch,
  normalizeCommandPalettePrefs,
  recordRecentCommandAction,
  resolveCommandPaletteShortcut,
  togglePinnedCommandAction,
  tokenizeSettingsSearch
} from '../userscript-helpers';
import { getCachedUserscriptSource, runUserscriptVmInContext } from './vm-harness';

test('Command palette filtering ranks prefix/title matches, filters by platform & category, and supports multi-token queries', () => {
  const simAll = filterCommandPaletteItems(DEFAULT_COMMAND_PALETTE_ITEMS, '', { platform: 'simulator' });
  const usAll = filterCommandPaletteItems(DEFAULT_COMMAND_PALETTE_ITEMS, '', { platform: 'userscript' });
  assert.ok(simAll.length > usAll.length, 'Simulator includes simulator-only tab/drawer commands');
  assert.ok(simAll.some((i) => i.id === 'toggle-chat'));
  assert.ok(!usAll.some((i) => i.id === 'toggle-chat'));

  const byCategory = filterCommandPaletteItems(DEFAULT_COMMAND_PALETTE_ITEMS, '', { category: 'export' });
  assert.ok(byCategory.length >= 2);
  assert.ok(byCategory.every((i) => i.category === 'export'));

  const byPrefix = filterCommandPaletteItems(DEFAULT_COMMAND_PALETTE_ITEMS, 'export md');
  assert.equal(byPrefix[0]?.id, 'export-markdown');

  const byKeyword = filterCommandPaletteItems(DEFAULT_COMMAND_PALETTE_ITEMS, 'obsidian');
  assert.ok(byKeyword.some((i) => i.id === 'export-markdown'));

  const byShortcut = filterCommandPaletteItems(DEFAULT_COMMAND_PALETTE_ITEMS, 'alt+shift+c', { platform: 'simulator' });
  assert.equal(byShortcut[0]?.id, 'toggle-chat');

  const noMatch = filterCommandPaletteItems(DEFAULT_COMMAND_PALETTE_ITEMS, 'zzz-nonexistent-cmd');
  assert.equal(noMatch.length, 0);
});

test('resolveCommandPaletteShortcut handles Ctrl/Cmd+K and ? safely while ignoring inputs, IME composition, and blocking overlays', () => {
  assert.equal(resolveCommandPaletteShortcut({ key: 'k', code: 'KeyK', ctrlKey: true }), 'toggle_palette');
  assert.equal(resolveCommandPaletteShortcut({ key: 'K', code: 'KeyK', metaKey: true }), 'toggle_palette');
  assert.equal(resolveCommandPaletteShortcut({ key: 'k', ctrlKey: true, isEditable: true }), 'toggle_palette');
  assert.equal(resolveCommandPaletteShortcut({ key: 'k', ctrlKey: true, shiftKey: true }), 'none');
  assert.equal(resolveCommandPaletteShortcut({ key: 'k', ctrlKey: true, altKey: true }), 'none');
  assert.equal(resolveCommandPaletteShortcut({ key: 'k', ctrlKey: true, isComposing: true }), 'none');

  assert.equal(resolveCommandPaletteShortcut({ key: '?', code: 'Slash', shiftKey: true }), 'open_shortcuts');
  assert.equal(resolveCommandPaletteShortcut({ key: '?' }), 'open_shortcuts');
  assert.equal(resolveCommandPaletteShortcut({ key: '?', isEditable: true }), 'none');
  assert.equal(resolveCommandPaletteShortcut({ key: '?', hasBlockingOverlay: true }), 'none');
  assert.equal(resolveCommandPaletteShortcut({ key: '?', ctrlKey: true }), 'none');
});

test('groupKeyboardShortcutsByScope groups entries in canonical order and filters by platform', () => {
  const simGroups = groupKeyboardShortcutsByScope(DEFAULT_KEYBOARD_SHORTCUTS, 'simulator');
  const usGroups = groupKeyboardShortcutsByScope(DEFAULT_KEYBOARD_SHORTCUTS, 'userscript');

  assert.deepEqual(
    simGroups.map((g) => g.scope),
    ['Global', 'Window & TTS', 'Podcast Studio', 'Overlays & Dialogs']
  );
  assert.ok(simGroups[0].items.some((i) => i.id === 'toggle-chat'));
  assert.ok(!usGroups[0].items.some((i) => i.id === 'toggle-chat'));
  assert.equal(COMMAND_PALETTE_CATEGORY_LABELS.settings, 'Settings & Help');
});

test('Userscript bundle preserves zero-drift parity and safe DOM hooks for command palette and shortcuts overlay', () => {
  const { rawSource: source } = getCachedUserscriptSource();

  for (const needle of [
    'yt-cmd-palette-scrim',
    'yt-cmd-palette-dialog',
    'yt-cmd-palette-input',
    'yt-cmd-palette-list',
    'yt-shortcuts-scrim',
    'yt-shortcuts-dialog',
    'openCommandPaletteDialog',
    'openKeyboardShortcutsDialog',
    'filterCommandPaletteItems',
    'resolveCommandPaletteShortcut',
    'groupKeyboardShortcutsByScope',
    'yt-podcast-waveform-presets'
  ]) {
    assert.ok(source.includes(needle), `Built userscript missing command palette/mobile hook: ${needle}`);
  }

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
    createTextNode: (txt: string) => ({ nodeType: 3, textContent: String(txt || '') }),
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
    document: mockDocument,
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
    JSON.parse(JSON.stringify(u.filterCommandPaletteItems(u.DEFAULT_COMMAND_PALETTE_ITEMS, 'podcast', { platform: 'userscript' }))),
    filterCommandPaletteItems(DEFAULT_COMMAND_PALETTE_ITEMS, 'podcast', { platform: 'userscript' })
  );
  assert.equal(u.resolveCommandPaletteShortcut({ key: 'k', ctrlKey: true }), 'toggle_palette');
  assert.equal(u.resolveCommandPaletteShortcut({ key: '?' }), 'open_shortcuts');
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.groupKeyboardShortcutsByScope(u.DEFAULT_KEYBOARD_SHORTCUTS, 'userscript'))),
    groupKeyboardShortcutsByScope(DEFAULT_KEYBOARD_SHORTCUTS, 'userscript')
  );
  assert.equal(u.COMMAND_PALETTE_MAX_RECENT, COMMAND_PALETTE_MAX_RECENT);
  assert.equal(u.COMMAND_PALETTE_MAX_PINNED, COMMAND_PALETTE_MAX_PINNED);

  const samplePrefs = { pinnedIds: ['open-settings', 'open-settings', 'toggle-theme'], recentIds: ['export-markdown', 'open-settings'] };
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.normalizeCommandPalettePrefs(samplePrefs, u.DEFAULT_COMMAND_PALETTE_ITEMS.map((i: any) => i.id)))),
    normalizeCommandPalettePrefs(samplePrefs, DEFAULT_COMMAND_PALETTE_ITEMS.map((i) => i.id))
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.recordRecentCommandAction(samplePrefs, 'switch-podcast'))),
    recordRecentCommandAction(samplePrefs, 'switch-podcast')
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.togglePinnedCommandAction(samplePrefs, 'open-settings'))),
    togglePinnedCommandAction(samplePrefs, 'open-settings')
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.buildCommandPaletteSections(u.DEFAULT_COMMAND_PALETTE_ITEMS, '', samplePrefs, { platform: 'userscript' }))),
    buildCommandPaletteSections(DEFAULT_COMMAND_PALETTE_ITEMS, '', samplePrefs, { platform: 'userscript' })
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.buildCommandPaletteSections(u.DEFAULT_COMMAND_PALETTE_ITEMS, 'open', samplePrefs, { platform: 'userscript' }))),
    buildCommandPaletteSections(DEFAULT_COMMAND_PALETTE_ITEMS, 'open', samplePrefs, { platform: 'userscript' })
  );

  // Verify focus trapping and opener restoration hooks in both command palette and shortcuts overlay
  const src08c = fs.readFileSync(path.resolve(process.cwd(), 'userscript/src/08c-command-palette-and-shortcuts.js'), 'utf8');
  const trapCount = (src08c.match(/trapFocus:\s*true/g) || []).length;
  const openerCount = (src08c.match(/openerEl:\s*prevFocus/g) || []).length;
  const boxCount = (src08c.match(/boxEl:\s*dialog/g) || []).length;
  assert.equal(trapCount, 2, 'Both command palette and keyboard shortcuts must enable trapFocus: true');
  assert.equal(openerCount, 2, 'Both command palette and keyboard shortcuts must pass openerEl: prevFocus');
  assert.equal(boxCount, 2, 'Both command palette and keyboard shortcuts must pass boxEl: dialog');
  assert.ok(src08c.includes('skipRestoreFocus'), 'Switching overlays or executing actions must support skipRestoreFocus');
});

test('Command palette favorites and recents normalize, cap, dedupe, boost search, and stay non-overlapping', () => {
  const validIds = DEFAULT_COMMAND_PALETTE_ITEMS.map((i) => i.id);
  const noisy = {
    pinnedIds: ['open-settings', '  open-settings  ', 'ghost-id', 123, '', 'toggle-theme'],
    recentIds: ['a', 'b', 'c', 'd', 'e', 'f', 'g']
  };
  const normalized = normalizeCommandPalettePrefs(noisy, validIds);
  assert.deepEqual(normalized.pinnedIds, ['open-settings', 'toggle-theme']);
  assert.equal(normalized.recentIds.length, 0);

  const cappedRecent = normalizeCommandPalettePrefs({
    pinnedIds: Array.from({ length: 20 }, (_, i) => `p-${i}`),
    recentIds: Array.from({ length: 10 }, (_, i) => `r-${i}`)
  });
  assert.equal(cappedRecent.pinnedIds.length, COMMAND_PALETTE_MAX_PINNED);
  assert.equal(cappedRecent.recentIds.length, COMMAND_PALETTE_MAX_RECENT);

  let prefs = normalizeCommandPalettePrefs(null);
  prefs = recordRecentCommandAction(prefs, 'switch-summary');
  prefs = recordRecentCommandAction(prefs, 'switch-transcript');
  prefs = recordRecentCommandAction(prefs, 'switch-summary');
  assert.deepEqual(prefs.recentIds, ['switch-summary', 'switch-transcript']);

  prefs = togglePinnedCommandAction(prefs, 'open-settings');
  prefs = togglePinnedCommandAction(prefs, 'switch-summary');
  assert.deepEqual(prefs.pinnedIds, ['switch-summary', 'open-settings']);
  prefs = togglePinnedCommandAction(prefs, 'switch-summary');
  assert.deepEqual(prefs.pinnedIds, ['open-settings']);

  // Empty query builds non-overlapping Pinned / Recent / All sections
  const sectioned = buildCommandPaletteSections(
    DEFAULT_COMMAND_PALETTE_ITEMS,
    '',
    { pinnedIds: ['open-settings'], recentIds: ['open-settings', 'switch-transcript'] },
    { platform: 'simulator' }
  );
  assert.deepEqual(
    sectioned.sections.map((s) => s.id),
    ['pinned', 'recent', 'all']
  );
  assert.deepEqual(sectioned.sections[0].items.map((i) => i.id), ['open-settings']);
  assert.deepEqual(sectioned.sections[1].items.map((i) => i.id), ['switch-transcript']);
  const flatIds = sectioned.flatItems.map((i) => i.id);
  assert.equal(new Set(flatIds).size, flatIds.length, 'flatItems must not contain duplicates across sections');

  // Non-empty query boosts pinned items to the top in a single results section
  const searched = buildCommandPaletteSections(
    DEFAULT_COMMAND_PALETTE_ITEMS,
    'open',
    { pinnedIds: ['open-quick-menu'], recentIds: [] },
    { platform: 'simulator' }
  );
  assert.equal(searched.sections.length, 1);
  assert.equal(searched.sections[0].id, 'results');
  assert.equal(searched.sections[0].items[0]?.id, 'open-quick-menu');
});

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
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/11a-events-sync-and-commands.js')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/11b1-migration-and-init.js')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/10a2-styles-podcast-and-transcript.js')), false);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/10a2-styles-podcast-studio.js')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/10a3-styles-toolbar-tts-and-transcript.js')), false);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/10a3a-styles-toolbar-and-tts-controls.js')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'userscript/src/10a3b-styles-toast-and-transcript.js')), true);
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
    'userscript/src/07d1a-window-body-core-and-modes.js',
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

