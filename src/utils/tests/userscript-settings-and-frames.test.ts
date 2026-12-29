import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import path from 'node:path';
import vm from 'node:vm';

import {
  resolveAutoTitleDecision,
  parseStoryboardSpecString,
  DECISION_COORDINATOR_MODEL,
  SETTINGS_EXPORT_FORMAT,
  SETTINGS_EXPORT_VERSION,
  normalizeExportedApiKeys,
  buildSettingsExportPayload,
  parseSettingsImportPayload,
  mergeImportedApiKeys,
  DEARROW_COMPARISON_CHOICES,
  normalizeTitleForComparison,
  isDeArrowTitleSameAsOriginal,
  buildDeArrowComparisonDecisionBody,
  parseDeArrowComparisonChoice,
  NO_BEST_FRAME_CHOICE,
  parseYouTubeHeatmapFromHtmlOrData,
  findMostReplayedHeatmapTimestamp,
  extractCandidateVideoFrames,
  buildBestFrameDecisionBody,
  parseBestFrameDecisionChoice,
  resolveRepresentativeVideoFrame
} from '../userscript-helpers';

import {
  wrapAuthorizedUserscriptSource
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

test('67. gemini-decision-1 DeArrow vs Original title comparison detects formatting-only copies, yields to distinct DeArrow titles, and preserves AUD-08 VM parity', () => {
  // Formatting-only copies (all caps, clickbait punctuation, emoji, casing, > markers)
  assert.equal(
    isDeArrowTitleSameAsOriginal(
      'WHY THIS AEROGEL INSULATION IS IMPOSSIBLE TO MELT!! 😱',
      'Why this aerogel insulation is impossible to melt'
    ),
    true
  );
  assert.equal(
    isDeArrowTitleSameAsOriginal(
      'TOP 10 LINUX DISTROS FOR 2026?!',
      '>Top 10 Linux Distros for 2026'
    ),
    true
  );
  // Genuinely distinct factual DeArrow replacement
  assert.equal(
    isDeArrowTitleSameAsOriginal(
      'THIS CHANGES EVERYTHING! Intel & AMD are FINISHED! 😱',
      'New RISC-V 128-Core Server Processor Announced'
    ),
    false
  );
  assert.equal(
    normalizeTitleForComparison('WHY THIS CHIP MATTERS!! 😱'),
    'why this chip matters'
  );

  // Decisions API body shape & sorted criteria keys
  const body = buildDeArrowComparisonDecisionBody(
    'WHY THIS AEROGEL INSULATION IS IMPOSSIBLE TO MELT!!',
    'Why this aerogel insulation is impossible to melt'
  );
  assert.equal(body.model, DECISION_COORDINATOR_MODEL);
  assert.deepEqual(body.questions.dearrow_comparison.choices, DEARROW_COMPARISON_CHOICES);
  const criteriaKeys = Object.keys(body.questions.dearrow_comparison.criteria);
  assert.deepEqual(criteriaKeys, [...criteriaKeys].sort());
  assert.equal(body.questions.dearrow_comparison.criteria.normalized_match, 'true');

  // Parse Decisions API choices + deterministic fallback
  assert.equal(
    parseDeArrowComparisonChoice(
      { answers: { dearrow_comparison: { choice: 'SAME_FORMATTED_COPY' } } },
      'Title A',
      'Title B'
    ),
    'SAME_FORMATTED_COPY'
  );
  assert.equal(
    parseDeArrowComparisonChoice(
      { answers: { dearrow_comparison: { choice: 'DISTINCT_DEARROW_TITLE' } } },
      'ORIG!',
      'Orig'
    ),
    'DISTINCT_DEARROW_TITLE'
  );
  assert.equal(
    parseDeArrowComparisonChoice({}, 'ORIG TITLE!!', 'Orig title'),
    'SAME_FORMATTED_COPY'
  );
  assert.equal(
    parseDeArrowComparisonChoice({}, 'CLICKBAIT!!', 'Actual factual explanation'),
    'DISTINCT_DEARROW_TITLE'
  );

  // resolveAutoTitleDecision: format-only copy triggers auto-AI on load, while manualOverride='dearrow' stays accessible
  const autoAiOnFormatCopy = resolveAutoTitleDecision({
    altTitlesEnabled: true,
    altTitleMode: 'on',
    hasDeArrowTitle: true,
    dearrowSameAsOriginal: true,
    channelName: 'Materials Breakdown'
  });
  assert.equal(autoAiOnFormatCopy.mode, 'ai');
  assert.equal(autoAiOnFormatCopy.shouldAutoFetchAi, true);

  const manualDearrowAccess = resolveAutoTitleDecision({
    altTitlesEnabled: true,
    altTitleMode: 'on',
    hasDeArrowTitle: true,
    dearrowSameAsOriginal: true,
    channelName: 'Materials Breakdown',
    manualOverride: 'dearrow'
  });
  assert.equal(manualDearrowAccess.mode, 'dearrow');
  assert.equal(manualDearrowAccess.shouldAutoFetchAi, false);

  const distinctDearrowYields = resolveAutoTitleDecision({
    altTitlesEnabled: true,
    altTitleMode: 'on',
    hasDeArrowTitle: true,
    dearrowSameAsOriginal: false,
    channelName: 'Tech Frontier'
  });
  assert.equal(distinctDearrowYields.mode, 'dearrow');
  assert.equal(distinctDearrowYields.shouldAutoFetchAi, false);

  // AUD-08 VM parity check with youtube-feed-summariser.user.js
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

  assert.equal(
    u.isDeArrowTitleSameAsOriginal(
      'WHY THIS AEROGEL INSULATION IS IMPOSSIBLE TO MELT!! 😱',
      'Why this aerogel insulation is impossible to melt'
    ),
    true
  );
  assert.equal(
    u.isDeArrowTitleSameAsOriginal(
      'THIS CHANGES EVERYTHING!',
      'New RISC-V 128-Core Server Processor Announced'
    ),
    false
  );
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(
        u.resolveAutoTitleDecision({
          altTitlesEnabled: true,
          altTitleMode: 'on',
          hasDeArrowTitle: true,
          dearrowSameAsOriginal: true,
          channelName: 'Materials Breakdown'
        })
      )
    ),
    autoAiOnFormatCopy
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.buildDeArrowComparisonDecisionBody('A!!', 'a'))),
    buildDeArrowComparisonDecisionBody('A!!', 'a')
  );
});

test('68. Representative video frame selection via gemini-decision-1 and YouTube heatmap most-replayed fallback preserves AUD-08 VM parity', () => {
  // 1. Parse heatmap markers from YouTube macroMarkersListEntity HTML snippet
  const mockHtml = `
    <script>
      var ytInitialData = {"frameworkUpdates":{"entityBatchUpdate":{"mutations":[{"payload":{"macroMarkersListEntity":{"markersList":{"markerType":"MARKER_TYPE_HEATMAP","markers":[{"startMillis":"0","durationMillis":"30000","intensityScoreNormalized":0.95},{"startMillis":"150000","durationMillis":"30000","intensityScoreNormalized":0.95},{"startMillis":"210000","durationMillis":"30000","intensityScoreNormalized":0.40}]}}}}]}}};
    </script>
  `;
  const parsedMarkers = parseYouTubeHeatmapFromHtmlOrData(mockHtml);
  assert.equal(parsedMarkers.length, 3);
  assert.equal(parsedMarkers[1].startMs, 150000);

  // Tie at 0:00 breaks toward real mid-video peak (150s = 02:30)
  const heatmapPeak = findMostReplayedHeatmapTimestamp(parsedMarkers, 240);
  assert.ok(heatmapPeak);
  assert.equal(heatmapPeak.seconds, 150);
  assert.equal(heatmapPeak.tsStr, '02:30');
  assert.equal(heatmapPeak.source, 'most_replayed');

  // 2. Extract candidate frames from summary markers + transcript cues
  const candidates = extractCandidateVideoFrames({
    summary: '## TL;DR\nSummary\n[[FRAME 01:15 | Thermal chamber test]]\n### [03:10] Cryogenic Bench\nDetails.',
    transcript: '[00:05] Intro welcome back subscribe\n[00:45] Solid-state ceramic electrolyte separator setup\n[02:30] Blowtorch peak thermal test at 1200C',
    durationSeconds: 240
  });
  assert.ok(candidates.length >= 3);
  const summaryCandidate = candidates.find((c) => c.kind === 'summary_frame');
  assert.ok(summaryCandidate);
  assert.equal(summaryCandidate.tsStr, '01:15');

  // 3. Build gemini-decision-1 thumbnail_frame request body with sorted criteria keys + NO_BEST_FRAME choice
  const sbConfig = parseStoryboardSpecString(
    'https://i.ytimg.com/sb/$L/$N.jpg|48#27#100#10#10#1000#M$M#sigh1|80#45#100#10#10#1000#M$M#sigh2'
  );
  const decisionBody = buildBestFrameDecisionBody({
    videoTitle: 'INSANE AEROGEL TEST!!',
    aiTitle: 'Silica aerogel thermal insulation test',
    candidates,
    heatmapPeak,
    durationSeconds: 240,
    hasStoryboard: Boolean(sbConfig)
  });
  assert.equal(decisionBody.model, DECISION_COORDINATOR_MODEL);
  assert.ok(decisionBody.questions.thumbnail_frame.choices.includes(NO_BEST_FRAME_CHOICE));
  const critKeys = Object.keys(decisionBody.questions.thumbnail_frame.criteria);
  assert.deepEqual(critKeys, [...critKeys].sort());

  // 4. Direct parseBestFrameDecisionChoice + resolveRepresentativeVideoFrame standout frame
  const directById = parseBestFrameDecisionChoice({ answers: { thumbnail_frame: { choice: summaryCandidate.id } } }, candidates);
  assert.equal(directById.isNoBestFrame, false);
  assert.equal(directById.candidate?.id, summaryCandidate.id);

  const directByTs = parseBestFrameDecisionChoice({ answers: { thumbnail_frame: { choice: summaryCandidate.tsStr } } }, candidates);
  assert.equal(directByTs.isNoBestFrame, false);
  assert.equal(directByTs.candidate?.tsStr, summaryCandidate.tsStr);

  const directNoBest = parseBestFrameDecisionChoice({ answers: { thumbnail_frame: { choice: NO_BEST_FRAME_CHOICE } } }, candidates);
  assert.equal(directNoBest.isNoBestFrame, true);
  assert.equal(directNoBest.candidate, null);

  const pickedFrame = resolveRepresentativeVideoFrame({
    videoId: 'vidFrame1',
    aiTitle: 'Silica aerogel thermal insulation test',
    decisionResult: { answers: { thumbnail_frame: { choice: summaryCandidate.id } } },
    candidates,
    heatmapMarkers: parsedMarkers,
    durationSeconds: 240,
    storyboardConfig: sbConfig
  });
  assert.equal(pickedFrame.source, 'decision_model');
  assert.equal(pickedFrame.tsStr, '01:15');
  assert.ok(pickedFrame.storyboardFrame?.url?.includes('sigh'));

  // 5. gemini-decision-1 returns NO_BEST_FRAME -> falls back to YouTube "most replayed" heatmap peak (02:30)
  const fallbackMostReplayed = resolveRepresentativeVideoFrame({
    videoId: 'vidFrame2',
    aiTitle: 'Uniform lecture commentary',
    decisionResult: { answers: { thumbnail_frame: { choice: NO_BEST_FRAME_CHOICE } } },
    candidates,
    heatmapMarkers: parsedMarkers,
    durationSeconds: 240,
    storyboardConfig: sbConfig
  });
  assert.equal(fallbackMostReplayed.source, 'most_replayed');
  assert.equal(fallbackMostReplayed.seconds, 150);
  assert.equal(fallbackMostReplayed.tsStr, '02:30');
  assert.ok(fallbackMostReplayed.reason.toLowerCase().includes('most replayed'));

  // 6. Decision coordinator unavailable (null decisionResult) with NO heatmap -> candidate_fallback
  const noHeatmapFallback = resolveRepresentativeVideoFrame({
    videoId: 'vidFrame3',
    aiTitle: 'No heatmap video',
    decisionResult: null,
    candidates,
    heatmapMarkers: [],
    durationSeconds: 240,
    storyboardConfig: sbConfig
  });
  assert.equal(noHeatmapFallback.source, 'candidate_fallback');

  // 7. AUD-08 VM Parity check against youtube-feed-summariser.user.js
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const source = fs.readFileSync(userscriptPath, 'utf8');
  const makeStub = (tag = 'div'): any => ({
    tagName: tag.toUpperCase(),
    style: { setProperty: () => {}, removeProperty: () => {} },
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

  const uMarkers = JSON.parse(JSON.stringify(u.parseYouTubeHeatmapFromHtmlOrData(mockHtml)));
  assert.deepEqual(uMarkers, parsedMarkers);

  const uPeak = JSON.parse(JSON.stringify(u.findMostReplayedHeatmapTimestamp(parsedMarkers, 240)));
  assert.deepEqual(uPeak, heatmapPeak);

  const uCandidates = JSON.parse(
    JSON.stringify(
      u.extractCandidateVideoFrames({
        summary: '## TL;DR\nSummary\n[[FRAME 01:15 | Thermal chamber test]]\n### [03:10] Cryogenic Bench\nDetails.',
        transcript: '[00:05] Intro welcome back subscribe\n[00:45] Solid-state ceramic electrolyte separator setup\n[02:30] Blowtorch peak thermal test at 1200C',
        durationSeconds: 240
      })
    )
  );
  assert.deepEqual(uCandidates, candidates);

  const uResolved = JSON.parse(
    JSON.stringify(
      u.resolveRepresentativeVideoFrame({
        videoId: 'vidFrame2',
        aiTitle: 'Uniform lecture commentary',
        decisionResult: { answers: { thumbnail_frame: { choice: NO_BEST_FRAME_CHOICE } } },
        candidates,
        heatmapMarkers: parsedMarkers,
        durationSeconds: 240,
        storyboardConfig: sbConfig
      })
    )
  );
  assert.deepEqual(uResolved, fallbackMostReplayed);
});
