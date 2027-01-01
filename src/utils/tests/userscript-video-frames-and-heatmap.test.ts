import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

import {
  parseStoryboardSpecString,
  DECISION_COORDINATOR_MODEL,
  NO_BEST_FRAME_CHOICE,
  parseYouTubeHeatmapFromHtmlOrData,
  findMostReplayedHeatmapTimestamp,
  extractCandidateVideoFrames,
  buildBestFrameDecisionBody,
  parseBestFrameDecisionChoice,
  resolveRepresentativeVideoFrame
} from '../userscript-helpers';

import {
  runUserscriptVmInContext
} from './vm-harness';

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
  runUserscriptVmInContext(ctx);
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
