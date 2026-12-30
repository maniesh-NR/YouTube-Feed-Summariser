import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {
  isRelevantMutationSignal,
  FREE_TEXT_MODELS,
  FREE_FACT_CHECK_MODELS,
  FREE_TRANSCRIBE_MODELS,
  FREE_IMAGE_MODELS,
  IMAGE_MODEL_DISPLAY_NAMES,
  FREE_TTS_MODELS,
  FREE_TRANSLATE_MODELS,
  FREE_LIVE_MODELS,
  DECISION_COORDINATOR_MODEL,
  TRANSLATE_TARGET_LANGUAGES,
  classifyGeminiApiError,
  parsePcmSampleRate,
  ensurePlayableWavBase64,
  extractAudioPartFromGeminiResponse,
  buildTtsRequestBody,
  rankBrowserSpeechVoices,
  normalizeCustomVoiceProfiles,
  deleteFollowUpTurnAtIndex,
  clearFollowUpTurns,
  buildTranslatePrompt,
  buildTranslatedTranscriptPrompt,
  buildLiveTranslateSetupPayload,
  buildLiveFollowUpSetupPayload,
  buildDecisionRequestBody,
  parseDecisionChoice,
  cleanDeArrowEmojis,
  cleanDeArrowUnformattedTitle,
  cleanDeArrowPunctuation,
  formatDeArrowTitle,
  classifyDeArrowDomState
} from '../userscript-helpers';
import {
  wrapAuthorizedUserscriptSource
} from './vm-harness';

test('60. Canonical free model lists exclude paid models, classify errors accurately, wrap raw PCM to RIFF/WAVE WAV, rank voices, and build Translate/Live/Decision payloads + AUD-08 parity', () => {
  // 1. Canonical free model lists & paid-model purge check
  const removedPaid = [
    'gemini-4-argon',
    'gemini-3.1-pro-preview',
    'gemini-3.7-flash',
    'gemini-3.6-flash',
    'gemini-3.5-flash',
    'gemini-3-pro-image',
    'gemini-nano-banana-2.1',
    'gemini-3.1-flash-image',
    'gemini-3.8-flash-lite-tts'
  ];
  const allFree = [
    ...FREE_TEXT_MODELS,
    ...FREE_FACT_CHECK_MODELS,
    ...FREE_TRANSCRIBE_MODELS,
    ...FREE_IMAGE_MODELS,
    ...FREE_TTS_MODELS,
    ...FREE_TRANSLATE_MODELS,
    ...FREE_LIVE_MODELS
  ];
  for (const paid of removedPaid) {
    assert.equal(allFree.includes(paid as any), false, `Paid/removed model "${paid}" must not appear in free model constants`);
  }
  assert.deepEqual([...FREE_IMAGE_MODELS], ['gemini-3.1-flash-lite-image']);
  assert.equal(IMAGE_MODEL_DISPLAY_NAMES['gemini-3.1-flash-lite-image'], 'Nano Banana 2 Lite');
  assert.deepEqual([...FREE_TRANSCRIBE_MODELS], [
    'gemini-3.5-transcribe',
    'gemini-3.5-transcribe-live',
    'gemini-3.5-live-translate-preview'
  ]);
  assert.deepEqual([...FREE_TTS_MODELS], [
    'gemini-3.8-flash-tts',
    'gemini-3.8-flash-tts-preview',
    'gemini-2.5-flash-preview-tts',
    'gemini-2.5-pro-preview-tts'
  ]);
  assert.deepEqual([...FREE_LIVE_MODELS], ['gemini-3.8-live', 'gemini-3.8-live-extended-thinking']);
  assert.equal(DECISION_COORDINATOR_MODEL, 'gemini-decision-1');
  assert.ok(TRANSLATE_TARGET_LANGUAGES.includes('Spanish') && TRANSLATE_TARGET_LANGUAGES.includes('Japanese'));

  // 2. Smart Gemini error classification prevents false "quota used up" lockdowns
  const transient429 = classifyGeminiApiError(429, 'Rate limit reached: requests per minute exceeded', );
  assert.equal(transient429.kind, 'RATE_LIMIT');
  assert.ok(/rate limit/i.test(transient429.userFriendlyMessage));

  const groundingToolErr = classifyGeminiApiError(429, 'SearchGroundingToolQuota exceeded for google_search');
  assert.equal(groundingToolErr.kind, 'TOOL_LIMIT');
  assert.equal(groundingToolErr.shouldDropTools, true);
  assert.equal(groundingToolErr.shouldCooldownModel, false);

  const videoHoursErr = classifyGeminiApiError(429, 'YouTubeVideoInputHoursQuota daily 8 hour video input limit reached');
  assert.equal(videoHoursErr.kind, 'VIDEO_LIMIT');
  assert.equal(videoHoursErr.shouldDropFileData, true);
  assert.equal(videoHoursErr.shouldCooldownModel, false);

  const speechMetaErr = classifyGeminiApiError(400, 'Invalid argument: Unknown name "speechMetadata" at contents[0]');
  assert.equal(speechMetaErr.kind, 'UNSUPPORTED_FEATURE');
  assert.equal(speechMetaErr.shouldCooldownModel, false);

  const hardDailyErr = classifyGeminiApiError({
    status: 429,
    message: 'Insufficient quota: daily limit exceeded',
    retryMs: 3600000
  });
  assert.equal(hardDailyErr.kind, 'QUOTA_EXHAUSTED');
  assert.equal(hardDailyErr.shouldCooldownModel, true);

  // 3. Raw PCM to WAV 44-byte RIFF/WAVE header conversion & TTS request body builder
  assert.equal(parsePcmSampleRate('audio/L16;codec=pcm;rate=24000'), 24000);
  assert.equal(parsePcmSampleRate('audio/pcm;rate=16000'), 16000);
  const rawPcmBytes = new Uint8Array([0x00, 0x00, 0x10, 0x00, 0x20, 0x00, 0x30, 0x00]);
  const rawPcmB64 = Buffer.from(rawPcmBytes).toString('base64');
  const wrapped = ensurePlayableWavBase64(rawPcmB64, 'audio/L16;codec=pcm;rate=24000');
  assert.equal(wrapped.mimeType, 'audio/wav');
  assert.ok(wrapped.base64.startsWith('UklGR'), 'Headerless L16 PCM receives RIFF/WAVE header');
  const wavBuf = Buffer.from(wrapped.base64, 'base64');
  assert.equal(wavBuf.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(wavBuf.subarray(8, 12).toString('ascii'), 'WAVE');
  assert.equal(wavBuf.readUInt32LE(24), 24000);
  assert.equal(wavBuf.readUInt32LE(40), rawPcmBytes.length);

  const extractedAudio = extractAudioPartFromGeminiResponse({
    candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: rawPcmB64 } }] } }]
  });
  assert.deepEqual(extractedAudio, { data: rawPcmB64, mimeType: 'audio/L16;codec=pcm;rate=24000' });

  const ttsBody38 = buildTtsRequestBody('gemini-3.8-flash-tts', 'Hello world', { voiceName: 'Zephyr', stylePrompt: 'Warm documentary' });
  assert.equal(ttsBody38.contents[0].parts[0].speechMetadata.style, 'Warm documentary');
  const ttsBody25 = buildTtsRequestBody('gemini-2.5-flash-preview-tts', 'Hello world', { voiceName: 'Kore', stylePrompt: 'Calm analyst' });
  assert.equal(ttsBody25.contents[0].parts[0].speechMetadata, undefined);
  assert.ok(ttsBody25.contents[0].parts[0].text.includes('[Voice direction: Calm analyst]'));

  // 4. Browser voice ranking demotes robotic Microsoft Desktop voices below Natural/Google voices
  const ranked = rankBrowserSpeechVoices([
    { name: 'Microsoft David Desktop - English (United States)', lang: 'en-US', localService: true },
    { name: 'Google US English', lang: 'en-US', localService: false },
    { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US', localService: false }
  ]);
  assert.ok(ranked[0].name.includes('Natural'));
  assert.ok(ranked[ranked.length - 1].name.includes('Microsoft David Desktop'));

  const profiles = normalizeCustomVoiceProfiles([
    { name: 'Tech Brianna', baseVoiceName: 'Zephyr', stylePrompt: 'Crisp studio narrator' },
    { name: 'Invalid', baseVoiceName: 'Kore', stylePrompt: '' }
  ]);
  assert.equal(profiles.length, 1);
  assert.equal(profiles[0].id, 'design:tech-brianna');

  // 5. Follow-up deletion & clearing + Translate / Live / Decision builders
  const twoTurns = [
    { q: 'Q1', a: 'A1', model: 'gemini-3.8-flash' },
    { q: 'Q2', a: 'A2', model: 'gemini-3.5-flash-lite' }
  ];
  const afterSingleDel = deleteFollowUpTurnAtIndex(twoTurns, 0);
  assert.equal(afterSingleDel.length, 1);
  assert.equal(afterSingleDel[0].q, 'Q2');
  assert.deepEqual(clearFollowUpTurns(), []);

  const txPrompt = buildTranslatedTranscriptPrompt('[00:05] Hello world.', 'Spanish');
  assert.ok(txPrompt.includes('Spanish') && txPrompt.includes('TRANSCRIPT TO TRANSLATE:'));
  const trPrompt = buildTranslatePrompt('## TL;DR\nSodium battery [[FRAME 00:15 | cell]]', 'Japanese');
  assert.ok(trPrompt.includes('Japanese') && trPrompt.includes('TEXT TO TRANSLATE:'));

  const liveTrSetup = buildLiveTranslateSetupPayload('French');
  assert.equal(liveTrSetup.setup.model, 'models/gemini-3.5-live-translate-preview');
  const liveExtSetup = buildLiveFollowUpSetupPayload('gemini-3.8-live-extended-thinking', { thinkingLevel: 'high' });
  assert.equal(liveExtSetup.setup.model, 'models/gemini-3.8-live-extended-thinking');
  assert.equal(liveExtSetup.setup.generationConfig.thinkingConfig.thinkingLevel, 'high');

  const decBody = buildDecisionRequestBody('translation', [...FREE_TRANSLATE_MODELS], { z_key: 1, a_key: 'Spanish' });
  assert.equal(decBody.model, 'gemini-decision-1');
  assert.deepEqual(Object.keys(decBody.questions.route.criteria), ['a_key', 'z_key']);
  assert.equal(parseDecisionChoice({ answers: { route: { choice: 'gemini-3.8-flash' } } }, [...FREE_TRANSLATE_MODELS]), 'gemini-3.8-flash');

  // 6. AUD-08 VM Parity check against youtube-feed-summariser.user.js
  const source = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const makeStub = (tag = 'div'): any => ({
    tagName: tag.toUpperCase(),
    style: {},
    dataset: {},
    children: [],
    childNodes: [],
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
    Uint8Array,
    DataView,
    Buffer,
    atob,
    btoa,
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

  assert.deepEqual(JSON.parse(JSON.stringify(u.FREE_TEXT_MODELS)), [...FREE_TEXT_MODELS]);
  assert.deepEqual(JSON.parse(JSON.stringify(u.FREE_TRANSCRIBE_MODELS)), [...FREE_TRANSCRIBE_MODELS]);
  assert.deepEqual(JSON.parse(JSON.stringify(u.FREE_IMAGE_MODELS)), [...FREE_IMAGE_MODELS]);
  assert.deepEqual(JSON.parse(JSON.stringify(u.FREE_TTS_MODELS)), [...FREE_TTS_MODELS]);
  assert.deepEqual(JSON.parse(JSON.stringify(u.FREE_TRANSLATE_MODELS)), [...FREE_TRANSLATE_MODELS]);
  assert.deepEqual(JSON.parse(JSON.stringify(u.FREE_LIVE_MODELS)), [...FREE_LIVE_MODELS]);
  assert.equal(u.DECISION_COORDINATOR_MODEL, DECISION_COORDINATOR_MODEL);
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.classifyGeminiApiError(429, 'Rate limit exceeded'))),
    classifyGeminiApiError(429, 'Rate limit exceeded')
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.ensurePlayableWavBase64(rawPcmB64, 'audio/L16;codec=pcm;rate=24000'))),
    wrapped
  );
  assert.equal(u.buildTranslatePrompt('Hello', 'Spanish'), buildTranslatePrompt('Hello', 'Spanish'));
  assert.equal(u.buildTranslatedTranscriptPrompt('[00:05] Hi', 'German'), buildTranslatedTranscriptPrompt('[00:05] Hi', 'German'));
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.buildLiveFollowUpSetupPayload('gemini-3.8-live-extended-thinking', { thinkingLevel: 'high' }))),
    liveExtSetup
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.buildDecisionRequestBody('translation', [...FREE_TRANSLATE_MODELS], { z_key: 1, a_key: 'Spanish' }))),
    decBody
  );
});

test('DeArrow formatting helpers & DOM state classifier handle real DeArrow states + AUD-08 VM parity', () => {
  // 1. Formatting & cleaning
  assert.equal(cleanDeArrowEmojis('🔥 New RISC-V Chip 🚀'), 'New RISC-V Chip');
  assert.equal(cleanDeArrowUnformattedTitle('>New >Title'), 'New Title');
  assert.equal(cleanDeArrowPunctuation('What changed?!'), 'What changed?');
  assert.equal(cleanDeArrowPunctuation('WAIT FOR U.S.'), 'WAIT FOR U.S.');
  assert.equal(
    formatDeArrowTitle('🔥 INSANE RISC-V CPU BENCHMARK RESULTS!!!', { formatMode: 'sentence' }),
    'Insane RISC-V CPU benchmark results'
  );
  assert.equal(
    formatDeArrowTitle('New RISC-V 128-Core Server Processor Announced', { formatMode: 'clean' }),
    'New RISC-V 128-Core Server Processor Announced'
  );

  // 2. DOM classification states
  const activeCustom = classifyDeArrowDomState({
    hasCbCustomTitle: true,
    cbCustomTitleText: 'Clean Community Title',
    cbCustomTitleHidden: false,
    originalTitleText: 'SHOCKING CLICKBAIT!',
    originalTitleHidden: true,
    hasTitleButtonContainer: true,
    hasShowOriginalButton: true,
    hasOriginalShownClass: false
  });
  assert.equal(activeCustom.hasDeArrowTitle, true);
  assert.equal(activeCustom.reason, 'custom_title_active');
  assert.equal(activeCustom.detectedDeArrowTitle, 'Clean Community Title');
  assert.equal(activeCustom.detectedOriginalTitle, 'SHOCKING CLICKBAIT!');

  const toggledOriginal = classifyDeArrowDomState({
    hasCbCustomTitle: true,
    cbCustomTitleText: 'Clean Community Title',
    cbCustomTitleHidden: true,
    originalTitleText: 'SHOCKING CLICKBAIT!',
    originalTitleHidden: false,
    hasTitleButtonContainer: true,
    hasShowOriginalButton: true,
    hasOriginalShownClass: true,
    showOriginalTitleAttr: 'Show DeArrow Title'
  });
  assert.equal(toggledOriginal.hasDeArrowTitle, true);
  assert.equal(toggledOriginal.reason, 'custom_title_toggled_original');
  assert.equal(toggledOriginal.isShowingOriginalOverlay, true);

  const thumbOnlyEmpty = classifyDeArrowDomState({
    hasCbCustomTitle: true,
    cbCustomTitleText: '',
    cbCustomTitleHidden: true,
    originalTitleText: 'Battery Breakthrough Review',
    originalTitleHidden: false,
    hasTitleButtonContainer: true,
    hasShowOriginalButton: true,
    hasOriginalShownClass: true,
    showOriginalTitleAttr: 'Show Formatted'
  });
  assert.equal(thumbOnlyEmpty.hasDeArrowTitle, false);
  assert.equal(thumbOnlyEmpty.reason, 'thumbnail_only_empty_custom');

  const thumbOnlyMarker = classifyDeArrowDomState({
    hasCbCustomTitle: false,
    cbCustomTitleText: '',
    cbCustomTitleHidden: false,
    originalTitleText: 'Battery Breakthrough Review',
    originalTitleHidden: false,
    hasTitleButtonContainer: true,
    hasShowOriginalButton: true,
    hasOriginalShownClass: true,
    showOriginalTitleAttr: 'Show Formatted'
  });
  assert.equal(thumbOnlyMarker.hasDeArrowTitle, false);
  assert.equal(thumbOnlyMarker.reason, 'thumbnail_only_formatted_marker');

  // 3. style/class mutation signal filtering
  assert.equal(
    isRelevantMutationSignal({ type: 'attributes', attributeName: 'style', inNoiseSubtree: true, inTitleOrDeArrowSubtree: false }),
    false
  );
  assert.equal(
    isRelevantMutationSignal({ type: 'attributes', attributeName: 'style', inNoiseSubtree: false, inTitleOrDeArrowSubtree: true }),
    true
  );
  assert.equal(
    isRelevantMutationSignal({ type: 'attributes', attributeName: 'class', inNoiseSubtree: false, inTitleOrDeArrowSubtree: true }),
    true
  );

  // 4. AUD-08 VM Parity check
  const source = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const makeStub = (tag = 'div'): any => ({
    tagName: tag.toUpperCase(),
    style: {},
    dataset: {},
    children: [],
    childNodes: [],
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

  assert.equal(u.cleanDeArrowEmojis('🔥 New RISC-V Chip 🚀'), cleanDeArrowEmojis('🔥 New RISC-V Chip 🚀'));
  assert.equal(u.cleanDeArrowPunctuation('What changed?!'), cleanDeArrowPunctuation('What changed?!'));
  assert.equal(
    u.formatDeArrowTitle('🔥 INSANE RISC-V CPU BENCHMARK RESULTS!!!', { formatMode: 'sentence' }),
    formatDeArrowTitle('🔥 INSANE RISC-V CPU BENCHMARK RESULTS!!!', { formatMode: 'sentence' })
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.classifyDeArrowDomState({
      hasCbCustomTitle: true,
      cbCustomTitleText: 'Clean Community Title',
      cbCustomTitleHidden: false,
      originalTitleText: 'SHOCKING CLICKBAIT!',
      originalTitleHidden: true,
      hasTitleButtonContainer: true,
      hasShowOriginalButton: true,
      hasOriginalShownClass: false
    }))),
    activeCustom
  );
  assert.equal(
    u.isRelevantMutationSignal({ type: 'attributes', attributeName: 'style', inNoiseSubtree: false, inTitleOrDeArrowSubtree: true }),
    true
  );
  assert.equal(
    u.isRelevantMutationSignal({ type: 'attributes', attributeName: 'style', inNoiseSubtree: true, inTitleOrDeArrowSubtree: false }),
    false
  );
});

