import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import {
  formatSecondsToTimestamp,
  parseTimestampToSeconds,
  getCacheKeyPrefix,
  resolveNextModelDown,
  resolveAskFallbackPlan,
  cleanTextForSpeech,
  parseTranscriptCues,
  findActiveCueByCharIndex,
  findActiveCueByTime,
  detectYouTubeTheme,
  resolveReaderTheme,
  BoundedMemoryCache,
  getDraftStorageKey,
  getGranularTtsRates,
  getSpeedIndicatorType,
  clampPitch,
  formatSummaryExportJson,
  computeWaveformAmplitudes,
  normalizeHistoryTabVisibility,
  shouldShowHistoryTab,
  normalizeResponseRating,
  buildResponseRatingKey,
  applyResponseRating,
  formatMathSymbolsInText,
  clampWindowBounds,
  computeDefaultWindowBounds,
  classifyWindowSizeTier,
  getAdaptiveWindowFlags,
  computeSnapWindowBounds,
  computeTiledWindowLayouts,
  formatBatchSummaryExportMarkdown,
  formatBatchSummaryExportJson,
  normalizeAltTitlesEnabled,
  resolveFeedCardTitleMode,
  resolveNextFeedCardTitleModeOnToggle,
  resolveDeArrowButtonClickResult,
  sanitizeGeneratedAltTitle,
  shouldCacheGeneratedAltTitle,
  normalizeCompactOptionsMap,
  extractVideoIdFromHref,
  pruneTimestampIndex,
  computeDecorrelatedJitterDelay,
  isRelevantMutationSignal,
  applyKeyboardWindowAdjustment,
  findTranscriptCueIndexForSeconds,
  normalizeChannelRuleKey,
  normalizeChannelTitleRules,
  setChannelTitleRuleInMap,
  resolveAutoTitleDecision,
  normalizeSummaryPersona,
  resolveSummaryPersonaInstruction,
  resolveSummaryPersonaPromptSuffix,
  parseVideoChaptersFromDescription,
  extractSummaryChapters,
  buildLongVideoTranscriptChunks,
  buildChunkMapPrompt,
  buildChunkReducePrompt,
  formatSummaryExportMarkdown,
  normalizePodcastHostCount,
  buildDefaultPodcastHosts,
  buildPodcastScriptPrompt,
  buildPodcastInteractionPrompt,
  parsePodcastScriptResponse,
  buildDeterministicPodcastEpisode,
  buildDeterministicPodcastInteractionResponse,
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
  extractWatchMetadataFromPlayerData,
  isMeaningfulDescriptionForTitle,
  extractGeminiNonThoughtText,
  normalizeAppThemeMode,
  resolveEffectiveAppTheme,
  isSponsorOrPromoLine,
  stripSponsorAndPromoFromText,
  normalizeUiFormattingPrefs,
  normalizeGeneratedTextPrefs,
  resolveFormattingCssVars,
  buildFollowUpModelCandidates,
  buildFactCheckModelCandidates,
  parseStoryboardSpecString,
  computeStoryboardFrameInfo,
  getVideoThumbnailFallbackUrl,
  parseVisualMarkerToken,
  parseVisualMarkerFromLine,
  tokenizeSummaryTextWithVisuals,
  ensureFallbackVisualMarkers,
  sanitizeSpokenTurnText,
  splitSummaryIntoPodcastSections,
  buildPodcastScriptPartPrompt,
  buildPodcastContinuationPrompt,
  buildDeterministicPodcastEpisodePart,
  appendPodcastEpisodeTurns,
  resolveSummaryWindowDisplayTitle,
  normalizeAutoFactCheckSetting,
  normalizeFollowUpTurn,
  normalizeFollowUpTurnsList,
  getActiveFollowUpVersion,
  appendFollowUpTurnVersion,
  stepFollowUpTurnVersion,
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
  normalizeContinueAudioOnMinimize,
  shouldStopPlaybackOnMinimize,
  PASTEL_ACCENT_PRESETS,
  ACCENT_CSS_VAR_KEYS,
  normalizeAccentColorHex,
  getContrastRatio,
  colorWheelPointToHex,
  hexToColorWheelPoint,
  resolveMaterialAccentPalette,
  resolveAccentCssVars,
  isPageInFullscreen,
  applyAiMadePrefix,
  sampleTranscriptForOverview,
  isWatchHtmlTaggedAiGenerated,
  hasAiMadeBadgeInRoot,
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
  classifyDeArrowDomState,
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
  resolveRepresentativeVideoFrame,
  validateSentencePlaybackInput,
  isTtsPlaybackSessionCurrent,
  classifySpeechSynthesisError,
  resolveVoiceInputCapability,
  classifyVoiceRecognitionError,
  resolveExclusiveMediaStopTargets,
  splitTextIntoTtsSentences,
  computeSteppedTtsSentenceIndex,
  recalculateTtsProgressOnRateChange,
  resolveVoiceResultLifecycle,
  resolveTtsSpeechErrorDisplay,
  isPodcastPrefetchEntryInFlight,
  hasInFlightPodcastPrefetch,
  hasActiveWindowPodcastMedia,
  shouldPausePodcastForVoiceInput,
  resolveWindowKeyboardShortcut,
  resolveActiveTtsSourceText,
  computeTtsSentenceOffsets,
  findSentenceIndexForCharOffset,
  computeTranslatedTranscriptTtsProgress,
  sanitizeYouTubeVideoId,
  safeWatchUrl,
  safeExternalUrl,
  isSafeHttpUrl,
  isSafeLocalSchematicDataUri,
  isSafeGeneratedImageUrl,
  buildCommonsSearchUrl,
  resolveCommonsVisualAsset,
  resolveImagePreviewState,
  openSafeExternalWindow,
  redactSensitiveLogText,
  sanitizeLogArg,
  buildSafeAskSendTimeoutDiagnostic,
  createPodcastEpisodeId,
  isAsyncContextMatch,
  shouldSuppressAsyncWorkflowError,
  canPodcastInteractionPlayOnCompletion,
  DIALOG_Z_INDEX_TIERS,
  computeTieredOverlayZIndex,
  getOverlayTierPriority,
  resolveOverlayAriaAttrs,
  sortOverlayStackByPriority,
  getTopmostConnectedOverlay,
  resolveEscapeDismissTarget,
  resolveFocusTrapStep,
  resolveRenderAllAction,
  resolvePreserveBodyScrollTop,
  STORAGE_SCHEMA_VERSION,
  CACHE_MAX_BYTES,
  MAX_CACHE_ENTRY_BYTES,
  MAX_PODCAST_CACHE,
  PODCAST_MAX_BYTES,
  MAX_PODCAST_ENTRY_BYTES,
  MAX_AI_MADE_CACHE,
  MAX_MODELS_CACHE_KEYS,
  classifyStorageNamespace,
  estimateSerializedBytes,
  normalizeIndexMap,
  hasPodcastUserInteractions,
  classifyPodcastRetention,
  normalizeLegacyPodcastEpisode,
  isActiveWindowRecordForProtection,
  compactOversizedCacheEntry,
  planBoundedEviction,
  reconcileCacheIndexSnapshot,
  planCacheClear,
  pruneModelsCacheMap,
  evaluateStorageMigrationState,
  computeMultiSpeakerWaveformAmplitudes
} from '../userscript-helpers';
import {
  SIM_STORAGE_SCHEMA_KEY,
  SIM_CACHE_DATA_KEY,
  SIM_CACHE_INDEX_KEY,
  SIM_CACHE_META_KEY,
  SIM_POD_PREFIX,
  SIM_POD_INDEX_KEY,
  SIM_CHAT_PREFIX,
  SIM_CHAT_INDEX_KEY,
  SIM_DRAFT_PREFIX,
  SIM_DRAFT_INDEX_KEY,
  SIM_AI_MADE_INDEX_KEY,
  MAX_SIM_SUMMARY_CACHE,
  runSimStorageMigration,
  loadSimClosedSummaries,
  saveSimClosedSummary,
  deleteSimCachedVideo,
  clearSimHistoryCache,
  loadSimPodcastEpisode,
  loadAllSimPodcasts,
  saveSimPodcastEpisode,
  saveSimChatTurns,
  saveSimDraft,
  recordSimAiMadeVideo,
  captureSimCacheAsyncToken,
  isSimCacheWriteSuppressed,
  safeSimSetString,
  safeSimRemove,
  type SimStorageLike
} from '../simulator-storage';
import { wrapAuthorizedUserscriptSource } from './vm-harness';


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




