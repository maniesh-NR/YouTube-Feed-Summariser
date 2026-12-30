import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  formatSecondsToTimestamp,
  cleanTextForSpeech,
  parseTranscriptCues,
  clampPitch,
  shouldShowHistoryTab,
  formatMathSymbolsInText,
  clampWindowBounds,
  computeDefaultWindowBounds,
  getAdaptiveWindowFlags,
  computeDecorrelatedJitterDelay,
  applyKeyboardWindowAdjustment,
  findTranscriptCueIndexForSeconds,
  normalizeChannelRuleKey,
  resolveAutoTitleDecision,
  normalizeSummaryPersona,
  resolveSummaryPersonaInstruction,
  resolveSummaryPersonaPromptSuffix,
  parseVideoChaptersFromDescription,
  buildLongVideoTranscriptChunks,
  buildChunkMapPrompt,
  buildChunkReducePrompt,
  formatSummaryExportMarkdown,
  normalizePodcastHostCount,
  buildDefaultPodcastHosts,
  parsePodcastScriptResponse,
  buildDeterministicPodcastEpisode,
  splicePodcastInteractionTurns,
  buildGeminiMultiSpeakerTtsBody,
  extractVideoIdFromCacheKey,
  countUniqueCachedVideoIds,
  shouldDeferBackgroundAltTitleFetch,
  decodeBasicEntities,
  extractCaptionTracksFromHtml,
  parseJson3TranscriptEvents,
  parseXmlTranscriptEvents,
  extractDescriptiveTitleFromTranscript,
  dedupeAdjacentTitleDuplicate,
  shouldTriggerFeedCardMenuPoll,
  buildAltTitleModelCandidates,
  extractWatchMetadataFromHtml,
  isMeaningfulDescriptionForTitle,
  extractGeminiNonThoughtText,
  normalizeAppThemeMode,
  resolveEffectiveAppTheme,
  isPageInFullscreen
} from '../userscript-helpers';
import { wrapAuthorizedUserscriptSource } from './vm-harness';

test('AUD-08: Zero-Drift Parity between youtube-feed-summariser.user.js and src/utils/userscript-helpers.ts', () => {
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const source = fs.readFileSync(userscriptPath, 'utf8');

  const makeMockEl = (tag: string): any => {
    const attrs: Record<string, string> = {};
    const children: any[] = [];
    const el: any = {
      tagName: String(tag || 'div').toUpperCase(),
      style: {},
      dataset: {},
      className: '',
      textContent: '',
      children,
      childNodes: children,
      isConnected: true,
      classList: {
        add: () => {},
        remove: () => {},
        contains: () => false,
        toggle: () => false
      },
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
      attachShadow: () => {
        const sr = makeMockEl('shadow-root');
        el.shadowRoot = sr;
        return sr;
      }
    };
    return el;
  };

  const docEl = makeMockEl('html');
  const headEl = makeMockEl('head');
  const bodyEl = makeMockEl('body');
  const gmStore = new Map<string, any>();

  const mockDocument: any = {
    readyState: 'complete',
    documentElement: docEl,
    head: headEl,
    body: bodyEl,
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
    localStorage: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {}
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    navigator: { userAgent: 'node-vm', clipboard: { writeText: async () => {} } },
    speechSynthesis: { getVoices: () => [], cancel: () => {} },
    document: mockDocument
  };

  const context: Record<string, any> = {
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
    GM_getValue: (k: string, d: any) => (gmStore.has(k) ? gmStore.get(k) : d),
    GM_setValue: (k: string, v: any) => { gmStore.set(k, v); },
    GM_deleteValue: (k: string) => { gmStore.delete(k); },
    GM_listValues: () => Array.from(gmStore.keys()),
    GM_addValueChangeListener: () => 1,
    GM_registerMenuCommand: () => 1,
    GM_addStyle: () => {},
    GM_setClipboard: () => {},
    GM_xmlhttpRequest: () => {}
  };
  mockWindow.window = mockWindow;

  vm.createContext(context);
  vm.runInContext(wrapAuthorizedUserscriptSource(source), context, { filename: 'youtube-feed-summariser.user.js' });
  const u = mockWindow.__yt_summariser_test;
  assert.ok(u, 'Userscript exposes window.__yt_summariser_test in VM execution');

  // 1. Formatters & math/speech cleaning parity
  assert.equal(u.formatSecondsToTimestamp(5), formatSecondsToTimestamp(5));
  assert.equal(u.formatSecondsToTimestamp(3665), formatSecondsToTimestamp(3665));
  assert.equal(u.clampPitch(0.2), clampPitch(0.2));
  assert.equal(u.clampPitch(2.9), clampPitch(2.9));

  const sampleMath = 'At 4,300m boiling drops from $100^\\circ\\text{C}$ to $87^\\circ\\text{C}$ ($0.30/kg).';
  assert.equal(u.formatMathSymbolsInText(sampleMath), formatMathSymbolsInText(sampleMath));
  assert.equal(u.cleanTextForSpeech(sampleMath), cleanTextForSpeech(sampleMath));

  // 2. Transcript cues & FEAT-01 cue search parity
  const sampleTx = '[00:00] Intro section.\n[01:15] Core thesis.\n[04:20] Benchmarks.';
  const uParsed = u.parseTranscriptCues(sampleTx);
  const hParsed = parseTranscriptCues(sampleTx);
  assert.equal(uParsed.fullSpokenText, hParsed.fullSpokenText);
  assert.equal(uParsed.cues.length, hParsed.cues.length);
  assert.equal(
    u.findTranscriptCueIndexForSeconds(JSON.parse(JSON.stringify(uParsed.cues)), 95),
    findTranscriptCueIndexForSeconds(hParsed.cues, 95)
  );

  // 3. FEAT-02 per-channel auto-title rule parity
  assert.equal(u.normalizeChannelRuleKey('  Tech   Frontier '), normalizeChannelRuleKey('  Tech   Frontier '));
  const decisionArgs = {
    altTitlesEnabled: true,
    isMusic: false,
    hasDeArrowTitle: true,
    channelName: 'Tech Frontier',
    channelRules: { 'tech frontier': 'force_ai' as const }
  };
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveAutoTitleDecision(decisionArgs))),
    resolveAutoTitleDecision(decisionArgs)
  );

  // 4. FEAT-03 summary persona parity
  for (const p of ['executive', 'technical', 'quiz', 'chronological', 'invalid'] as const) {
    assert.equal(u.normalizeSummaryPersona(p), normalizeSummaryPersona(p));
    assert.equal(u.resolveSummaryPersonaInstruction(p, 'fast'), resolveSummaryPersonaInstruction(p, 'fast'));
    assert.equal(u.resolveSummaryPersonaInstruction(p, 'deep'), resolveSummaryPersonaInstruction(p, 'deep'));
    assert.equal(u.resolveSummaryPersonaPromptSuffix(p), resolveSummaryPersonaPromptSuffix(p));
  }

  // 5. Window geometry & adaptive breakpoints parity
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.computeDefaultWindowBounds({ width: 1440, height: 900 }, 1))),
    computeDefaultWindowBounds({ width: 1440, height: 900 }, 1)
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.clampWindowBounds({ left: -20, top: 10, width: 520, height: 600 }, { width: 375, height: 812 }))),
    clampWindowBounds({ left: -20, top: 10, width: 520, height: 600 }, { width: 375, height: 812 })
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.getAdaptiveWindowFlags(460, 420))),
    getAdaptiveWindowFlags(460, 420)
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.applyKeyboardWindowAdjustment({ left: 200, top: 150, width: 640, height: 500 }, 'resize', 'n', 'ArrowUp', true, { width: 1440, height: 900 }))),
    applyKeyboardWindowAdjustment({ left: 200, top: 150, width: 640, height: 500 }, 'resize', 'n', 'ArrowUp', true, { width: 1440, height: 900 })
  );

  // 6. Jitter delay & history tab parity
  assert.equal(u.computeDecorrelatedJitterDelay(4000, 2000, 60000, 25000, 0), computeDecorrelatedJitterDelay(4000, 2000, 60000, 25000, 0));
  assert.equal(
    u.shouldShowHistoryTab({ visibility: 'with_tabs', cachedCount: 3, activeTabCount: 0 }),
    shouldShowHistoryTab({ visibility: 'with_tabs', cachedCount: 3, activeTabCount: 0 })
  );
  assert.equal(
    u.shouldShowHistoryTab({ visibility: 'always', cachedCount: 3, activeTabCount: 2, isFullscreen: true }),
    shouldShowHistoryTab({ visibility: 'always', cachedCount: 3, activeTabCount: 2, isFullscreen: true })
  );
  const parityFsDoc = {
    fullscreenElement: { tagName: 'DIV' },
    querySelector: () => null
  } as unknown as Document;
  assert.equal(u.isPageInFullscreen(parityFsDoc), isPageInFullscreen(parityFsDoc));
  const parityNormalDoc = {
    fullscreenElement: null,
    querySelector: () => null
  } as unknown as Document;
  assert.equal(u.isPageInFullscreen(parityNormalDoc), isPageInFullscreen(parityNormalDoc));

  // 7. FEAT-04 Chapter-aware chunking & FEAT-06 Markdown bundle export parity
  const parityChaptersDesc = '00:00 Intro\n14:20 Leader Election\n31:10 Safety Proofs\n48:05 ReadIndex';
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.parseVideoChaptersFromDescription(parityChaptersDesc, 3500))),
    parseVideoChaptersFromDescription(parityChaptersDesc, 3500)
  );
  const parityLongTx = '[00:00] Intro\n[14:20] Election\n[31:10] Safety\n[48:05] ReadIndex\n[56:00] Outro';
  const uPlan = JSON.parse(JSON.stringify(u.buildLongVideoTranscriptChunks(parityLongTx, { totalDurationSec: 3500 })));
  const hPlan = buildLongVideoTranscriptChunks(parityLongTx, { totalDurationSec: 3500 });
  assert.deepEqual(uPlan, hPlan);
  assert.equal(
    u.buildChunkMapPrompt('Consensus Lecture', uPlan.chunks[0], uPlan.chunks.length, 'technical'),
    buildChunkMapPrompt('Consensus Lecture', hPlan.chunks[0], hPlan.chunks.length, 'technical')
  );
  assert.equal(
    u.buildChunkReducePrompt('Consensus Lecture', [{ title: 'Intro', tsStr: '[00:00]', summary: 'S1' }], 'technical', 'deep'),
    buildChunkReducePrompt('Consensus Lecture', [{ title: 'Intro', tsStr: '[00:00]', summary: 'S1' }], 'technical', 'deep')
  );
  const mdPayload = {
    videoId: 'PARITY_MD',
    videoTitle: 'Raft Consensus',
    channel: 'Systems Lab',
    duration: '58:30',
    mode: 'summary',
    persona: 'technical',
    model: 'gemini-3.8-flash',
    text: '## TL;DR\nBoiling drops from $100^\\circ\\text{C}$ [14:20]. Cost is $0.30/kg.',
    chapters: hPlan.chapters,
    followUpQuestions: [{ question: 'Why ReadIndex?', answer: 'Linearizable reads [48:05].', model: 'gemma-4-31b-it' }],
    ratings: { main: { videoId: 'PARITY_MD', targetType: 'summary' as const, targetId: 'main', rating: 'up' as const, updatedAt: 1700000000000, note: 'Clear proof' }, followUps: {} },
    exportedAt: '2026-11-17T12:00:00.000Z'
  };
  assert.equal(u.formatSummaryExportMarkdown(mdPayload), formatSummaryExportMarkdown(mdPayload));

  // 8. FEAT-07 Interactive Multi-Host Podcast parity
  assert.equal(u.normalizePodcastHostCount(1), normalizePodcastHostCount(1));
  assert.equal(u.normalizePodcastHostCount(4), normalizePodcastHostCount(4));
  assert.equal(u.normalizePodcastHostCount(12), normalizePodcastHostCount(12));

  const uHosts = JSON.parse(JSON.stringify(u.buildDefaultPodcastHosts(3)));
  const hHosts = buildDefaultPodcastHosts(3);
  assert.deepEqual(uHosts, hHosts);

  const sampleScript = '```json\n{"title":"RISC-V Roundtable","turns":[{"speaker":"Alex","text":"Opening note [00:00]."},{"speaker":"Maya","text":"Critical caveat [02:15]."}]}\n```';
  const uParsedPod = JSON.parse(JSON.stringify(u.parsePodcastScriptResponse(sampleScript, uHosts)));
  const hParsedPod = parsePodcastScriptResponse(sampleScript, hHosts);
  assert.equal(uParsedPod.title, hParsedPod.title);
  assert.equal(uParsedPod.turns.length, hParsedPod.turns.length);
  assert.equal(uParsedPod.turns[0].speaker, hParsedPod.turns[0].speaker);
  assert.equal(uParsedPod.turns[1].timestampSec, hParsedPod.turns[1].timestampSec);

  const uEp = JSON.parse(JSON.stringify(u.buildDeterministicPodcastEpisode({ videoTitle: 'RISC-V Chip', summaryText: '## TL;DR\n- 128 cores with 2x efficiency [02:15].\n- Vector extensions accelerate FP8 [08:45].', hosts: uHosts })));
  const hEp = buildDeterministicPodcastEpisode({ videoTitle: 'RISC-V Chip', summaryText: '## TL;DR\n- 128 cores with 2x efficiency [02:15].\n- Vector extensions accelerate FP8 [08:45].', hosts: hHosts });
  assert.equal(uEp.title, hEp.title);
  assert.equal(uEp.hostCount, hEp.hostCount);
  assert.equal(uEp.turns.length, hEp.turns.length);
  assert.deepEqual(uEp.turns.map((t: any) => t.speaker), hEp.turns.map((t) => t.speaker));

  const uSplice = JSON.parse(JSON.stringify(u.splicePodcastInteractionTurns(uEp.turns, 1, { id: 'u1', speaker: 'You (Listener)', role: 'Text Question', voiceName: 'Kore', pitch: 1, text: 'Why 3nm?', isUser: true }, [{ id: 'r1', speaker: 'Alex', role: 'Lead Moderator', voiceName: 'Kore', pitch: 1.04, text: 'Lower leakage.', isResponse: true }])));
  const hSplice = splicePodcastInteractionTurns(hEp.turns, 1, { id: 'u1', speaker: 'You (Listener)', role: 'Text Question', voiceName: 'Kore', pitch: 1, text: 'Why 3nm?', isUser: true }, [{ id: 'r1', speaker: 'Alex', role: 'Lead Moderator', voiceName: 'Kore', pitch: 1.04, text: 'Lower leakage.', isResponse: true }]);
  assert.equal(uSplice.firstResponseIndex, hSplice.firstResponseIndex);
  assert.equal(uSplice.nextTurns.length, hSplice.nextTurns.length);

  assert.deepEqual(
    JSON.parse(JSON.stringify(u.buildGeminiMultiSpeakerTtsBody(hEp.turns.slice(0, 2), hHosts))),
    buildGeminiMultiSpeakerTtsBody(hEp.turns.slice(0, 2), hHosts)
  );

  // 9. Page-load performance helpers & manifest timing parity
  assert.match(source, /\/\/\s*@run-at\s+document-idle\b/, 'Userscript uses @run-at document-idle to avoid blocking HTML parsing');
  assert.ok(source.includes('function ensureFeedStylesInjected()'), 'Feed CSS injection is lazily deferred until needed');
  assert.ok(source.includes('IntersectionObserver'), 'Offscreen feed cards use IntersectionObserver viewport gating');
  assert.equal(u.extractVideoIdFromCacheKey('sum:technical:vid_123'), extractVideoIdFromCacheKey('sum:technical:vid_123'));
  const parityKeys = ['sum:vidA', 'sut:vidA', 'trn:technical:vidB', 'win:vidC', 'alt_titles_index'];
  const parityIdxKeys = ['trt:quiz:vidC'];
  assert.equal(u.countUniqueCachedVideoIds(parityKeys, parityIdxKeys), countUniqueCachedVideoIds(parityKeys, parityIdxKeys));
  for (const probe of [
    { isExplicitCall: true, pageLoadSettled: false, isIntersectingViewport: false },
    { hasCachedAltTitle: true, pageLoadSettled: false, isIntersectingViewport: false },
    { hasTranscriptInMemoryOrMock: true, pageLoadSettled: false, isIntersectingViewport: false },
    { pageLoadSettled: false, isIntersectingViewport: true },
    { pageLoadSettled: true, isIntersectingViewport: false },
    { pageLoadSettled: true, isIntersectingViewport: true }
  ]) {
    assert.deepEqual(
      JSON.parse(JSON.stringify(u.shouldDeferBackgroundAltTitleFetch(probe))),
      shouldDeferBackgroundAltTitleFetch(probe)
    );
  }

  // 10. Sidebar Watch Later immunity, captionTracks Route A fallback & duplicate title collapse parity
  assert.equal(u.decodeBasicEntities('AT&amp;T &quot;5G&quot; &lt;test&gt; &#39;ok&#39;'), decodeBasicEntities('AT&amp;T &quot;5G&quot; &lt;test&gt; &#39;ok&#39;'));
  const parityWatchHtml = '<script>var ytInitialPlayerResponse={"captions":{"playerCaptionsTracklistRenderer":{"captionTracks":[{"baseUrl":"https://www.youtube.com/api/timedtext?v=abc\\u0026lang=es","languageCode":"es","kind":"asr"},{"baseUrl":"https://www.youtube.com/api/timedtext?v=abc\\u0026lang=en","languageCode":"en"}]}}};</script>';
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.extractCaptionTracksFromHtml(parityWatchHtml))),
    extractCaptionTracksFromHtml(parityWatchHtml)
  );
  const parityJson3 = { events: [{ tStartMs: 1200, segs: [{ utf8: 'Hello ' }, { utf8: 'world' }] }] };
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.parseJson3TranscriptEvents(parityJson3))),
    parseJson3TranscriptEvents(parityJson3)
  );
  const parityXml = '<transcript><text start="2.5" dur="3.1">Solid-state &amp; sodium cells.</text></transcript>';
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.parseXmlTranscriptEvents(parityXml))),
    parseXmlTranscriptEvents(parityXml)
  );
  assert.equal(
    u.dedupeAdjacentTitleDuplicate('Quantum Entanglement Explained Quantum Entanglement Explained'),
    dedupeAdjacentTitleDuplicate('Quantum Entanglement Explained Quantum Entanglement Explained')
  );
  assert.equal(
    u.extractDescriptiveTitleFromTranscript('[00:05] First detailed insight about sodium electrolytes.'),
    extractDescriptiveTitleFromTranscript('[00:05] First detailed insight about sodium electrolytes.')
  );
  for (const probe of [
    { hitOwnControl: true, inGuideSidebar: false, isMenuButton: true, hasVideoId: true },
    { hitOwnControl: false, inGuideSidebar: true, isMenuButton: true, hasVideoId: true },
    { hitOwnControl: false, inGuideSidebar: false, isMenuButton: true, hasVideoId: true }
  ]) {
    assert.equal(u.shouldTriggerFeedCardMenuPoll(probe), shouldTriggerFeedCardMenuPoll(probe));
  }
  const parityLadderArgs = {
    factPreferred: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
    fallbackLadder: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3-flash-preview', 'gemma-4-31b-it'],
    textModels: ['gemini-3.8-flash', 'gemma-4-31b-it'],
    availableModels: ['gemini-3.1-flash-lite', 'gemini-3-flash-preview', 'gemini-flash-latest', 'gemini-3.5-transcribe']
  };
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.buildAltTitleModelCandidates(parityLadderArgs))),
    buildAltTitleModelCandidates(parityLadderArgs)
  );

  // 11. Watch metadata & Gemini non-thought response helper parity
  const sampleWatchHtml = `<html><head><meta name="description" content="Fallback meta summary text about superconducting magnets and fusion confinement"></head><script>ytcfg.set({"VISITOR_DATA":"Cgt123","INNERTUBE_API_KEY":"key123","INNERTUBE_CONTEXT_CLIENT_VERSION":"2.20260101.00.00"});var ytInitialPlayerResponse={"videoDetails":{"videoId":"V1","title":" Fusion  Test &amp; Demo ","author":"Science Lab","shortDescription":"Detailed explanation of high-temperature REBCO superconducting magnets in compact tokamaks.","keywords":["fusion","rebco"]}};</script></html>`;
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.extractWatchMetadataFromHtml(sampleWatchHtml))),
    extractWatchMetadataFromHtml(sampleWatchHtml)
  );
  assert.equal(
    u.isMeaningfulDescriptionForTitle('Detailed explanation of high-temperature REBCO superconducting magnets in compact tokamaks.'),
    isMeaningfulDescriptionForTitle('Detailed explanation of high-temperature REBCO superconducting magnets in compact tokamaks.')
  );
  const sampleParts = [{ thought: true, text: 'Internal thinking...' }, { text: 'Compact REBCO Tokamak Superconducting Magnet Design' }];
  assert.equal(
    u.extractGeminiNonThoughtText(sampleParts),
    extractGeminiNonThoughtText(sampleParts)
  );

  // 12. Material You App Theme Mode & Effective Theme Resolution Parity
  for (const mode of ['system', 'light', 'dark', 'LIGHT', 'invalid', undefined]) {
    assert.equal(u.normalizeAppThemeMode(mode), normalizeAppThemeMode(mode));
    assert.equal(u.resolveEffectiveAppTheme(mode, true), resolveEffectiveAppTheme(mode, true));
    assert.equal(u.resolveEffectiveAppTheme(mode, false), resolveEffectiveAppTheme(mode, false));
  }
});
