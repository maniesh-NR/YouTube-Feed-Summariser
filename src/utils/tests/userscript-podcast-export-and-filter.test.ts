import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  buildDefaultPodcastHosts,
  nearestPodcastVoicePitchPreset,
  filterPodcastEpisodeTurns,
  buildPodcastExportFilename,
  formatPodcastEpisodeMarkdown,
  formatPodcastEpisodeJson
} from '../userscript-helpers';
import { wrapAuthorizedUserscriptSource } from './vm-harness';

test('58. Podcast script export, dialogue turn search/filter, nearest pitch preset & userscript VM parity hold', () => {
  assert.equal(nearestPodcastVoicePitchPreset(0.94).pitch, 0.88);
  assert.equal(nearestPodcastVoicePitchPreset(0.95).pitch, 1.0);
  assert.equal(nearestPodcastVoicePitchPreset(1.12).pitch, 1.08);
  assert.equal(nearestPodcastVoicePitchPreset(1.4).pitch, 1.18);
  assert.equal(nearestPodcastVoicePitchPreset(Number.NaN).pitch, 1.0);

  const hosts = buildDefaultPodcastHosts(3);
  const sampleEpisode = {
    title: 'Podcast: Raft Consensus Deep Dive',
    hostCount: 3,
    hosts,
    createdAt: 1700000000000,
    isComplete: true,
    generatedParts: 1,
    totalParts: 1,
    turns: [
      {
        id: 't1',
        speaker: hosts[0].name,
        role: hosts[0].role,
        voiceName: hosts[0].voiceName,
        pitch: hosts[0].pitch,
        text: 'Welcome to our breakdown of leader election [00:15].',
        timestampSec: 15
      },
      {
        id: 't2',
        speaker: hosts[1].name,
        role: hosts[1].role,
        voiceName: hosts[1].voiceName,
        pitch: hosts[1].pitch,
        text: 'Split votes resolve cleanly with randomized timeouts [04:20].',
        timestampSec: 260
      },
      {
        id: 't3',
        speaker: 'You (Listener)',
        role: 'Voice Question',
        voiceName: 'Kore',
        pitch: 1.0,
        text: 'What happens during a network partition?',
        isUser: true,
        isVoiceInput: true,
        timestampSec: null
      },
      {
        id: 't4',
        speaker: hosts[2].name,
        role: hosts[2].role,
        voiceName: hosts[2].voiceName,
        pitch: hosts[2].pitch,
        text: 'Only the majority side commits new log entries during a partition.',
        isResponse: true,
        timestampSec: 540
      }
    ]
  };

  const unfiltered = filterPodcastEpisodeTurns(sampleEpisode.turns);
  assert.equal(unfiltered.hasActiveFilter, false);
  assert.equal(unfiltered.matchCount, 4);
  assert.deepEqual(unfiltered.matches.map((m) => m.index), [0, 1, 2, 3]);

  const byText = filterPodcastEpisodeTurns(sampleEpisode.turns, { query: 'randomized' });
  assert.equal(byText.hasActiveFilter, true);
  assert.equal(byText.matchCount, 1);
  assert.equal(byText.matches[0].index, 1);

  const byTimestamp = filterPodcastEpisodeTurns(sampleEpisode.turns, { query: '04:20' });
  assert.equal(byTimestamp.matchCount, 1);
  assert.equal(byTimestamp.matches[0].index, 1);

  const bySpeaker = filterPodcastEpisodeTurns(sampleEpisode.turns, { speaker: hosts[0].name });
  assert.equal(bySpeaker.matchCount, 1);
  assert.equal(bySpeaker.matches[0].index, 0);

  const byUserQa = filterPodcastEpisodeTurns(sampleEpisode.turns, { speaker: '__user__' });
  assert.equal(byUserQa.matchCount, 2);
  assert.deepEqual(byUserQa.matches.map((m) => m.index), [2, 3]);

  const noMatch = filterPodcastEpisodeTurns(sampleEpisode.turns, { query: 'nonexistent-keyword' });
  assert.equal(noMatch.matchCount, 0);
  assert.equal(noMatch.totalCount, 4);

  assert.equal(buildPodcastExportFilename('Raft Consensus: Deep Dive!', 'md'), 'podcast-raft-consensus-deep-dive.md');
  assert.equal(buildPodcastExportFilename('Raft Consensus: Deep Dive!', 'json'), 'podcast-raft-consensus-deep-dive.json');
  assert.equal(buildPodcastExportFilename('!!!', 'md'), 'podcast-episode.md');

  const exportMeta = {
    videoId: 'RAFT12345',
    videoTitle: 'Raft Consensus Deep Dive',
    channel: 'Distributed Systems Lab',
    exportedAt: '2026-12-28T10:00:00.000Z'
  };
  const md = formatPodcastEpisodeMarkdown(sampleEpisode, exportMeta);
  assert.ok(md.startsWith('---\n'), 'Markdown export begins with YAML frontmatter');
  assert.ok(md.includes('format: podcast-script'), 'Frontmatter specifies podcast-script format');
  assert.ok(md.includes('video_id: "RAFT12345"'), 'Frontmatter preserves video_id');
  assert.ok(md.includes('## Hosts'), 'Includes hosts section');
  assert.ok(md.includes('## Script'), 'Includes script section');
  assert.ok(md.includes('([04:20](https://www.youtube.com/watch?v=RAFT12345&t=260s))'), 'Links timestamps deeply to YouTube');
  assert.ok(md.includes('> **3. You (Listener)** _(Voice Interruption)_'), 'Quotes listener voice questions as blockquote');

  const jsonStr = formatPodcastEpisodeJson(sampleEpisode, exportMeta);
  const parsedJson = JSON.parse(jsonStr);
  assert.equal(parsedJson.format, 'yt-feed-summariser-podcast');
  assert.equal(parsedJson.version, '2.13.0');
  assert.equal(parsedJson.videoId, 'RAFT12345');
  assert.equal(parsedJson.episode.turns.length, 4);

  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const source = fs.readFileSync(userscriptPath, 'utf8');
  for (const needle of [
    'yt-podcast-export-bar',
    'yt-podcast-export-btn',
    'yt-podcast-search-bar',
    'yt-podcast-search-input',
    'yt-podcast-speaker-filter',
    'yt-podcast-search-count',
    'prefers-reduced-motion',
    'filterPodcastEpisodeTurns',
    'formatPodcastEpisodeMarkdown',
    'formatPodcastEpisodeJson',
    'buildPodcastExportFilename',
    'nearestPodcastVoicePitchPreset',
    'refreshPodcastDialogueList',
    'exportPodcastScript'
  ]) {
    assert.ok(source.includes(needle), `Built userscript missing podcast export/search hook: ${needle}`);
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
  vm.runInContext(wrapAuthorizedUserscriptSource(source), ctx, { filename: 'youtube-feed-summariser.user.js' });
  const u = mockWindow.__yt_summariser_test;

  assert.equal(u.nearestPodcastVoicePitchPreset(0.94).pitch, nearestPodcastVoicePitchPreset(0.94).pitch);
  assert.equal(u.buildPodcastExportFilename('Raft Consensus: Deep Dive!', 'json'), 'podcast-raft-consensus-deep-dive.json');
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.filterPodcastEpisodeTurns(sampleEpisode.turns, { speaker: '__user__' }))),
    byUserQa
  );
  assert.equal(u.formatPodcastEpisodeMarkdown(sampleEpisode, exportMeta), md);
  assert.equal(u.formatPodcastEpisodeJson(sampleEpisode, exportMeta), jsonStr);

  const extracted = u.extractPodcastTopics(sampleEpisode.turns);
  assert.ok(extracted.length >= 1, 'Extracts deterministic topics from episode turns');
  const partitionFilter = u.filterPodcastEpisodeTurns(sampleEpisode.turns, { topic: 'partition' });
  assert.equal(partitionFilter.hasActiveFilter, true);
  assert.deepEqual(Array.from(partitionFilter.matches.map((m: any) => m.index)), [2, 3], 'Topic filter matches relevant turns and preserves indices');

  const reverseSorted = u.filterPodcastEpisodeTurns(sampleEpisode.turns, { sortBy: 'reverse' });
  assert.equal(reverseSorted.hasActiveFilter, false);
  assert.equal(reverseSorted.hasActiveSort, true);
  assert.deepEqual(Array.from(reverseSorted.matches.map((m: any) => m.index)), [3, 2, 1, 0]);

  const speakerSorted = u.filterPodcastEpisodeTurns(sampleEpisode.turns, { sortBy: 'speaker' });
  assert.equal(speakerSorted.sortBy, 'speaker');
  const speakerNamesSorted = Array.from(speakerSorted.matches.map((m: any) => m.turn.speaker)) as string[];
  assert.deepEqual(
    speakerNamesSorted,
    [...speakerNamesSorted].sort((a: string, b: string) => a.localeCompare(b))
  );

  const tsSorted = u.filterPodcastEpisodeTurns(sampleEpisode.turns, { sortBy: 'timestamp' });
  assert.equal(tsSorted.sortBy, 'timestamp');
  assert.equal(tsSorted.matches[tsSorted.matches.length - 1].turn.timestampSec, null, 'Turns without timestamps sort to end');

  const explicitTurns = [
    { id: 'e1', speaker: 'Sam', role: 'Analyst', voiceName: 'Puck', pitch: 1, text: 'Alpha note.', topic: 'Security', timestampSec: 120 },
    { id: 'e2', speaker: 'Alex', role: 'Host', voiceName: 'Kore', pitch: 1, text: 'Beta note.', topic: 'Architecture', timestampSec: 30 },
    { id: 'e3', speaker: 'Zoe', role: 'Skeptic', voiceName: 'Zephyr', pitch: 1, text: 'Gamma note.', topic: 'Architecture', timestampSec: 90 }
  ];
  const explicitTopics = u.extractPodcastTopics(explicitTurns);
  assert.equal(explicitTopics[0].topic, 'architecture');
  assert.equal(explicitTopics[0].count, 2);
  assert.deepEqual(
    Array.from(u.filterPodcastEpisodeTurns(explicitTurns, { topic: 'security' }).matches.map((m: any) => m.index)),
    [0]
  );
  assert.deepEqual(
    Array.from(u.filterPodcastEpisodeTurns(explicitTurns, { sortBy: 'topic' }).matches.map((m: any) => m.index)),
    [1, 2, 0]
  );

  for (const hook of [
    'yt-podcast-topic-filter',
    'yt-podcast-sort-select',
    'yt-podcast-topic-chips',
    'yt-podcast-topic-chip',
    'yt-podcast-filter-reset-btn',
    'yt-podcast-turn-topic',
    'extractPodcastTopics',
    'PODCAST_TURN_SORT_OPTIONS',
    'resetPodcastFilters'
  ]) {
    assert.ok(source.includes(hook), `Built userscript missing podcast topic/sort hook: ${hook}`);
  }
});

test('Simulator podcast filter bar and userscript styles expose topic filter and sort controls', () => {
  const root = process.cwd();
  const filterBarSrc = fs.readFileSync(path.join(root, 'src/components/podcast-studio/PodcastFilterBar.tsx'), 'utf8');
  const panelSrc = fs.readFileSync(path.join(root, 'src/components/PodcastStudioPanel.tsx'), 'utf8');
  const lightCss = fs.readFileSync(path.join(root, 'userscript/src/10c2a-styles-light-theme-palette.js'), 'utf8');

  assert.equal(filterBarSrc.includes('data-testid="podcast-topic-filter"'), true);
  assert.equal(filterBarSrc.includes('data-testid="podcast-sort-select"'), true);
  assert.equal(filterBarSrc.includes('data-testid="podcast-filter-reset"'), true);
  assert.equal(filterBarSrc.includes('yt-podcast-topic-chip'), true);
  assert.equal(panelSrc.includes('extractPodcastTopics'), true);
  assert.equal(lightCss.includes('.yt-podcast-topic-chip.active'), true);
  assert.equal(lightCss.includes('.yt-podcast-turn-topic'), true);
});
