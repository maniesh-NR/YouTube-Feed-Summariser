import test from 'node:test';
import assert from 'node:assert/strict';

import vm from 'node:vm';

import {
  normalizeFollowUpTurnsList,
  MAX_FOLLOWUP_BRANCHES,
  branchFollowUpTurnsAtIndex,
  buildFollowUpBranchLabel,
  normalizeFollowUpBranchesList,
  createFollowUpBranchSnapshot,
  toggleFollowUpTurnStarAtIndex,
  getStarredFollowUpTurns
} from '../userscript-helpers';

import {
  getCachedUserscriptSource,
  runUserscriptVmInContext
} from './vm-harness';

test('69. Userscript follow-up chat JSON backup exports, validates schema/prototype keys, and merges/replaces cleanly', () => {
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
  runUserscriptVmInContext(ctx);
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
  const source = getCachedUserscriptSource().rawSource;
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
  runUserscriptVmInContext(ctx);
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
  const source = getCachedUserscriptSource().rawSource;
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
  runUserscriptVmInContext(ctx);
  const u = win.__yt_summariser_test;

  const vmToggled = JSON.parse(JSON.stringify(u.toggleFollowUpTurnStarAtIndex(turns, 2)));
  assert.deepEqual(vmToggled, JSON.parse(JSON.stringify(toggleFollowUpTurnStarAtIndex(turns, 2))));
  const vmStarred = JSON.parse(JSON.stringify(u.getStarredFollowUpTurns(vmToggled.turns)));
  assert.deepEqual(vmStarred.map((e: any) => e.index), [1, 2]);

  assert.match(source, /toggleFollowUpTurnStar\(/);
  assert.match(source, /yt-turn-star-btn/);
  assert.match(source, /yt-thread-star-filter-btn/);
});
