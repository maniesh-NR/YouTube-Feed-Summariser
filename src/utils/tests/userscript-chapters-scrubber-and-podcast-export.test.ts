import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {
  parseVideoChaptersFromDescription,
  buildDefaultPodcastHosts,
  resolveActiveChapterIndex,
  stepChapterIndex,
  computeChapterScrubberSegments,
  normalizeChapterJumpLabel,
  normalizePodcastWaveformPreset,
  PODCAST_WAVEFORM_PRESETS,
  PODCAST_WAVEFORM_PRESET_LIST,
  PODCAST_HOST_ROLE_PRESETS,
  PODCAST_VOICE_PITCH_PRESETS,
  renderMultiSpeakerWaveformPresetCanvas,
  nearestPodcastVoicePitchPreset,
  filterPodcastEpisodeTurns,
  buildPodcastExportFilename,
  formatPodcastEpisodeMarkdown,
  formatPodcastEpisodeJson
} from '../userscript-helpers';
import {
  wrapAuthorizedUserscriptSource
} from './vm-harness';

test('56. Chapter scrubber helpers, step cycling, section-jump normalization & userscript parity hold', () => {
  const chapters = parseVideoChaptersFromDescription(
    '00:15 Qubit Fundamentals\n04:20 Decoherence & Gates\n09:45 Error Correction',
    840
  );
  assert.equal(chapters.length, 3);

  // resolveActiveChapterIndex edge cases
  assert.equal(resolveActiveChapterIndex(chapters, null), -1);
  assert.equal(resolveActiveChapterIndex(chapters, -5), -1);
  assert.equal(resolveActiveChapterIndex(chapters, 10), -1, 'Before first chapter start returns -1');
  assert.equal(resolveActiveChapterIndex(chapters, 15), 0);
  assert.equal(resolveActiveChapterIndex(chapters, 300), 1);
  assert.equal(resolveActiveChapterIndex(chapters, 700), 2);

  // stepChapterIndex wrapping & unset starting point
  assert.equal(stepChapterIndex([], 0, 1), -1);
  assert.equal(stepChapterIndex(chapters, -1, 1), 0);
  assert.equal(stepChapterIndex(chapters, -1, -1), 2);
  assert.equal(stepChapterIndex(chapters, 0, -1), 2);
  assert.equal(stepChapterIndex(chapters, 2, 1), 0);
  assert.equal(stepChapterIndex(chapters, 1, 0), 1);

  // computeChapterScrubberSegments proportions, flags & labels
  const emptyState = computeChapterScrubberSegments([], 0, null);
  assert.equal(emptyState.segments.length, 0);
  assert.equal(emptyState.activeIndex, -1);

  const scrubber = computeChapterScrubberSegments(chapters, 840, 300);
  assert.equal(scrubber.totalDurationSec, 840);
  assert.equal(scrubber.activeIndex, 1);
  assert.equal(scrubber.segments.length, 3);
  assert.equal(scrubber.segments[0].isPast, true);
  assert.equal(scrubber.segments[0].isActive, false);
  assert.equal(scrubber.segments[1].isActive, true);
  assert.equal(scrubber.segments[1].isPast, false);
  assert.equal(scrubber.segments[2].isPast, false);
  assert.equal(scrubber.segments[0].cleanTs, '00:15');
  assert.ok(scrubber.segments[1].widthPct > 0 && scrubber.progressPct > 30);
  assert.equal(normalizeChapterJumpLabel('### [04:20] Decoherence & Gates!'), 'decoherence gates');

  // Verify Userscript VM parity & built bundle integration
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const source = fs.readFileSync(userscriptPath, 'utf8');
  for (const needle of [
    'yt-chapter-scrubber',
    'yt-chapter-scrubber-seg',
    'yt-chapter-prev-btn',
    'yt-chapter-next-btn',
    'yt-section-jump-target',
    'data-chapter-sec',
    'data-seek-sec',
    'jumpToChapter('
  ]) {
    assert.ok(source.includes(needle), `Built userscript missing chapter scrubber hook: ${needle}`);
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

  assert.equal(u.resolveActiveChapterIndex(chapters, 300), resolveActiveChapterIndex(chapters, 300));
  assert.equal(u.stepChapterIndex(chapters, 0, -1), stepChapterIndex(chapters, 0, -1));
  assert.equal(u.normalizeChapterJumpLabel('### [04:20] Decoherence & Gates!'), normalizeChapterJumpLabel('### [04:20] Decoherence & Gates!'));
  const vmScrubber = JSON.parse(JSON.stringify(u.computeChapterScrubberSegments(chapters, 840, 300)));
  assert.deepEqual(vmScrubber, scrubber);
});

test('57. Podcast speaker voice pitch, roles, waveform presets & multi-speaker visualizer canvas parity hold', () => {
  // 1. Preset normalizer & presets list
  assert.equal(normalizePodcastWaveformPreset('bars'), 'bars');
  assert.equal(normalizePodcastWaveformPreset('symmetric'), 'symmetric');
  assert.equal(normalizePodcastWaveformPreset('smooth'), 'smooth');
  assert.equal(normalizePodcastWaveformPreset('minimal'), 'minimal');
  assert.equal(normalizePodcastWaveformPreset('unknown_preset' as any), 'bars');
  assert.equal(normalizePodcastWaveformPreset(null as any), 'bars');

  assert.equal(PODCAST_WAVEFORM_PRESET_LIST.length, 4);
  const presetIds = PODCAST_WAVEFORM_PRESET_LIST.map((p) => p.id);
  assert.deepEqual(presetIds, ['bars', 'symmetric', 'smooth', 'minimal']);
  assert.equal(Object.keys(PODCAST_WAVEFORM_PRESETS).length, 4);

  assert.ok(PODCAST_HOST_ROLE_PRESETS.length >= 6);
  assert.ok(PODCAST_HOST_ROLE_PRESETS.includes('Lead Moderator'));
  assert.ok(PODCAST_HOST_ROLE_PRESETS.includes('Deep-Dive Analyst'));

  assert.ok(PODCAST_VOICE_PITCH_PRESETS.length >= 4);
  assert.ok(PODCAST_VOICE_PITCH_PRESETS.some((p) => p.pitch === 1.0));

  // 2. Custom host pitch and role preservation in buildDefaultPodcastHosts
  const hosts = buildDefaultPodcastHosts(3, [
    { name: 'Alex', voiceName: 'Zephyr', pitch: 0.85, role: 'Fact Checker' },
    { name: 'Maya', voiceName: 'Kore', pitch: 1.15, role: 'Deep Analyst' }
  ]);
  assert.equal(hosts[0].pitch, 0.85);
  assert.equal(hosts[0].role, 'Fact Checker');
  assert.equal(hosts[1].pitch, 1.15);
  assert.equal(hosts[1].role, 'Deep Analyst');
  assert.equal(hosts[2].pitch, 1.12); // Default for 3rd host (Maya)

  // 3. Canvas rendering across all 4 presets without error
  const recordedDrawCalls: string[] = [];
  const mockCtx: any = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'round',
    createLinearGradient: () => ({ addColorStop: () => {} }),
    clearRect: () => { recordedDrawCalls.push('clearRect'); },
    beginPath: () => { recordedDrawCalls.push('beginPath'); },
    closePath: () => { recordedDrawCalls.push('closePath'); },
    moveTo: (x: number, y: number) => { recordedDrawCalls.push(`moveTo:${x},${y}`); },
    lineTo: (x: number, y: number) => { recordedDrawCalls.push(`lineTo:${x},${y}`); },
    rect: (x: number, y: number, w: number, h: number) => { recordedDrawCalls.push(`rect:${w}x${h}`); },
    roundRect: (x: number, y: number, w: number, h: number) => { recordedDrawCalls.push(`roundRect:${w}x${h}`); },
    stroke: () => { recordedDrawCalls.push('stroke'); },
    fill: () => { recordedDrawCalls.push('fill'); },
    arc: () => { recordedDrawCalls.push('arc'); }
  };

  for (const preset of ['bars', 'symmetric', 'smooth', 'minimal'] as const) {
    const drawsBefore = recordedDrawCalls.length;
    renderMultiSpeakerWaveformPresetCanvas({
      ctx: mockCtx,
      width: 240,
      height: 32,
      preset,
      amplitudes: [0.2, 0.5, 0.85, 0.4, 0.7, 0.3],
      isSpeaking: true,
      isPlaying: true,
      baseColor: '#38bdf8',
      idleColor: 'rgba(148, 163, 184, 0.22)'
    });
    assert.ok(recordedDrawCalls.length > drawsBefore, `Preset ${preset} rendered drawing calls`);
  }

  // Idle mode draws flat indicator bars
  const idleBefore = recordedDrawCalls.length;
  renderMultiSpeakerWaveformPresetCanvas({
    ctx: mockCtx,
    width: 240,
    height: 32,
    preset: 'bars',
    amplitudes: [0.2, 0.5, 0.8],
    isSpeaking: false,
    isPlaying: false
  });
  assert.ok(recordedDrawCalls.length > idleBefore, 'Idle state rendered flat bars');

  // 4. Userscript bundle includes podcast waveform presets, pitch controls & safe iteration
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const source = fs.readFileSync(userscriptPath, 'utf8');
  assert.ok(source.includes('yt-podcast-waveform-studio'), 'Built userscript includes waveform studio container');
  assert.ok(source.includes('yt-podcast-preset-btn'), 'Built userscript includes preset buttons');
  assert.ok(source.includes('yt-podcast-host-pitch-select'), 'Built userscript includes host pitch selector');
  assert.ok(source.includes('yt-podcast-host-preview-btn'), 'Built userscript includes voice preview button');
  assert.ok(source.includes('PODCAST_WAVEFORM_PRESET_LIST'), 'Built userscript includes PODCAST_WAVEFORM_PRESET_LIST');
  assert.ok(source.includes('renderMultiSpeakerWaveformPresetCanvas'), 'Built userscript includes waveform preset canvas renderer');
  assert.ok(!source.includes('(PODCAST_WAVEFORM_PRESETS || []).forEach'), 'Userscript does not call .forEach on PODCAST_WAVEFORM_PRESETS record');
});

test('58. Podcast script export, dialogue turn search/filter, nearest pitch preset & userscript VM parity hold', () => {
  // 1. nearestPodcastVoicePitchPreset snapping
  assert.equal(nearestPodcastVoicePitchPreset(0.94).pitch, 0.88);
  assert.equal(nearestPodcastVoicePitchPreset(0.95).pitch, 1.0);
  assert.equal(nearestPodcastVoicePitchPreset(1.12).pitch, 1.08);
  assert.equal(nearestPodcastVoicePitchPreset(1.4).pitch, 1.18);
  assert.equal(nearestPodcastVoicePitchPreset(Number.NaN).pitch, 1.0);

  // 2. Build sample episode with listener Q&A and timestamps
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

  // 3. filterPodcastEpisodeTurns preserves original index across queries & speaker filters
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

  // 4. Export filename sanitization
  assert.equal(buildPodcastExportFilename('Raft Consensus: Deep Dive!', 'md'), 'podcast-raft-consensus-deep-dive.md');
  assert.equal(buildPodcastExportFilename('Raft Consensus: Deep Dive!', 'json'), 'podcast-raft-consensus-deep-dive.json');
  assert.equal(buildPodcastExportFilename('!!!', 'md'), 'podcast-episode.md');

  // 5. Markdown & JSON formatting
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

  // 6. Verify built userscript bundle & VM parity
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
});


