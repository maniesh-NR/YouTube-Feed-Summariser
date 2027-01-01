import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {
  searchFollowUpBranches,
  formatStarredFollowUpTurnsMarkdown,
  buildStarredFollowUpTurnsJson,
  mergeStarredFollowUpTurnsFromJson,
  formatStarredFollowUpImportSummary
} from '../userscript-helpers';
import {
  getCachedUserscriptSource,
  runUserscriptVmInContext
} from './vm-harness';

function createMinimalVmContext() {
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
  return win;
}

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

  const win = createMinimalVmContext();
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
  assert.deepEqual(tsJson.turns.map((t) => t.index), [0, 2]);

  const win = createMinimalVmContext();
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

  const win = createMinimalVmContext();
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

  const source = getCachedUserscriptSource().rawSource;
  assert.match(source, /yt-thread-star-export-json-btn/);
  assert.match(source, /yt-thread-star-import-btn/);
  assert.match(source, /yt-thread-empty-import-row/);
  assert.match(source, /downloadStarredTurnsJson/);
  assert.match(source, /importStarredFollowUpTurnsJson/);
  assert.match(source, /this\.showStarredTurnsOnly \? 1 : 0/);

  const win = createMinimalVmContext();
  const vmSummaries = cases.map((c) => win.__yt_summariser_test.formatStarredFollowUpImportSummary(c));
  assert.deepEqual(vmSummaries, tsSummaries);
  assert.equal(typeof win.__yt_summariser_test.downloadStarredTurnsJson, 'function');
  assert.equal(typeof win.__yt_summariser_test.SummaryWindow.prototype.importStarredFollowUpTurnsJson, 'function');
});
