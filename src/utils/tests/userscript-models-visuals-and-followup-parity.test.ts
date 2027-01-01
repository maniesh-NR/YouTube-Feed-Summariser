import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  MAX_FOLLOWUP_DRAFT_CHARS,
  applyAiMadePrefix,
  appendFollowUpTurnVersion,
  buildFactCheckModelCandidates,
  buildFollowUpModelCandidates,
  colorWheelPointToHex,
  computeFollowUpUsageMetrics,
  computeStoryboardFrameInfo,
  ensureFallbackVisualMarkers,
  estimateFollowUpPromptTokens,
  extractDescriptiveTitleFromTranscript,
  extractWatchMetadataFromPlayerData,
  findFollowUpThreadMatches,
  getVideoThumbnailFallbackUrl,
  hexToColorWheelPoint,
  isMeaningfulDescriptionForTitle,
  isSponsorOrPromoLine,
  isWatchHtmlTaggedAiGenerated,
  normalizeAccentColorHex,
  normalizeAutoFactCheckSetting,
  normalizeContinueAudioOnMinimize,
  normalizeGeneratedTextPrefs,
  normalizeUiFormattingPrefs,
  parseStoryboardSpecString,
  resolveAccentCssVars,
  resolveFollowUpModelBudgetTokens,
  resolveFollowUpSearchSummary,
  resolveFormattingCssVars,
  resolveSummaryWindowDisplayTitle,
  sampleTranscriptForOverview,
  sanitizeGeneratedAltTitle,
  sanitizeSpokenTurnText,
  shouldStopPlaybackOnMinimize,
  splitSummaryIntoPodcastSections,
  stepFollowUpMatchIndex,
  stepFollowUpTurnVersion,
  stripSponsorAndPromoFromText,
  tokenizeSummaryTextWithVisuals
} from '../userscript-helpers';
import { wrapAuthorizedUserscriptSource } from './vm-harness';

test('50. AUD-08 VM Parity: sponsor/promo stripping, UI/generated formatting CSS vars, and follow-up model ladder match userscript', () => {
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
      attachShadow: () => {
        const sr = makeMockEl('shadow-root');
        el.shadowRoot = sr;
        return sr;
      }
    };
    return el;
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
  const gmStore = new Map<string, any>();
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
  vm.createContext(context);
  vm.runInContext(wrapAuthorizedUserscriptSource(source), context, { filename: 'youtube-feed-summariser.user.js' });
  const u = mockWindow.__yt_summariser_test;

  const promoSample = 'This video is sponsored by NordVPN — use code SAVE20!\nSolid-state sodium battery separator cuts dendrite shorting.';
  assert.equal(u.isSponsorOrPromoLine('Check out my merch store and Patreon!'), isSponsorOrPromoLine('Check out my merch store and Patreon!'));
  assert.equal(u.stripSponsorAndPromoFromText(promoSample), stripSponsorAndPromoFromText(promoSample));
  assert.equal(
    u.extractDescriptiveTitleFromTranscript('[00:05] Sponsored by Brilliant.\n[00:45] Solid-state sodium battery separator cuts dendrite shorting.'),
    extractDescriptiveTitleFromTranscript('[00:05] Sponsored by Brilliant.\n[00:45] Solid-state sodium battery separator cuts dendrite shorting.')
  );
  assert.equal(
    u.isMeaningfulDescriptionForTitle('Support us on Patreon & merch at teespring.com/foo'),
    isMeaningfulDescriptionForTitle('Support us on Patreon & merch at teespring.com/foo')
  );

  const uiPref = { fontFamily: 'serif', fontSizePx: 16, density: 'relaxed' };
  const genPref = { fontFamily: 'mono', fontSizePx: 18, lineHeight: 1.8, paragraphSpacing: 'compact', richFormatting: false };
  assert.deepEqual(JSON.parse(JSON.stringify(u.normalizeUiFormattingPrefs(uiPref))), normalizeUiFormattingPrefs(uiPref));
  assert.deepEqual(JSON.parse(JSON.stringify(u.normalizeGeneratedTextPrefs(genPref))), normalizeGeneratedTextPrefs(genPref));
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveFormattingCssVars(uiPref, genPref).vars)),
    resolveFormattingCssVars(uiPref, genPref).vars
  );

  const fArgs = {
    selectedModel: 'gemini-3.8-flash',
    fallbackLadder: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemma-4-31b-it'],
    availableModels: ['gemini-3.5-flash-lite', 'gemma-4-31b-it']
  };
  assert.deepEqual(JSON.parse(JSON.stringify(u.buildFollowUpModelCandidates(fArgs))), buildFollowUpModelCandidates(fArgs));

  const usageSampleOpts = {
    draftText: 'Compare battery density vs sodium cycle stability [02:15].',
    summaryText: '## Takeaways\nSodium-ion cells drop raw cost by 28% with 3,000 cycles.',
    turns: [{ q: 'Initial question?', a: 'Initial answer covering separator thickness.' }],
    historyLimit: 6,
    modelId: 'gemini-3.5-flash-lite'
  };
  assert.equal(u.MAX_FOLLOWUP_DRAFT_CHARS, MAX_FOLLOWUP_DRAFT_CHARS);
  assert.equal(
    u.estimateFollowUpPromptTokens('日本語テスト mixed latency'),
    estimateFollowUpPromptTokens('日本語テスト mixed latency')
  );
  assert.equal(
    u.resolveFollowUpModelBudgetTokens('gemini-3.5-flash-lite'),
    resolveFollowUpModelBudgetTokens('gemini-3.5-flash-lite')
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.computeFollowUpUsageMetrics(usageSampleOpts))),
    computeFollowUpUsageMetrics(usageSampleOpts)
  );

  const threadSearchTurns = [
    { q: 'What is sodium separator thickness?', a: 'Around 18um separator limits sodium dendrite growth.' },
    { q: 'Check Sodium cycle life?', a: 'Reaches 3,000 cycles cleanly.' }
  ];
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.findFollowUpThreadMatches(threadSearchTurns, 'sodium'))),
    findFollowUpThreadMatches(threadSearchTurns, 'sodium')
  );
  assert.equal(u.stepFollowUpMatchIndex(0, 3, -1), stepFollowUpMatchIndex(0, 3, -1));
  assert.equal(u.stepFollowUpMatchIndex(2, 3, 1), stepFollowUpMatchIndex(2, 3, 1));
  assert.equal(u.resolveFollowUpSearchSummary(1, 3, 'sodium'), resolveFollowUpSearchSummary(1, 3, 'sodium'));
  assert.equal(u.resolveFollowUpSearchSummary(0, 0, 'missing'), resolveFollowUpSearchSummary(0, 0, 'missing'));

  const fcArgs = {
    explicitModel: 'gemma-4-26b-a4b-it',
    factModel: 'gemini-3.8-flash',
    primaryModel: 'YouTube Ask (Gemini in the page)',
    defaultModel: 'gemini-3.8-flash',
    factPreferred: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
    fallbackLadder: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemma-4-31b-it'],
    textModels: ['gemini-3.8-flash', 'gemma-4-31b-it'],
    availableModels: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemma-4-31b-it']
  };
  assert.deepEqual(JSON.parse(JSON.stringify(u.buildFactCheckModelCandidates(fcArgs))), buildFactCheckModelCandidates(fcArgs));

  const sbSpec = 'https://i.ytimg.com/sb/VID99/storyboard3_L$L/$N.jpg?sqp=1\\u0026rs=2|48#27#100#10#10#1000#default#abc|160#90#25#5#5#2000#M$M#xyz';
  const uSb = JSON.parse(JSON.stringify(u.parseStoryboardSpecString(sbSpec)));
  const hSb = parseStoryboardSpecString(sbSpec);
  assert.deepEqual(uSb, hSb);
  if (hSb) {
    assert.deepEqual(
      JSON.parse(JSON.stringify(u.computeStoryboardFrameInfo(uSb, 14))),
      computeStoryboardFrameInfo(hSb, 14)
    );
  }
  assert.equal(u.getVideoThumbnailFallbackUrl('VID99', 14, 120), getVideoThumbnailFallbackUrl('VID99', 14, 120));

  const markerSample = '## Overview\n- **[[FRAME 01:15 | Solid-state cell test]]**\nIntro paragraph [[IMG Ion transport diagram | Solid-state ion diffusion]] tail.';
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.tokenizeSummaryTextWithVisuals(markerSample))),
    tokenizeSummaryTextWithVisuals(markerSample)
  );
  const noMarkerSummary = '## TL;DR\nKey test at [00:45].\n### [02:30] Next step\nDetails follow.';
  assert.equal(u.ensureFallbackVisualMarkers(noMarkerSummary, 3), ensureFallbackVisualMarkers(noMarkerSummary, 3));

  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveSummaryWindowDisplayTitle({ mode: 'original', aiTitle: 'AI Breakdown', originalTitle: 'Orig Vid' }))),
    resolveSummaryWindowDisplayTitle({ mode: 'original', aiTitle: 'AI Breakdown', originalTitle: 'Orig Vid' })
  );
  assert.equal(u.normalizeAutoFactCheckSetting(undefined), normalizeAutoFactCheckSetting(undefined));
  assert.equal(u.normalizeAutoFactCheckSetting(false), normalizeAutoFactCheckSetting(false));

  const baseFu = { q: 'Old Q', a: 'Old A', model: 'gemini-3.8-flash' };
  const appendedFu = u.appendFollowUpTurnVersion(baseFu, { question: 'New Q', answer: 'New A', model: 'gemini-3.5-flash-lite', createdAt: 1000 });
  const steppedFu = u.stepFollowUpTurnVersion(appendedFu, -1);
  assert.deepEqual(
    JSON.parse(JSON.stringify(steppedFu)),
    stepFollowUpTurnVersion(
      appendFollowUpTurnVersion(baseFu, { question: 'New Q', answer: 'New A', model: 'gemini-3.5-flash-lite', createdAt: 1000 }),
      -1
    )
  );

  assert.equal(
    u.sanitizeSpokenTurnText('Alex here, welcome back to the breakdown.', ['Alex', 'Sam']),
    sanitizeSpokenTurnText('Alex here, welcome back to the breakdown.', ['Alex', 'Sam'])
  );
  const longSecText = Array.from({ length: 8 }, (_, idx) => `## Section ${idx + 1}\n- Detailed insight number ${idx + 1} covering memory latency and cache coherency tradeoffs across workloads [0${idx}:15].`).join('\n\n');
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.splitSummaryIntoPodcastSections(longSecText, 550))),
    splitSummaryIntoPodcastSections(longSecText, 550)
  );

  assert.equal(u.normalizeContinueAudioOnMinimize(undefined), normalizeContinueAudioOnMinimize(undefined));
  assert.equal(u.normalizeContinueAudioOnMinimize(false), normalizeContinueAudioOnMinimize(false));
  assert.equal(u.shouldStopPlaybackOnMinimize(true, false), shouldStopPlaybackOnMinimize(true, false));
  assert.equal(u.shouldStopPlaybackOnMinimize(false, false), shouldStopPlaybackOnMinimize(false, false));
  assert.equal(u.shouldStopPlaybackOnMinimize(true, true), shouldStopPlaybackOnMinimize(true, true));
  assert.equal(u.normalizeAccentColorHex('#a5b4fc'), normalizeAccentColorHex('#a5b4fc'));
  assert.equal(u.colorWheelPointToHex(0.7, -0.35), colorWheelPointToHex(0.7, -0.35));
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.hexToColorWheelPoint('#FDA4AF'))),
    hexToColorWheelPoint('#FDA4AF')
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveAccentCssVars('#FDA4AF', 'light'))),
    resolveAccentCssVars('#FDA4AF', 'light')
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveAccentCssVars('#FDA4AF', 'dark'))),
    resolveAccentCssVars('#FDA4AF', 'dark')
  );

  assert.equal(
    u.applyAiMadePrefix('[AI made] Procedural urban simulation', true),
    applyAiMadePrefix('[AI made] Procedural urban simulation', true)
  );
  assert.equal(
    u.sanitizeGeneratedAltTitle('"Title: [AI made] Urban fluid solver walkthrough"', '', { isAiGenerated: true }),
    sanitizeGeneratedAltTitle('"Title: [AI made] Urban fluid solver walkthrough"', '', { isAiGenerated: true })
  );
  const dialogueTranscriptParity = [
    '[00:00] Hey guys welcome back to the channel!',
    '[00:15] Today we measure 3nm RISC-V vector extensions under sparse matrix load.',
    '[03:20] The L2 mesh interconnect eliminates memory stalls across 64 cores.',
    '[06:40] Wait let me know in the comments below if you saw that glitch.',
    '[09:50] In conclusion, open-standard server silicon halves datacenter rack power.',
    '[11:10] Thanks for watching and see you next week!'
  ].join('\n');
  assert.equal(
    u.extractDescriptiveTitleFromTranscript(dialogueTranscriptParity),
    extractDescriptiveTitleFromTranscript(dialogueTranscriptParity)
  );
  assert.equal(
    u.sampleTranscriptForOverview('A '.repeat(6000) + '\n[05:00] Midpoint thermal graph.\n' + 'B '.repeat(6000) + '\n[18:00] Final efficiency conclusion.', 5000),
    sampleTranscriptForOverview('A '.repeat(6000) + '\n[05:00] Midpoint thermal graph.\n' + 'B '.repeat(6000) + '\n[18:00] Final efficiency conclusion.', 5000)
  );
  assert.equal(
    u.isWatchHtmlTaggedAiGenerated('{"containsSyntheticMedia":true}'),
    isWatchHtmlTaggedAiGenerated('{"containsSyntheticMedia":true}')
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.extractWatchMetadataFromPlayerData({ videoDetails: { title: 'Test', shortDescription: 'Desc' }, microformat: { playerMicroformatRenderer: { containsSyntheticMedia: true } } }))),
    extractWatchMetadataFromPlayerData({ videoDetails: { title: 'Test', shortDescription: 'Desc' }, microformat: { playerMicroformatRenderer: { containsSyntheticMedia: true } } })
  );
});
