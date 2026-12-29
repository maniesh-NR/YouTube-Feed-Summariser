import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import path from 'node:path';
import vm from 'node:vm';

import {
  normalizeFollowUpTurnsList,
  MAX_FOLLOWUP_BRANCHES,
  branchFollowUpTurnsAtIndex,
  buildFollowUpBranchLabel,
  normalizeFollowUpBranchesList,
  createFollowUpBranchSnapshot,
  toggleFollowUpTurnStarAtIndex,
  getStarredFollowUpTurns,
  searchFollowUpBranches,
  formatStarredFollowUpTurnsMarkdown,
  buildStarredFollowUpTurnsJson,
  mergeStarredFollowUpTurnsFromJson,
  formatStarredFollowUpImportSummary
} from '../userscript-helpers';

import {
  wrapAuthorizedUserscriptSource
} from './vm-harness';

test('69. Userscript follow-up chat JSON backup exports, validates schema/prototype keys, and merges/replaces cleanly', () => {
  const source = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const gmStore = new Map<string, any>();
  const win: any = {
    location: { href: 'https://www.youtube.com/', hostname: 'www.youtube.com', pathname: '/' },
    navigator: { userAgent: 'Mozilla/5.0' },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
    document: {
      readyState: 'loading',
      documentElement: { setAttribute: () => {}, removeAttribute: () => {}, hasAttribute: () => false },
      addEventListener: () => {},
      createElement: () => ({ setAttribute: () => {}, appendChild: () => {}, style: {} }),
      querySelector: () => null,
      querySelectorAll: () => []
    }
  };
  win.window = win;
  const ctx = vm.createContext({
    window: win,
    document: win.document,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    console,
    URL,
    GM_getValue: (k: string, d: any) => (gmStore.has(k) ? gmStore.get(k) : d),
    GM_setValue: (k: string, v: any) => { gmStore.set(k, v); },
    GM_deleteValue: (k: string) => { gmStore.delete(k); },
    GM_listValues: () => Array.from(gmStore.keys()),
    GM_addStyle: () => {},
    GM_registerMenuCommand: () => {},
    GM_addValueChangeListener: () => {}
  });
  vm.runInContext(wrapAuthorizedUserscriptSource(source), ctx, { filename: 'youtube-feed-summariser.user.js' });
  const u = win.__yt_summariser_test;

  assert.equal(u.FOLLOWUP_BACKUP_FORMAT, 'yt-feed-summariser-chats');
  assert.equal(u.FOLLOWUP_BACKUP_VERSION, 1);

  const built = u.buildFollowUpHistoryBackupPayload({
    vidAAA11111: [{ q: 'What is the thesis?', a: 'Batteries scale with manufacturing.' }],
    vidBBB22222: [
      { q: 'Q1?', a: 'A1.' },
      { q: 'Q2?', a: 'A2.' }
    ],
    __proto__: [{ q: 'evil', a: 'pollute' }]
  });
  assert.equal(built.threadCount, 2);
  assert.equal(built.turnCount, 3);
  assert.equal(Object.prototype.hasOwnProperty.call(built.threads, '__proto__'), false);

  assert.equal(u.parseFollowUpHistoryBackupJson('').ok, false);
  assert.equal(u.parseFollowUpHistoryBackupJson('{bad').ok, false);
  assert.equal(u.parseFollowUpHistoryBackupJson(JSON.stringify({ format: 'wrong', threads: {} })).ok, false);
  assert.equal(u.parseFollowUpHistoryBackupJson(JSON.stringify({ version: 9, threads: { a: [{ q: 'x', a: 'y' }] } })).ok, false);

  const impMerge = u.importFollowUpChatHistoryBackup(JSON.stringify(built), 'merge');
  assert.equal(impMerge.ok, true);
  assert.equal(impMerge.mode, 'merge');
  assert.equal(impMerge.importedVideos, 2);
  assert.equal(impMerge.totalTurns, 3);

  const exportedBack = u.exportAllFollowUpChatHistoryBackup();
  assert.equal(exportedBack.threadCount, 2);
  assert.equal(exportedBack.turnCount, 3);

  const smallerReplace = u.buildFollowUpHistoryBackupPayload({
    vidCCC33333: [{ q: 'Only one', a: 'Replaced.' }]
  });
  const impReplace = u.importFollowUpChatHistoryBackup(JSON.stringify(smallerReplace), 'replace');
  assert.equal(impReplace.ok, true);
  assert.equal(impReplace.mode, 'replace');
  assert.equal(impReplace.importedVideos, 1);

  const afterReplace = u.exportAllFollowUpChatHistoryBackup();
  assert.equal(afterReplace.threadCount, 1);
  assert.equal(afterReplace.turnCount, 1);
  assert.ok(afterReplace.threads.vidCCC33333);
});

test('70. Follow-up conversation branching helpers maintain AUD-08 VM parity, immutability, cap, and persistence', () => {
  const turns = [
    { q: 'What is the core innovation?', a: 'Solid ceramic electrolyte.', model: 'gemini-helium' },
    { q: 'How does it prevent dendrites?', a: 'High shear modulus blocks penetration.', model: 'gemini-helium' },
    { q: 'What is the cycle life target?', a: 'Over 1,000 fast-charge cycles.', model: 'gemini-helium' }
  ];

  // Bounds & immutability checks on TS helpers
  assert.equal(branchFollowUpTurnsAtIndex(turns, -1), null);
  assert.equal(branchFollowUpTurnsAtIndex(turns, 3), null);
  assert.equal(branchFollowUpTurnsAtIndex(turns, 1.5), null);
  const sliced = branchFollowUpTurnsAtIndex(turns, 1)!;
  assert.equal(sliced.length, 2);
  sliced[0].q = 'Mutated';
  assert.equal(turns[0].q, 'What is the core innovation?');

  const label = buildFollowUpBranchLabel(turns, 1);
  assert.equal(label, 'Branch · T2: How does it prevent dendrites?');
  const longLabel = buildFollowUpBranchLabel(
    [{ q: 'This is a very long question about electrochemical stability windows under load', a: 'Answer', model: 'G' }],
    0
  );
  assert.ok(longLabel.endsWith('…'));
  assert.ok(longLabel.length <= 46);

  // Cap enforcement (MAX_FOLLOWUP_BRANCHES = 10)
  let list: any[] = [];
  for (let i = 0; i < MAX_FOLLOWUP_BRANCHES + 3; i++) {
    const res = createFollowUpBranchSnapshot(list, turns, 0, {
      id: `br_${i}`,
      label: `Branch ${i}`,
      createdAt: 1000 + i
    });
    assert.ok(res);
    list = res.branches;
  }
  assert.equal(list.length, MAX_FOLLOWUP_BRANCHES);
  assert.equal(list[0].id, 'br_3');
  assert.equal(list[MAX_FOLLOWUP_BRANCHES - 1].id, `br_${MAX_FOLLOWUP_BRANCHES + 2}`);

  // Userscript VM parity & persistence
  const source = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const gmStore = new Map<string, any>();
  const win: any = {
    location: { href: 'https://www.youtube.com/', hostname: 'www.youtube.com', pathname: '/' },
    navigator: { userAgent: 'Mozilla/5.0' },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
    document: {
      readyState: 'loading',
      documentElement: { setAttribute: () => {}, removeAttribute: () => {}, hasAttribute: () => false },
      addEventListener: () => {},
      createElement: () => ({ setAttribute: () => {}, appendChild: () => {}, style: {} }),
      querySelector: () => null,
      querySelectorAll: () => []
    }
  };
  win.window = win;
  const ctx = vm.createContext({
    window: win,
    document: win.document,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    console,
    URL,
    GM_getValue: (k: string, d: any) => (gmStore.has(k) ? gmStore.get(k) : d),
    GM_setValue: (k: string, v: any) => { gmStore.set(k, v); },
    GM_deleteValue: (k: string) => { gmStore.delete(k); },
    GM_listValues: () => Array.from(gmStore.keys()),
    GM_addStyle: () => {},
    GM_registerMenuCommand: () => {},
    GM_addValueChangeListener: () => {}
  });
  vm.runInContext(wrapAuthorizedUserscriptSource(source), ctx, { filename: 'youtube-feed-summariser.user.js' });
  const u = win.__yt_summariser_test;

  assert.equal(u.MAX_FOLLOWUP_BRANCHES, MAX_FOLLOWUP_BRANCHES);
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.branchFollowUpTurnsAtIndex(turns, 1))),
    JSON.parse(JSON.stringify(branchFollowUpTurnsAtIndex(turns, 1)))
  );
  assert.equal(u.buildFollowUpBranchLabel(turns, 1), label);
  assert.equal(u.buildFollowUpBranchLabel(turns, 99), buildFollowUpBranchLabel(turns, 99));

  const saved = u.createFollowUpBranchSnapshot([], turns, 1, { id: 'br_vm_1', createdAt: 5000 });
  assert.ok(saved);
  u.saveFollowUpBranches('vidBRANCH01', saved.branches);
  const loaded = JSON.parse(JSON.stringify(u.readFollowUpBranches('vidBRANCH01')));
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].id, 'br_vm_1');
  assert.equal(loaded[0].turns.length, 2);
  assert.deepEqual(
    JSON.parse(JSON.stringify(normalizeFollowUpBranchesList(loaded))),
    loaded
  );

  // Confirm SummaryWindow branching UI & methods are wired in userscript source
  assert.match(source, /branchFollowUpFromTurn\(/);
  assert.match(source, /switchFollowUpBranch\(/);
  assert.match(source, /yt-turn-branch-btn/);
  assert.match(source, /yt-branch-bar/);
});

test('71. Follow-up turn starring helpers, normalization preservation, and userscript VM parity', () => {
  const turns = [
    { q: 'Q1', a: 'A1', model: 'Gemini' },
    { q: 'Q2', a: 'A2', model: 'Gemini', starred: true },
    { q: 'Q3', a: 'A3', model: 'Gemini' }
  ];

  // Preserved through normalization
  const norm = normalizeFollowUpTurnsList(turns);
  assert.equal('starred' in norm[0], false);
  assert.equal(norm[1].starred, true);
  assert.equal('starred' in norm[2], false);

  // Toggle on and off immutably
  const onRes = toggleFollowUpTurnStarAtIndex(turns, 0);
  assert.equal(onRes.found, true);
  assert.equal(onRes.starred, true);
  assert.equal(onRes.turns[0].starred, true);
  assert.equal((turns[0] as any).starred, undefined);

  const offRes = toggleFollowUpTurnStarAtIndex(onRes.turns, 1);
  assert.equal(offRes.found, true);
  assert.equal(offRes.starred, false);
  assert.equal('starred' in offRes.turns[1], false);

  const badRes = toggleFollowUpTurnStarAtIndex(turns, 99);
  assert.equal(badRes.found, false);
  assert.equal(badRes.starred, false);

  const starredOnly = getStarredFollowUpTurns(onRes.turns);
  assert.deepEqual(starredOnly.map((e) => e.index), [0, 1]);

  // Userscript VM parity
  const source = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const win: any = {
    location: { href: 'https://www.youtube.com/', hostname: 'www.youtube.com', pathname: '/' },
    navigator: { userAgent: 'Mozilla/5.0' },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
    document: {
      readyState: 'loading',
      documentElement: { setAttribute: () => {}, removeAttribute: () => {}, hasAttribute: () => false },
      addEventListener: () => {},
      createElement: () => ({ setAttribute: () => {}, appendChild: () => {}, style: {} }),
      querySelector: () => null,
      querySelectorAll: () => []
    }
  };
  win.window = win;
  const ctx = vm.createContext({
    window: win,
    document: win.document,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    console,
    URL,
    GM_getValue: (_k: string, d: any) => d,
    GM_setValue: () => {},
    GM_deleteValue: () => {},
    GM_listValues: () => [],
    GM_addStyle: () => {},
    GM_registerMenuCommand: () => {},
    GM_addValueChangeListener: () => {}
  });
  vm.runInContext(wrapAuthorizedUserscriptSource(source), ctx, { filename: 'youtube-feed-summariser.user.js' });
  const u = win.__yt_summariser_test;

  const vmToggled = JSON.parse(JSON.stringify(u.toggleFollowUpTurnStarAtIndex(turns, 2)));
  assert.deepEqual(vmToggled, JSON.parse(JSON.stringify(toggleFollowUpTurnStarAtIndex(turns, 2))));
  const vmStarred = JSON.parse(JSON.stringify(u.getStarredFollowUpTurns(vmToggled.turns)));
  assert.deepEqual(vmStarred.map((e: any) => e.index), [1, 2]);

  assert.match(source, /toggleFollowUpTurnStar\(/);
  assert.match(source, /yt-turn-star-btn/);
  assert.match(source, /yt-thread-star-filter-btn/);
});

test('72. Cross-branch follow-up search helper and userscript VM parity', () => {
  const branches = [
    {
      id: 'br_main',
      label: 'Main (2t)',
      createdAt: 1000,
      turns: [
        { q: 'Explain caching', a: 'Local caching speeds up repeat loads.', model: 'Gemini' },
        { q: 'Any downsides?', a: 'Stale entries require TTL.', model: 'Gemini' }
      ]
    },
    {
      id: 'br_alt',
      label: 'Branch · T1',
      createdAt: 2000,
      turns: [
        { q: 'Compare audio formats', a: 'Opus works well with caching.', model: 'Gemini' }
      ]
    }
  ];

  const empty = searchFollowUpBranches(branches, '   ');
  assert.equal(empty.totalMatches, 0);
  assert.equal(empty.hits.length, 0);

  const res = searchFollowUpBranches(branches, 'caching');
  assert.equal(res.totalMatches, 3);
  assert.deepEqual(
    res.hits.map((h) => [h.branchId, h.turnIndex, h.field]),
    [
      ['br_main', 0, 'q'],
      ['br_main', 0, 'a'],
      ['br_alt', 0, 'a']
    ]
  );

  const source = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const win: any = {
    location: { href: 'https://www.youtube.com/', hostname: 'www.youtube.com', pathname: '/' },
    navigator: { userAgent: 'Mozilla/5.0' },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
    document: {
      readyState: 'loading',
      documentElement: { setAttribute: () => {}, removeAttribute: () => {}, hasAttribute: () => false },
      addEventListener: () => {},
      createElement: () => ({ setAttribute: () => {}, appendChild: () => {}, style: {} }),
      querySelector: () => null,
      querySelectorAll: () => []
    }
  };
  win.window = win;
  const ctx = vm.createContext({
    window: win,
    document: win.document,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    console,
    URL,
    GM_getValue: (_k: string, d: any) => d,
    GM_setValue: () => {},
    GM_deleteValue: () => {},
    GM_listValues: () => [],
    GM_addStyle: () => {},
    GM_registerMenuCommand: () => {},
    GM_addValueChangeListener: () => {}
  });
  vm.runInContext(wrapAuthorizedUserscriptSource(source), ctx, { filename: 'youtube-feed-summariser.user.js' });
  const vmRes = JSON.parse(JSON.stringify(win.__yt_summariser_test.searchFollowUpBranches(branches, 'caching')));
  assert.deepEqual(vmRes, JSON.parse(JSON.stringify(res)));
});

test('73. formatStarredFollowUpTurnsMarkdown and buildStarredFollowUpTurnsJson maintain userscript VM parity', () => {
  const turns = [
    { q: 'First question', a: 'First answer', model: 'Gemini', starred: true },
    { q: 'Skip me', a: 'Not starred', model: 'Gemini' },
    { q: 'Second question', a: 'Second **starred** answer', model: 'gemini-2.5-flash', starred: true }
  ];
  const tsIso = '2026-12-27T12:30:00.000Z';
  const tsMd = formatStarredFollowUpTurnsMarkdown(turns, 'Systems "Talk"', tsIso);
  assert.ok(tsMd.includes('export_type: yt_summariser_starred_turns'));
  assert.ok(tsMd.includes('version: "2.13.0"'));
  assert.ok(tsMd.includes('starred_count: 2'));
  assert.ok(tsMd.includes('Second **starred** answer'));
  assert.ok(!tsMd.includes('Skip me'));

  const tsJson = buildStarredFollowUpTurnsJson(turns, 'Systems "Talk"', tsIso);
  assert.equal(tsJson.export_type, 'yt_summariser_starred_turns');
  assert.equal(tsJson.schema_version, 1);
  assert.equal(tsJson.app_version, '2.13.0');
  assert.equal(tsJson.starred_count, 2);
  assert.deepEqual(
    tsJson.turns.map((t) => t.index),
    [0, 2]
  );

  const source = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const win: any = {
    location: { href: 'https://www.youtube.com/', hostname: 'www.youtube.com', pathname: '/' },
    navigator: { userAgent: 'Mozilla/5.0' },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
    document: {
      readyState: 'loading',
      documentElement: { setAttribute: () => {}, removeAttribute: () => {}, hasAttribute: () => false },
      addEventListener: () => {},
      createElement: () => ({ setAttribute: () => {}, appendChild: () => {}, style: {} }),
      querySelector: () => null,
      querySelectorAll: () => []
    }
  };
  win.window = win;
  const ctx = vm.createContext({
    window: win,
    document: win.document,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    console,
    URL,
    GM_getValue: (_k: string, d: any) => d,
    GM_setValue: () => {},
    GM_deleteValue: () => {},
    GM_listValues: () => [],
    GM_addStyle: () => {},
    GM_registerMenuCommand: () => {},
    GM_addValueChangeListener: () => {}
  });
  vm.runInContext(wrapAuthorizedUserscriptSource(source), ctx, { filename: 'youtube-feed-summariser.user.js' });
  const vmMd = win.__yt_summariser_test.formatStarredFollowUpTurnsMarkdown(turns, 'Systems "Talk"', tsIso);
  const vmJson = JSON.parse(
    JSON.stringify(win.__yt_summariser_test.buildStarredFollowUpTurnsJson(turns, 'Systems "Talk"', tsIso))
  );
  assert.equal(vmMd, tsMd);
  assert.deepEqual(vmJson, JSON.parse(JSON.stringify(tsJson)));
});

test('74. mergeStarredFollowUpTurnsFromJson validates schema, merges cleanly, and maintains userscript VM parity', () => {
  const existing = [
    { q: 'Already starred', a: 'Keep me', model: 'Gemini', starred: true },
    { q: 'Plain turn', a: 'Star me', model: 'Gemini' }
  ];
  const bad = mergeStarredFollowUpTurnsFromJson(existing, '{not json');
  assert.equal(bad.ok, false);
  assert.equal(bad.turns.length, 2);

  const rawJson = JSON.stringify({
    export_type: 'yt_summariser_starred_turns',
    turns: [
      { index: 0, question: 'Already starred', answer: 'Keep me', model: 'Gemini' },
      { index: 1, question: 'Plain turn', answer: 'Star me', model: 'Gemini' },
      { index: 2, question: 'Restored turn', answer: 'Welcome back', model: 'gemini-2.5-pro' }
    ]
  });

  const tsRes = mergeStarredFollowUpTurnsFromJson(existing, rawJson);
  assert.equal(tsRes.ok, true);
  assert.equal(tsRes.alreadyStarredCount, 1);
  assert.equal(tsRes.starredExistingCount, 1);
  assert.equal(tsRes.restoredCount, 1);
  assert.equal(tsRes.turns.length, 3);
  assert.equal(tsRes.turns[1].starred, true);
  assert.equal(tsRes.turns[2].starred, true);

  const source = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const win: any = {
    location: { href: 'https://www.youtube.com/', hostname: 'www.youtube.com', pathname: '/' },
    navigator: { userAgent: 'Mozilla/5.0' },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
    document: {
      readyState: 'loading',
      documentElement: { setAttribute: () => {}, removeAttribute: () => {}, hasAttribute: () => false },
      addEventListener: () => {},
      createElement: () => ({ setAttribute: () => {}, appendChild: () => {}, style: {} }),
      querySelector: () => null,
      querySelectorAll: () => []
    }
  };
  win.window = win;
  const ctx = vm.createContext({
    window: win,
    document: win.document,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    console,
    URL,
    GM_getValue: (_k: string, d: any) => d,
    GM_setValue: () => {},
    GM_deleteValue: () => {},
    GM_listValues: () => [],
    GM_addStyle: () => {},
    GM_registerMenuCommand: () => {},
    GM_addValueChangeListener: () => {}
  });
  vm.runInContext(wrapAuthorizedUserscriptSource(source), ctx, { filename: 'youtube-feed-summariser.user.js' });
  const vmRes = JSON.parse(
    JSON.stringify(win.__yt_summariser_test.mergeStarredFollowUpTurnsFromJson(existing, rawJson))
  );
  assert.deepEqual(vmRes, JSON.parse(JSON.stringify(tsRes)));
});

test('75. formatStarredFollowUpImportSummary and userscript starred JSON export/import UI parity', () => {
  const cases = [
    { ok: false, error: 'Unrecognized starred turns JSON schema.' },
    { ok: true, restoredCount: 2, starredExistingCount: 1, alreadyStarredCount: 3 },
    { ok: true, restoredCount: 0, starredExistingCount: 0, alreadyStarredCount: 2 },
    { ok: true, restoredCount: 0, starredExistingCount: 0, alreadyStarredCount: 0 }
  ];
  const tsSummaries = cases.map((c) => formatStarredFollowUpImportSummary(c));
  assert.equal(tsSummaries[0], 'Unrecognized starred turns JSON schema.');
  assert.match(tsSummaries[1], /2 restored, 1 starred \(3 already starred\)/);
  assert.match(tsSummaries[2], /All 2 starred turns already bookmarked/);
  assert.match(tsSummaries[3], /No starred turns found in JSON/);

  const source = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  assert.match(source, /yt-thread-star-export-json-btn/);
  assert.match(source, /yt-thread-star-import-btn/);
  assert.match(source, /yt-thread-empty-import-row/);
  assert.match(source, /downloadStarredTurnsJson/);
  assert.match(source, /importStarredFollowUpTurnsJson/);
  assert.match(source, /this\.showStarredTurnsOnly \? 1 : 0/);

  const win: any = {
    location: { href: 'https://www.youtube.com/', hostname: 'www.youtube.com', pathname: '/' },
    navigator: { userAgent: 'Mozilla/5.0' },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
    document: {
      readyState: 'loading',
      documentElement: { setAttribute: () => {}, removeAttribute: () => {}, hasAttribute: () => false },
      addEventListener: () => {},
      createElement: () => ({ setAttribute: () => {}, appendChild: () => {}, style: {} }),
      querySelector: () => null,
      querySelectorAll: () => []
    }
  };
  win.window = win;
  const ctx = vm.createContext({
    window: win,
    document: win.document,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    console,
    URL,
    GM_getValue: (_k: string, d: any) => d,
    GM_setValue: () => {},
    GM_deleteValue: () => {},
    GM_listValues: () => [],
    GM_addStyle: () => {},
    GM_registerMenuCommand: () => {},
    GM_addValueChangeListener: () => {}
  });
  vm.runInContext(wrapAuthorizedUserscriptSource(source), ctx, { filename: 'youtube-feed-summariser.user.js' });
  const vmSummaries = cases.map((c) => win.__yt_summariser_test.formatStarredFollowUpImportSummary(c));
  assert.deepEqual(vmSummaries, tsSummaries);
  assert.equal(typeof win.__yt_summariser_test.downloadStarredTurnsJson, 'function');
  assert.equal(typeof win.__yt_summariser_test.SummaryWindow.prototype.importStarredFollowUpTurnsJson, 'function');
});
