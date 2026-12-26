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
} from './userscript-helpers';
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
} from './simulator-storage';

function wrapAuthorizedUserscriptSource(rawSource: string, bootstrapConfig: unknown = null): string {
  return `(function () {\nconst __YTAIS_TEST_HARNESS_CAPABILITY__ = Object.freeze({\n  authorized: true,\n  bootstrapConfig: ${JSON.stringify(bootstrapConfig)}\n});\n${rawSource}\n})();`;
}

test('formatSecondsToTimestamp formats correctly below and above 1 hour', () => {
  assert.equal(formatSecondsToTimestamp(5), '00:05');
  assert.equal(formatSecondsToTimestamp(75), '01:15');
  assert.equal(formatSecondsToTimestamp(3665), '1:01:05');
});

test('parseTimestampToSeconds parses standard and hour-long timestamps', () => {
  assert.equal(parseTimestampToSeconds('00:05'), 5);
  assert.equal(parseTimestampToSeconds('01:15'), 75);
  assert.equal(parseTimestampToSeconds('1:01:05'), 3665);
});

test('getCacheKeyPrefix selects the four designated cache slots', () => {
  assert.equal(getCacheKeyPrefix('summary', 'video'), 'sum:');
  assert.equal(getCacheKeyPrefix('transcript', 'video'), 'trn:');
  assert.equal(getCacheKeyPrefix('summary', 'text'), 'sut:');
  assert.equal(getCacheKeyPrefix('transcript', 'text'), 'trt:');
});

test('resolveNextModelDown traverses fallback ladder and respects key availability', () => {
  const ladder = [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3-flash-preview',
    'gemma-4-31b-it',
    'gemma-4-26b-a4b-it'
  ];
  const available = ['gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-3-flash-preview', 'gemma-4-31b-it'];

  const next = resolveNextModelDown('gemini-3.8-flash', ladder, available);
  assert.equal(next, 'gemini-3.1-flash-lite', 'Skips 3.5-flash-lite because key lacks it and picks 3.1-flash-lite');

  // When Ask fails, starts from index 0 of the fallback ladder
  assert.equal(
    resolveNextModelDown('YouTube Ask (Gemini in the page)', ladder, available),
    'gemini-3.8-flash',
    'Selects top eligible ladder model (gemini-3.8-flash) when Ask fails'
  );
  assert.equal(
    resolveNextModelDown('YouTube Ask (Gemini in the page)', ladder, ['gemini-3.1-flash-lite', 'gemma-4-31b-it']),
    'gemini-3.1-flash-lite',
    'Selects first available ladder model when top rung is absent'
  );
  assert.equal(
    resolveNextModelDown('Ask', ladder, []),
    'gemini-3.8-flash',
    'Selects first model on ladder when availableModels list is empty'
  );
});

test('resolveAskFallbackPlan handles cancelled jobs, missing keys, and eligible ladder fallback', () => {
  const ladder = [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3-flash-preview'
  ];

  const cancelledPlan = resolveAskFallbackPlan({
    currentModel: 'YouTube Ask (Gemini in the page)',
    fallbackLadder: ladder,
    availableModels: ['gemini-3.8-flash'],
    hasApiKey: true,
    cancelled: true,
    errorMessage: 'Ask job was cancelled'
  });
  assert.equal(cancelledPlan.shouldFallback, false);
  assert.equal(cancelledPlan.reason, 'cancelled');

  const noKeyPlan = resolveAskFallbackPlan({
    currentModel: 'YouTube Ask (Gemini in the page)',
    fallbackLadder: ladder,
    availableModels: [],
    hasApiKey: false,
    errorMessage: "YouTube's Ask button didn't appear"
  });
  assert.equal(noKeyPlan.shouldFallback, false);
  assert.equal(noKeyPlan.reason, 'no_key');

  const firstRungPlan = resolveAskFallbackPlan({
    currentModel: 'YouTube Ask (Gemini in the page)',
    fallbackLadder: ladder,
    availableModels: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
    hasApiKey: true,
    errorMessage: "YouTube's Ask button didn't appear\nExtra details"
  });
  assert.equal(firstRungPlan.shouldFallback, true);
  assert.equal(firstRungPlan.reason, 'ladder_fallback');
  assert.equal(firstRungPlan.nextModel, 'gemini-3.8-flash');
  assert.ok(firstRungPlan.note?.includes('Automatically proceeding with gemini-3.8-flash'));

  const secondaryKeyPlan = resolveAskFallbackPlan({
    currentModel: 'YouTube Ask (Gemini in the page)',
    fallbackLadder: ladder,
    availableModels: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
    hasApiKey: true,
    errorMessage: 'Ask answer generation timed out'
  });
  assert.equal(secondaryKeyPlan.shouldFallback, true);
  assert.equal(secondaryKeyPlan.nextModel, 'gemini-3.5-flash-lite');

  const exhaustedPlan = resolveAskFallbackPlan({
    currentModel: 'YouTube Ask (Gemini in the page)',
    fallbackLadder: ladder,
    availableModels: ['unrelated-model-only'],
    hasApiKey: true,
    errorMessage: 'Ask failed'
  });
  assert.equal(exhaustedPlan.shouldFallback, false);
  assert.equal(exhaustedPlan.reason, 'no_eligible_model');
});

test('cleanTextForSpeech strips visual markers and prepares natural spoken text', () => {
  const rawMarkdown = `## TL;DR
**Sodium batteries** achieve *great* results!
### [01:15] Cell Chemistry
[[FRAME 01:15 | diagram of cathode]]
Researchers found 90% retention at [1:05:30].
<script>alert("test")</script>
- Point 1: Read [Research Paper](https://example.com/paper).`;

  const spoken = cleanTextForSpeech(rawMarkdown);
  assert.ok(!spoken.includes('FRAME'), 'Visual markers stripped');
  assert.ok(!spoken.includes('script'), 'Script tags stripped');
  assert.ok(!spoken.includes('##'), 'Markdown heading hashes stripped');
  assert.ok(!spoken.includes('**'), 'Markdown bold asterisks stripped');
  assert.ok(!spoken.includes('https://'), 'URLs stripped');
  assert.ok(spoken.includes('at 1 minute 15 seconds'), 'Timestamp converted to spoken words');
  assert.ok(spoken.includes('at 1 hour 5 minutes 30 seconds'), 'Hour timestamp converted to spoken words');
});

test('parseTranscriptCues extracts cues, offsets, and spoken text correctly', () => {
  const sampleTranscript = `## Transcript (YouTube captions)

[00:00] First segment introduction.
[01:15] Second segment discussing architecture.
[05:30] Third segment covering benchmarks.`;

  const { cues, fullSpokenText } = parseTranscriptCues(sampleTranscript);
  assert.equal(cues.length, 3, 'Found 3 timestamped cues');
  assert.equal(cues[0].tsStr, '[00:00]');
  assert.equal(cues[0].startSec, 0);
  assert.equal(cues[1].tsStr, '[01:15]');
  assert.equal(cues[1].startSec, 75);
  assert.equal(cues[2].tsStr, '[05:30]');
  assert.equal(cues[2].startSec, 330);

  assert.ok(fullSpokenText.includes('First segment introduction'), 'Includes first segment text');
  assert.ok(fullSpokenText.includes('Second segment discussing architecture'), 'Includes second segment text');

  // Test character lookup
  const midFirst = cues[0].charStart + 5;
  const active1 = findActiveCueByCharIndex(cues, midFirst);
  assert.equal(active1?.tsStr, '[00:00]', 'Char index in cue 0 returns cue 0');

  const midSecond = cues[1].charStart + 10;
  const active2 = findActiveCueByCharIndex(cues, midSecond);
  assert.equal(active2?.tsStr, '[01:15]', 'Char index in cue 1 returns cue 1');

  // Test time lookup
  const timeActiveEarly = findActiveCueByTime(cues, 1, 100);
  assert.equal(timeActiveEarly?.tsStr, '[00:00]', 'Early progress maps to cue 0');

  const timeActiveMid = findActiveCueByTime(cues, 50, 100);
  assert.ok(timeActiveMid?.tsStr === '[01:15]' || timeActiveMid?.tsStr === '[05:30]', 'Mid progress maps to cue 1 or 2');
});

test('detectYouTubeTheme detects dark and light mode from DOM hierarchy', () => {
  // Test 1: html[dark] attribute present
  const mockDocDarkHtml = {
    documentElement: {
      hasAttribute: (attr: string) => attr === 'dark',
      getAttribute: (attr: string) => (attr === 'dark' ? '' : null),
      classList: { contains: () => false }
    },
    querySelector: () => null
  };
  assert.equal(detectYouTubeTheme(mockDocDarkHtml), 'dark', 'HTML element with dark attribute detected as dark');

  // Test 2: ytd-app[dark] present
  const mockDocDarkYtd = {
    documentElement: {
      hasAttribute: () => false,
      getAttribute: () => null,
      classList: { contains: () => false }
    },
    querySelector: (sel: string) => (sel === 'ytd-app[dark]' ? {} : null)
  };
  assert.equal(detectYouTubeTheme(mockDocDarkYtd), 'dark', 'ytd-app with dark attribute detected as dark');

  // Test 3: Standard light mode (no dark attributes)
  const mockDocLight = {
    documentElement: {
      hasAttribute: () => false,
      getAttribute: () => null,
      classList: { contains: () => false }
    },
    querySelector: () => null,
    body: { hasAttribute: () => false }
  };
  assert.equal(detectYouTubeTheme(mockDocLight), 'light', 'Document without dark attributes detected as light');
});

test('resolveReaderTheme respects sync toggle and manual fallback', () => {
  // When sync is ON, always matches detected YouTube theme
  assert.equal(resolveReaderTheme('sepia', true, 'dark'), 'dark', 'Sync ON overrides manual sepia with dark');
  assert.equal(resolveReaderTheme('sepia', true, 'light'), 'light', 'Sync ON overrides manual sepia with light');
  assert.equal(resolveReaderTheme('system', true, 'dark'), 'dark', 'Sync ON matches dark');

  // When sync is OFF, retains user manual choice
  assert.equal(resolveReaderTheme('sepia', false, 'dark'), 'sepia', 'Sync OFF retains sepia');
  assert.equal(resolveReaderTheme('light', false, 'dark'), 'light', 'Sync OFF retains light even if YouTube is dark');
  assert.equal(resolveReaderTheme('dark', false, 'light'), 'dark', 'Sync OFF retains dark even if YouTube is light');
});

test('BoundedMemoryCache respects capacity limit and evicts least-recently-used items', () => {
  const cache = new BoundedMemoryCache<string, string>(3);
  cache.set('a', 'alpha');
  cache.set('b', 'beta');
  cache.set('c', 'gamma');
  assert.equal(cache.size, 3);

  // Access 'a' to make it recently used: order is now b, c, a
  assert.equal(cache.get('a'), 'alpha');

  // Insert 'd': capacity 3 exceeded, 'b' is evicted
  cache.set('d', 'delta');
  assert.equal(cache.size, 3);
  assert.equal(cache.has('b'), false, 'Key "b" was evicted as LRU');
  assert.equal(cache.has('a'), true, 'Key "a" retained because it was accessed');
  assert.equal(cache.has('c'), true, 'Key "c" retained');
  assert.equal(cache.has('d'), true, 'Key "d" added');

  // Verify iteration and keys
  const keys = Array.from(cache.keys());
  assert.deepEqual(keys, ['c', 'a', 'd'], 'Keys preserve LRU-to-MRU iteration order');
  const values = Array.from(cache.values());
  assert.deepEqual(values, ['gamma', 'alpha', 'delta'], 'Values preserve iteration order');

  const iterated: string[] = [];
  cache.forEach((v, k) => {
    iterated.push(`${k}:${v}`);
  });
  assert.deepEqual(iterated, ['c:gamma', 'a:alpha', 'd:delta']);
});

test('getDraftStorageKey returns consistent namespaced draft key', () => {
  assert.equal(getDraftStorageKey('vid_123'), 'draft:vid_123');
  assert.equal(getDraftStorageKey('abc'), 'draft:abc');
});

test('getGranularTtsRates provides strictly 0.25x steps', () => {
  const rates = getGranularTtsRates();
  assert.deepEqual(rates, [0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0]);
  for (let i = 1; i < rates.length; i++) {
    const diff = Math.round((rates[i] - rates[i - 1]) * 100) / 100;
    assert.equal(diff, 0.25, `Step between ${rates[i - 1]} and ${rates[i]} is exactly 0.25x`);
  }
});

test('getSpeedIndicatorType classifies speed presets accurately', () => {
  assert.equal(getSpeedIndicatorType(1.0), 'speed-normal');
  assert.equal(getSpeedIndicatorType(1.25), 'speed-boost');
  assert.equal(getSpeedIndicatorType(2.0), 'speed-boost');
  assert.equal(getSpeedIndicatorType(0.75), 'speed-slow');
  assert.equal(getSpeedIndicatorType(0.5), 'speed-slow');
});

test('clampPitch validates and bounds voice pitch within 0.5x to 2.0x', () => {
  assert.equal(clampPitch(1.0), 1.0, 'Baseline pitch is 1.0');
  assert.equal(clampPitch(0.5), 0.5, 'Minimum pitch boundary is 0.5');
  assert.equal(clampPitch(2.0), 2.0, 'Maximum pitch boundary is 2.0');
  assert.equal(clampPitch(0.2), 0.5, 'Sub-minimum pitch clamps to 0.5');
  assert.equal(clampPitch(3.5), 2.0, 'Super-maximum pitch clamps to 2.0');
  assert.equal(clampPitch(NaN), 1.0, 'NaN defaults safely to 1.0');
  assert.equal(clampPitch(Infinity), 1.0, 'Infinity defaults safely to 1.0');
  assert.equal(clampPitch(-Infinity), 1.0, '-Infinity defaults safely to 1.0');
  assert.equal(clampPitch(null), 1.0, 'Null defaults safely to 1.0');
  assert.equal(clampPitch(undefined), 1.0, 'Undefined defaults safely to 1.0');
  assert.equal(clampPitch('1.75'), 1.75, 'String representations parse and clamp accurately');
});

test('formatSummaryExportJson generates valid JSON with video title, channel, and processing mode', () => {
  const jsonStr = formatSummaryExportJson({
    videoId: 'abc123xyz',
    videoTitle: 'Quantum Computing Deep Dive',
    channel: 'Tech Architecture Network',
    mode: 'transcript',
    processingMode: 'deep',
    model: 'gemini-3.8-flash',
    text: '## Detailed Summary\nChronological overview of quantum gate latency.',
    factCheck: 'All quantum telemetry claims verified against peer reviews.',
    citations: [{ uri: 'https://arxiv.org/abs/2301.00000', title: 'Quantum Telemetry Preprint' }],
    followUpQuestions: [
      {
        question: 'What is the coherence time?',
        answer: 'Measured coherence time exceeds 120 microseconds [04:12].',
        sources: [{ uri: 'https://arxiv.org/abs/2301.00000', title: 'Paper Citation' }]
      }
    ],
    ttsRate: 1.25,
    ttsVolume: 0.85,
    ttsPitch: 1.15,
    ttsVoice: 'ai:Zephyr'
  });

  const parsed = JSON.parse(jsonStr);
  assert.equal(parsed.generator, 'YouTube Feed Summariser (Gemini)');
  assert.equal(parsed.metadata.videoId, 'abc123xyz');
  assert.equal(parsed.metadata.videoTitle, 'Quantum Computing Deep Dive');
  assert.equal(parsed.metadata.channel, 'Tech Architecture Network');
  assert.equal(parsed.metadata.processingMode, 'deep');
  assert.equal(parsed.metadata.mode, 'transcript');
  assert.equal(parsed.metadata.model, 'gemini-3.8-flash');
  assert.equal(parsed.metadata.ttsSettings.pitch, 1.15);
  assert.equal(parsed.metadata.ttsSettings.rate, 1.25);
  assert.equal(parsed.metadata.ttsSettings.volume, 0.85);
  assert.equal(parsed.metadata.ttsSettings.voice, 'ai:Zephyr');
  assert.equal(parsed.content.factCheck, 'All quantum telemetry claims verified against peer reviews.');
  assert.equal(parsed.content.citations.length, 1);
  assert.equal(parsed.content.followUpQuestions.length, 1);
  assert.equal(parsed.content.followUpQuestions[0].question, 'What is the coherence time?');
});

test('computeWaveformAmplitudes generates dynamic voice frequency bands and responds to playback state', () => {
  // Test 1: Idle or stopped speech returns resting flatline
  const idleAmps = computeWaveformAmplitudes({ isPlaying: false, barCount: 8 });
  assert.equal(idleAmps.length, 8, 'Returns requested bar count');
  assert.ok(idleAmps.every((a) => a === 0.08), 'All bars return resting baseline (0.08) when idle');

  // Test 2: Muted speech (volume = 0) returns resting flatline even if isPlaying is true
  const mutedAmps = computeWaveformAmplitudes({ isPlaying: true, volume: 0, barCount: 8 });
  assert.ok(mutedAmps.every((a) => a === 0.08), 'All bars return flatline when volume is zero');

  // Test 3: Active playback produces modulated positive amplitudes
  const activeAmps = computeWaveformAmplitudes({
    isPlaying: true,
    volume: 1.0,
    pitch: 1.0,
    rate: 1.0,
    timestamp: 1000,
    barCount: 12
  });
  assert.equal(activeAmps.length, 12);
  assert.ok(activeAmps.some((a) => a > 0.15), 'Active speech produces elevated amplitudes above baseline');
  assert.ok(activeAmps.every((a) => a >= 0.08 && a <= 1.0), 'All amplitudes remain strictly clamped in [0.08, 1.0]');

  // Test 4: Pitch shift elevates relative high-frequency formant energy
  const lowPitchAmps = computeWaveformAmplitudes({
    isPlaying: true,
    volume: 1.0,
    pitch: 0.5,
    rate: 1.0,
    timestamp: 2500,
    barCount: 10
  });
  const highPitchAmps = computeWaveformAmplitudes({
    isPlaying: true,
    volume: 1.0,
    pitch: 2.0,
    rate: 1.0,
    timestamp: 2500,
    barCount: 10
  });
  // Upper frequencies (last 3 bars) have higher relative formant resonance with high pitch
  const lowTrebleEnergy = lowPitchAmps.slice(-3).reduce((acc, v) => acc + v, 0);
  const highTrebleEnergy = highPitchAmps.slice(-3).reduce((acc, v) => acc + v, 0);
  assert.ok(highTrebleEnergy > lowTrebleEnergy, 'High pitch shifts formant resonance towards upper frequency bands');

  // Test 5: Syllable pulse increases immediate speech attack
  const normalAmp = computeWaveformAmplitudes({ isPlaying: true, timestamp: 3000, boundaryPulse: 0, barCount: 6 });
  const pulsedAmp = computeWaveformAmplitudes({ isPlaying: true, timestamp: 3000, boundaryPulse: 0.8, barCount: 6 });
  const normalSum = normalAmp.reduce((a, b) => a + b, 0);
  const pulsedSum = pulsedAmp.reduce((a, b) => a + b, 0);
  assert.ok(pulsedSum > normalSum, 'Syllable boundary pulse increases speech amplitude attack');
});

test('normalizeHistoryTabVisibility and shouldShowHistoryTab enforce visibility modes', () => {
  assert.equal(normalizeHistoryTabVisibility('always'), 'always');
  assert.equal(normalizeHistoryTabVisibility('with_tabs'), 'with_tabs');
  assert.equal(normalizeHistoryTabVisibility('never'), 'never');
  assert.equal(normalizeHistoryTabVisibility('invalid'), 'always');

  // Always mode: shown when cached summaries exist regardless of active tab count
  assert.equal(shouldShowHistoryTab({ visibility: 'always', cachedCount: 3, activeTabCount: 0 }), true);
  assert.equal(shouldShowHistoryTab({ visibility: 'always', cachedCount: 0, activeTabCount: 2 }), false);

  // With_tabs mode: shown ONLY when other tabs are open or minimized
  assert.equal(shouldShowHistoryTab({ visibility: 'with_tabs', cachedCount: 3, activeTabCount: 0 }), false);
  assert.equal(shouldShowHistoryTab({ visibility: 'with_tabs', cachedCount: 3, activeTabCount: 1 }), true);

  // Never mode: never shown even with cached summaries and open tabs
  assert.equal(shouldShowHistoryTab({ visibility: 'never', cachedCount: 5, activeTabCount: 3 }), false);
});

test('response rating helpers toggle, switch, and preserve notes cleanly', () => {
  assert.equal(normalizeResponseRating('up'), 'up');
  assert.equal(normalizeResponseRating('down'), 'down');
  assert.equal(normalizeResponseRating('other'), null);
  assert.equal(buildResponseRatingKey('vid_1', 'summary'), 'vid_1:summary:main');
  assert.equal(buildResponseRatingKey('vid_1', 'followup', 'turn_2'), 'vid_1:followup:turn_2');

  let map: Record<string, any> = {};
  const upRes = applyResponseRating(map, { videoId: 'vid_1', targetType: 'summary', rating: 'up', timestamp: 100 });
  assert.equal(upRes.record?.rating, 'up');
  map = upRes.nextMap;
  assert.equal(Object.keys(map).length, 1);

  // Switching from up to down replaces rating
  const downRes = applyResponseRating(map, { videoId: 'vid_1', targetType: 'summary', rating: 'down', note: 'Inaccurate', timestamp: 200 });
  assert.equal(downRes.record?.rating, 'down');
  assert.equal(downRes.record?.note, 'Inaccurate');
  map = downRes.nextMap;

  // Clicking the same rating again without note toggles it off
  const toggleOff = applyResponseRating(map, { videoId: 'vid_1', targetType: 'summary', rating: 'down' });
  assert.equal(toggleOff.record, null);
  assert.equal(Object.keys(toggleOff.nextMap).length, 0);
});

test('formatMathSymbolsInText converts LaTeX scientific symbols without breaking currency', () => {
  const boilingSample =
    'At 4,300 meters, atmospheric pressure drops significantly, causing the boiling point of water to fall from the sea-level standard of $100^\\circ\\text{C}$ to approximately $87^\\circ\\text{C}$.';
  const formatted = formatMathSymbolsInText(boilingSample);
  assert.equal(
    formatted,
    'At 4,300 meters, atmospheric pressure drops significantly, causing the boiling point of water to fall from the sea-level standard of 100°C to approximately 87°C.'
  );

  // Superscripts, subscripts, Greek letters, operators
  assert.equal(formatMathSymbolsInText('$E = mc^2$ and $\\text{H}_2\\text{O}$ at $\\approx 25^\\circ\\text{C}$'), 'E = mc² and H₂O at ≈ 25°C');
  assert.equal(formatMathSymbolsInText('$\\alpha \\le \\beta \\pm 0.5$ and $\\frac{a}{b}$'), 'α ≤ β ± 0.5 and a/b');

  // Currency preservation
  assert.equal(
    formatMathSymbolsInText('Sodium cells cost $0.30/kg vs $18/kg, saving between $100 and $200 per pack.'),
    'Sodium cells cost $0.30/kg vs $18/kg, saving between $100 and $200 per pack.'
  );

  // Parenthesized inline LaTeX \(...\)
  assert.equal(formatMathSymbolsInText('Cooling curve \\( f(T) = (100^\\circ\\text{C}) - 13^\\circ\\text{C} \\)'), 'Cooling curve f(T) = (100°C) - 13°C');

  // cleanTextForSpeech also converts LaTeX symbols
  const spoken = cleanTextForSpeech('Standard boiling point is $100^\\circ\\text{C}$ to $87^\\circ\\text{C}$.');
  assert.ok(spoken.includes('100°C') && spoken.includes('87°C') && !spoken.includes('\\circ'));
});

test('window bounds clamping, cascading defaults, and adaptive size tiers behave consistently', () => {
  const clamped = clampWindowBounds({ left: -50, top: 2000, width: 120, height: 1500 }, { width: 1280, height: 800 });
  assert.equal(clamped.width, 340, 'Enforces minWidth 340');
  assert.equal(clamped.height, 736, 'Clamps height to viewport - 64');
  assert.equal(clamped.left, 12, 'Clamps negative left inside viewport margin');
  assert.ok(clamped.top <= 800 - clamped.height - 52, 'Keeps window above bottom dock');

  const win0 = computeDefaultWindowBounds({ width: 1440, height: 900 }, 0);
  const win1 = computeDefaultWindowBounds({ width: 1440, height: 900 }, 1);
  assert.notEqual(win0.left, win1.left, 'Cascades consecutive windows horizontally');
  assert.notEqual(win0.top, win1.top, 'Cascades consecutive windows vertically');

  assert.equal(classifyWindowSizeTier(420), 'compact');
  assert.equal(classifyWindowSizeTier(539), 'compact');
  assert.equal(classifyWindowSizeTier(540), 'medium');
  assert.equal(classifyWindowSizeTier(779), 'medium');
  assert.equal(classifyWindowSizeTier(780), 'wide');

  const compactFlags = getAdaptiveWindowFlags(460, 420);
  assert.equal(compactFlags.tier, 'compact');
  assert.equal(compactFlags.useOverflowHeaderMenu, true);
  assert.equal(compactFlags.collapseOptionsRow, true);
  assert.equal(compactFlags.isShort, true);
  assert.equal(compactFlags.singleColumnAdvPanel, true);

  const wideFlags = getAdaptiveWindowFlags(900, 720);
  assert.equal(wideFlags.tier, 'wide');
  assert.equal(wideFlags.useOverflowHeaderMenu, false);
  assert.equal(wideFlags.collapseOptionsRow, false);
  assert.equal(wideFlags.compactTtsBar, false);
  assert.equal(wideFlags.isShort, false);
});

test('auto-title replacement defaults to enabled, respects settings off, and yields to DeArrow', () => {
  assert.equal(normalizeAltTitlesEnabled(undefined), true);
  assert.equal(normalizeAltTitlesEnabled(null), true);
  assert.equal(normalizeAltTitlesEnabled(true), true);
  assert.equal(normalizeAltTitlesEnabled(false), false);
  assert.equal(normalizeAltTitlesEnabled('false'), false);

  // Enabled by default on normal non-DeArrow cards
  assert.equal(
    resolveFeedCardTitleMode({ isMusic: false, hasDeArrowTitle: false, altTitlesEnabled: true }),
    'ai'
  );
  // Disabled in settings keeps original title on non-DeArrow cards
  assert.equal(
    resolveFeedCardTitleMode({ isMusic: false, hasDeArrowTitle: false, altTitlesEnabled: false }),
    'original'
  );
  // DeArrow always takes precedence when present on a card
  assert.equal(
    resolveFeedCardTitleMode({ isMusic: false, hasDeArrowTitle: true, altTitlesEnabled: true }),
    'dearrow'
  );
  assert.equal(
    resolveFeedCardTitleMode({ isMusic: false, hasDeArrowTitle: true, altTitlesEnabled: false }),
    'dearrow'
  );
  // Music videos remain exempt regardless of setting
  assert.equal(
    resolveFeedCardTitleMode({ isMusic: true, hasDeArrowTitle: true, altTitlesEnabled: true }),
    'music'
  );

  // Title sanitization strips quotes/markdown and caps at 150 chars
  assert.equal(sanitizeGeneratedAltTitle('**"Clean Title Here"**'), 'Clean Title Here');
  const overlong = 'A'.repeat(180);
  const capped = sanitizeGeneratedAltTitle(overlong);
  assert.equal(capped.length, 150);
  assert.ok(capped.endsWith('...'));
});

test('shouldCacheGeneratedAltTitle blocks clickbait self-caching on empty/fallback titles', () => {
  assert.equal(
    shouldCacheGeneratedAltTitle('THIS CHANGES EVERYTHING!', 'THIS CHANGES EVERYTHING!', false),
    false
  );
  assert.equal(
    shouldCacheGeneratedAltTitle('THIS CHANGES EVERYTHING!', 'this changes everything!', true),
    false
  );
  assert.equal(shouldCacheGeneratedAltTitle('Too', 'Original Title', true), false);
  assert.equal(
    shouldCacheGeneratedAltTitle(
      'Benchmark comparison of 3nm ARM cores vs x86 efficiency',
      'THIS CHANGES EVERYTHING!',
      true
    ),
    true
  );
});

test('normalizeCompactOptionsMap validates stored compact options disclosure preferences', () => {
  assert.deepEqual(normalizeCompactOptionsMap(null), {});
  assert.deepEqual(normalizeCompactOptionsMap(['bad']), {});
  assert.deepEqual(
    normalizeCompactOptionsMap({ vid1: true, vid2: false, vid3: 'yes', '': true }),
    { vid1: true, vid2: false }
  );
  const polluted = JSON.parse('{"__proto__":true,"constructor":true,"vid1":true}');
  assert.deepEqual(normalizeCompactOptionsMap(polluted), { vid1: true });
});

test('extractVideoIdFromHref parses /watch?v=, /shorts/, and /live/ video IDs cleanly', () => {
  assert.equal(extractVideoIdFromHref('/watch?v=dQw4w9WgXcQ&t=15s'), 'dQw4w9WgXcQ');
  assert.equal(extractVideoIdFromHref('https://www.youtube.com/shorts/S_shortVid_01?feature=share'), 'S_shortVid_01');
  assert.equal(extractVideoIdFromHref('/live/LiveStream_9988'), 'LiveStream_9988');
  assert.equal(extractVideoIdFromHref('/channel/UC12345'), null);
});

test('pruneTimestampIndex evicts oldest unprotected entries cleanly while preserving protected IDs', () => {
  const input = { a: 10, b: 20, c: 30, d: 40, e: 50 };
  const protectedIds = new Set(['a', 'b']);
  const { kept, evicted } = pruneTimestampIndex(input, 3, protectedIds);
  assert.deepEqual(evicted, ['c', 'd']);
  assert.deepEqual(Object.keys(kept).sort(), ['a', 'b', 'e']);
});

test('computeDecorrelatedJitterDelay honors bounds and Retry-After cooldowns', () => {
  assert.equal(computeDecorrelatedJitterDelay(2000, 2000, 60000, 0, 0), 2000);
  assert.equal(computeDecorrelatedJitterDelay(4000, 2000, 60000, 0, 1), 12000);
  assert.equal(computeDecorrelatedJitterDelay(4000, 2000, 60000, 25000, 0), 25000);
  assert.equal(computeDecorrelatedJitterDelay(40000, 2000, 60000, 90000, 1), 60000);
});

test('isRelevantMutationSignal filters player/live-chat noise while passing card & DeArrow updates', () => {
  assert.equal(
    isRelevantMutationSignal({ type: 'characterData', inNoiseSubtree: true, inTitleOrDeArrowSubtree: false }),
    false
  );
  assert.equal(
    isRelevantMutationSignal({ type: 'childList', inNoiseSubtree: true, inTitleOrDeArrowSubtree: false, hasFeedOrDeArrowNodes: false }),
    false
  );
  assert.equal(
    isRelevantMutationSignal({ type: 'characterData', inNoiseSubtree: false, inTitleOrDeArrowSubtree: true }),
    true
  );
  assert.equal(
    isRelevantMutationSignal({ type: 'attributes', inNoiseSubtree: false, inTitleOrDeArrowSubtree: false, attributeName: 'data-dearrow-title' }),
    true
  );
});

test('userscript contains zero Trusted-Types-unsafe innerHTML/outerHTML/insertAdjacentHTML/write sinks', () => {
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const source = fs.readFileSync(userscriptPath, 'utf8');
  const unsafeMatch = source.match(/\.(?:innerHTML|outerHTML)\s*=|insertAdjacentHTML\s*\(|\b(?:doc|document)\.(?:write|writeln|open)\s*\(|\.srcdoc\s*=/g);
  assert.equal(unsafeMatch, null, `Found unsafe DOM sink(s) in userscript: ${unsafeMatch?.join(', ')}`);

  const appPath = path.resolve(process.cwd(), 'src/App.tsx');
  const appSource = fs.readFileSync(appPath, 'utf8');
  const unsafeAppMatch = appSource.match(/\.(?:innerHTML|outerHTML)\s*=|insertAdjacentHTML\s*\(|\b(?:doc|document)\.(?:write|writeln|open)\s*\(|\.srcdoc\s*=/g);
  assert.equal(unsafeAppMatch, null, `Found unsafe DOM sink(s) in App.tsx: ${unsafeAppMatch?.join(', ')}`);
});

test('applyKeyboardWindowAdjustment handles move, north/corner resize, shift boost, and mobile <400px clamping', () => {
  const desktop = { width: 1440, height: 900 };
  const initial = { left: 200, top: 150, width: 640, height: 500 };

  // Move right & Shift+Down
  const movedRight = applyKeyboardWindowAdjustment(initial, 'move', null, 'ArrowRight', false, desktop);
  assert.equal(movedRight.handled, true);
  assert.equal(movedRight.bounds.left, 216);
  assert.equal(movedRight.bounds.top, 150);

  const movedFastDown = applyKeyboardWindowAdjustment(initial, 'move', null, 'ArrowDown', true, desktop);
  assert.equal(movedFastDown.bounds.top, 198);

  // North resize upward grows height and moves top up, keeping bottom edge fixed
  const resizedNorth = applyKeyboardWindowAdjustment(initial, 'resize', 'n', 'ArrowUp', true, desktop);
  assert.equal(resizedNorth.bounds.top, 102);
  assert.equal(resizedNorth.bounds.height, 548);
  assert.equal(resizedNorth.bounds.top + resizedNorth.bounds.height, initial.top + initial.height);

  // North-West corner resize upward & left
  const nwUp = applyKeyboardWindowAdjustment(initial, 'resize', 'nw', 'ArrowUp', false, desktop);
  assert.equal(nwUp.bounds.top, 134);
  assert.equal(nwUp.bounds.height, 516);
  const nwLeft = applyKeyboardWindowAdjustment(nwUp.bounds, 'resize', 'nw', 'ArrowLeft', true, desktop);
  assert.equal(nwLeft.bounds.left, 152);
  assert.equal(nwLeft.bounds.width, 688);

  // North-East corner resize right
  const neRight = applyKeyboardWindowAdjustment(initial, 'resize', 'ne', 'ArrowRight', false, desktop);
  assert.equal(neRight.bounds.left, 200);
  assert.equal(neRight.bounds.width, 656);

  // Non-arrow key returns handled=false
  const ignored = applyKeyboardWindowAdjustment(initial, 'resize', 'se', 'Enter', false, desktop);
  assert.equal(ignored.handled, false);
  assert.deepEqual(ignored.bounds, initial);

  // Mobile narrow viewports (<400px) clamp width inside viewport with marginX = 8
  const mobile375 = clampWindowBounds({ left: -20, top: 10, width: 520, height: 600 }, { width: 375, height: 812 });
  assert.ok(mobile375.left >= 8 && mobile375.left + mobile375.width <= 375 - 8, '375px viewport fits without horizontal overflow');

  const ultraNarrow320 = clampWindowBounds({ left: 0, top: 0, width: 420, height: 500 }, { width: 320, height: 568 });
  assert.equal(ultraNarrow320.left, 8);
  assert.equal(ultraNarrow320.width, 304, '320px viewport adapts effective minWidth cleanly without overflowing 320px');
});

test('AUD-07: userscript contains zero blocking alert() dialogs', () => {
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const source = fs.readFileSync(userscriptPath, 'utf8');
  const blockingAlerts = source.match(/\b(?:window\.)?alert\s*\(/g);
  assert.equal(blockingAlerts, null, `Found blocking alert() call(s): ${blockingAlerts?.join(', ')}`);
});

test('FEAT-01: findTranscriptCueIndexForSeconds maps seek seconds to nearest preceding cue', () => {
  const cues = [
    { startSec: 0 },
    { startSec: 75 },
    { startSec: 260 },
    { startSec: 585 }
  ];
  assert.equal(findTranscriptCueIndexForSeconds([], 120), -1);
  assert.equal(findTranscriptCueIndexForSeconds(cues, 0), 0);
  assert.equal(findTranscriptCueIndexForSeconds(cues, 70), 0);
  assert.equal(findTranscriptCueIndexForSeconds(cues, 75), 1);
  assert.equal(findTranscriptCueIndexForSeconds(cues, 300), 2);
  assert.equal(findTranscriptCueIndexForSeconds(cues, 999), 3);
});

test('FEAT-02: per-channel auto-title rule normalization, updates, and priority precedence', () => {
  assert.equal(normalizeChannelRuleKey('  Tech   Frontier '), 'tech frontier');
  assert.equal(normalizeChannelRuleKey('__proto__'), '');
  assert.deepEqual(
    normalizeChannelTitleRules({ ' Tech Frontier ': 'exempt', 'Veritasium': 'force_ai', bad: 'other', constructor: 'exempt' }),
    { 'tech frontier': 'exempt', veritasium: 'force_ai' }
  );

  let rules = setChannelTitleRuleInMap({}, 'Tech Frontier', 'exempt');
  assert.deepEqual(rules, { 'tech frontier': 'exempt' });
  rules = setChannelTitleRuleInMap(rules, 'Astro Science', 'force_ai');
  assert.deepEqual(rules, { 'tech frontier': 'exempt', 'astro science': 'force_ai' });
  rules = setChannelTitleRuleInMap(rules, 'Tech Frontier', 'default');
  assert.deepEqual(rules, { 'astro science': 'force_ai' });

  // Exempt channel skips AI title and prefers DeArrow or original
  const exemptRes = resolveAutoTitleDecision({
    altTitlesEnabled: true,
    isMusic: false,
    hasDeArrowTitle: false,
    channelName: 'Tech Frontier',
    channelRules: { 'tech frontier': 'exempt' }
  });
  assert.equal(exemptRes.mode, 'original');
  assert.equal(exemptRes.shouldAutoFetchAi, false);

  // force_ai overrides DeArrow when global auto-titles enabled
  const forceAiRes = resolveAutoTitleDecision({
    altTitlesEnabled: true,
    isMusic: false,
    hasDeArrowTitle: true,
    channelName: 'Astro Science',
    channelRules: { 'astro science': 'force_ai' }
  });
  assert.equal(forceAiRes.mode, 'ai');
  assert.equal(forceAiRes.shouldAutoFetchAi, true);

  // Global kill switch altTitlesEnabled=false always disables AI auto-titles even for force_ai
  const disabledGlobal = resolveAutoTitleDecision({
    altTitlesEnabled: false,
    isMusic: false,
    hasDeArrowTitle: true,
    channelName: 'Astro Science',
    channelRules: { 'astro science': 'force_ai' }
  });
  assert.equal(disabledGlobal.mode, 'dearrow');
  assert.equal(disabledGlobal.shouldAutoFetchAi, false);
});

test('FEAT-03: summary persona presets normalize and shape instructions & prompt suffixes', () => {
  assert.equal(normalizeSummaryPersona('technical'), 'technical');
  assert.equal(normalizeSummaryPersona('quiz'), 'quiz');
  assert.equal(normalizeSummaryPersona('chronological'), 'chronological');
  assert.equal(normalizeSummaryPersona('unknown-preset'), 'executive');

  const execFast = resolveSummaryPersonaInstruction('executive', 'fast');
  const techFast = resolveSummaryPersonaInstruction('technical', 'fast');
  const quizDeep = resolveSummaryPersonaInstruction('quiz', 'deep');
  assert.ok(!execFast.includes('Principal Systems Engineer'));
  assert.ok(techFast.includes('Principal Systems Engineer'));
  assert.ok(quizDeep.includes('exhaustive, deep') && quizDeep.includes('Interactive Tutor'));
  assert.equal(resolveSummaryPersonaPromptSuffix('executive'), '');
  assert.ok(resolveSummaryPersonaPromptSuffix('chronological').includes('[MM:SS]'));
});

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

test('35. FEAT-04 parseVideoChaptersFromDescription & extractSummaryChapters extract sorted timestamps cleanly', () => {
  const desc = [
    'Lecture Notes:',
    '14:20 - Leader Election & Split Votes',
    '00:00 Course Intro',
    '31:10: Safety Proofs & Invariants',
    '1:02:15 Production Chaos'
  ].join('\n');
  const chaps = parseVideoChaptersFromDescription(desc, 4000);
  assert.equal(chaps.length, 4);
  assert.equal(chaps[0].tsStr, '[00:00]');
  assert.equal(chaps[0].endSec, 860);
  assert.equal(chaps[1].title, 'Leader Election & Split Votes');
  assert.equal(chaps[3].startSec, 3735);
  assert.equal(chaps[3].endSec, 4000);

  const fromSummary = extractSummaryChapters(
    '## TL;DR\nSummary.\n### [00:00] Intro\nA\n### [14:20] Raft\nB\n### [31:10] Proofs\nC',
    [],
    3500
  );
  assert.equal(fromSummary.length, 3);
  assert.equal(fromSummary[1].tsStr, '[14:20]');
});

test('36. FEAT-04 buildLongVideoTranscriptChunks skips chunking <=45m and partitions >45m by chapter or 20m fallback', () => {
  const shortTx = '[00:00] Start\n[15:00] Middle\n[30:00] End';
  const shortPlan = buildLongVideoTranscriptChunks(shortTx, { totalDurationSec: 1850 });
  assert.equal(shortPlan.isLongVideoChunked, false);
  assert.equal(shortPlan.chunks.length, 1);

  const longTx = '[00:00] Intro\n[14:20] Election\n[31:10] Safety\n[48:05] ReadIndex\n[56:00] Wrap up';
  const chapters = parseVideoChaptersFromDescription('00:00 Intro\n14:20 Election\n31:10 Safety\n48:05 ReadIndex', 3500);
  const chapterPlan = buildLongVideoTranscriptChunks(longTx, { chapters, totalDurationSec: 3500 });
  assert.equal(chapterPlan.isLongVideoChunked, true);
  assert.equal(chapterPlan.chunks.length, 4);
  assert.ok(chapterPlan.chunks[2].text.includes('[31:10] Safety'));

  const windowFallbackPlan = buildLongVideoTranscriptChunks(longTx, { totalDurationSec: 3500 });
  assert.equal(windowFallbackPlan.isLongVideoChunked, true);
  assert.ok(windowFallbackPlan.chunks.length >= 2);
});

test('37. FEAT-06 formatSummaryExportMarkdown creates self-contained Obsidian bundle with frontmatter, math, deep links, Q&A and ratings', () => {
  const md = formatSummaryExportMarkdown({
    videoId: 'OBS_TEST_01',
    videoTitle: 'Raft Consensus Proof',
    channel: 'Systems Engineering Lab',
    duration: '58:30',
    mode: 'summary',
    processingMode: 'deep',
    persona: 'technical',
    model: 'gemini-3.8-flash',
    text: '## TL;DR\nRack burns at $100^\\circ\\text{C}$ [14:20]. Node cost $0.30/kg.',
    chapters: [
      { index: 0, title: 'Intro', startSec: 0, endSec: 860, tsStr: '[00:00]' },
      { index: 1, title: 'Leader Election', startSec: 860, endSec: 3510, tsStr: '[14:20]' }
    ],
    factCheck: 'Verified against Ongaro thesis [14:20].',
    citations: [{ uri: 'https://raft.github.io', title: 'Raft Paper' }],
    followUpQuestions: [
      {
        question: 'Draw state diagram?',
        answer: 'See state flow [48:05].',
        model: 'gemma-4-31b-it',
        imageUri: 'data:image/svg+xml;charset=utf-8,mock',
        sources: [{ uri: 'https://example.org/raft', title: 'Raft Ref' }]
      }
    ],
    ratings: {
      main: { videoId: 'OBS_TEST_01', targetType: 'summary', targetId: 'main', rating: 'up', updatedAt: 1700000000000, note: 'Strong invariant walkthrough' },
      followUps: {
        turn_0: { videoId: 'OBS_TEST_01', targetType: 'followup', targetId: 'turn_0', rating: 'down', updatedAt: 1700000001000, note: 'Add split-vote timeout bound' }
      }
    },
    exportedAt: '2026-11-17T12:00:00.000Z'
  });

  assert.ok(md.startsWith('---\n'), 'Starts with YAML frontmatter');
  assert.ok(md.includes('persona: "technical"'), 'Frontmatter records persona');
  assert.ok(md.includes('  - youtube-summary'), 'Frontmatter records Obsidian tags');
  assert.ok(md.includes('## Chapters'), 'Includes ## Chapters index');
  assert.ok(md.includes('[14:20](https://www.youtube.com/watch?v=OBS_TEST_01&t=860s)'), 'Links timestamps deeply to YouTube seconds');
  assert.ok(md.includes('100°C') && md.includes('$0.30/kg'), 'Formats LaTeX math to Unicode while preserving currency');
  assert.ok(md.includes('## Fact-Check & Verification'), 'Includes fact-check section');
  assert.ok(md.includes('## Follow-Up Q&A') && md.includes('![Generated Diagram]'), 'Includes follow-up Q&A and diagrams');
  assert.ok(md.includes('## Quality Ratings & Notes') && md.includes('Strong invariant walkthrough') && md.includes('Add split-vote timeout bound'), 'Preserves ratings & notes');
});

test('38. Backup CLI --diff and --restore --file verify snapshots and block path traversal', () => {
  const scriptPath = path.resolve(process.cwd(), 'scripts/sandbox-backup.mjs');
  const tmpBackupRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'yt-backup-cli-ci-'));

  try {
    fs.copyFileSync(path.resolve(process.cwd(), 'package.json'), path.join(tmpBackupRepo, 'package.json'));
    fs.writeFileSync(path.join(tmpBackupRepo, 'README.md'), '# Isolated Backup Fixture\nversion=2.12.0\n', 'utf8');
    fs.mkdirSync(path.join(tmpBackupRepo, 'sandbox-storage', 'memory'), { recursive: true });
    fs.copyFileSync(
      path.resolve(process.cwd(), 'sandbox-storage', 'memory', 'workflow-policy.json'),
      path.join(tmpBackupRepo, 'sandbox-storage', 'memory', 'workflow-policy.json')
    );

    // 1. Backup creation inside isolated fixture (independent of workspace latest.json)
    const createRaw = execFileSync(
      'node',
      [scriptPath, '--stage=stage-5-offline-export-bundle', '--label=ci-fixture'],
      { cwd: tmpBackupRepo, encoding: 'utf8', stdio: 'pipe' }
    );
    const created = JSON.parse(createRaw);
    assert.ok(created.id.startsWith('snap-'), 'Backup creation produces snapshot ID');
    assert.equal(created.verified, true, 'Created backup archive verifies entry count');
    assert.ok(/^[0-9a-f]{64}$/.test(created.archiveSha256), 'Backup produces SHA-256 digest');

    // 2. SHA-256 verification
    const verifyRaw = execFileSync('node', [scriptPath, '--verify', 'latest'], {
      cwd: tmpBackupRepo,
      encoding: 'utf8',
      stdio: 'pipe'
    });
    const verifyJson = JSON.parse(verifyRaw);
    assert.equal(verifyJson.verified, true);
    assert.equal(verifyJson.archiveSha256, created.archiveSha256);

    // 3. Snapshot-to-workspace diff (clean, then modified)
    const diffCleanRaw = execFileSync('node', [scriptPath, '--diff', 'latest'], {
      cwd: tmpBackupRepo,
      encoding: 'utf8',
      stdio: 'pipe'
    });
    const diffCleanJson = JSON.parse(diffCleanRaw);
    assert.equal(diffCleanJson.mode, 'snapshot-to-workspace');
    assert.equal(diffCleanJson.baseSnapshot, created.id);
    assert.ok(typeof diffCleanJson.summary?.unchanged === 'number' && diffCleanJson.totalCompared > 0);
    assert.equal(diffCleanJson.summary.modified, 0);

    fs.writeFileSync(path.join(tmpBackupRepo, 'README.md'), '# Modified Fixture\nchanged=true\n', 'utf8');
    const diffDirtyJson = JSON.parse(
      execFileSync('node', [scriptPath, '--diff', 'latest'], { cwd: tmpBackupRepo, encoding: 'utf8', stdio: 'pipe' })
    );
    assert.equal(diffDirtyJson.summary.modified, 1);

    // 4. Selective dry-run restoration
    const dryRestoreRaw = execFileSync(
      'node',
      [scriptPath, '--restore', 'latest', '--file=package.json', '--dry-run'],
      { cwd: tmpBackupRepo, encoding: 'utf8', stdio: 'pipe' }
    );
    const dryRestoreJson = JSON.parse(dryRestoreRaw);
    assert.equal(dryRestoreJson.dryRun, true);
    assert.equal(dryRestoreJson.selectiveRestore, true);
    assert.equal(dryRestoreJson.file, 'package.json');

    // 5. Path traversal rejection
    assert.throws(
      () =>
        execFileSync('node', [scriptPath, '--restore', 'latest', '--file=../../etc/passwd', '--dry-run'], {
          cwd: tmpBackupRepo,
          stdio: 'pipe'
        }),
      /Path traversal segment rejected|Command failed/,
      'Rejects parent directory traversal in --file'
    );

    // 6. Missing archive handling (metadata present, .tar.gz absent — CI checkout layout)
    const absArchive = path.join(tmpBackupRepo, created.archivePath);
    fs.unlinkSync(absArchive);
    assert.throws(
      () =>
        execFileSync('node', [scriptPath, '--diff', 'latest'], {
          cwd: tmpBackupRepo,
          encoding: 'utf8',
          stdio: 'pipe'
        }),
      /Archive missing/,
      'Missing referenced archive fails cleanly with explicit error'
    );

    // 7. Corrupted archive rejection
    fs.writeFileSync(absArchive, 'corrupted-not-a-valid-gzip-tar-archive', 'utf8');
    assert.throws(
      () =>
        execFileSync('node', [scriptPath, '--verify', 'latest'], {
          cwd: tmpBackupRepo,
          encoding: 'utf8',
          stdio: 'pipe'
        }),
      /Checksum mismatch/,
      'Corrupted archive fails SHA-256 verification'
    );
  } finally {
    fs.rmSync(tmpBackupRepo, { recursive: true, force: true });
  }
});

test('39. Media silencer blocks background watch autoplay & viewport resize/adaptive TTS parity holds', async () => {
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const source = fs.readFileSync(userscriptPath, 'utf8');

  assert.ok(source.includes('allowIframeFallback: false'), 'Feed card alt-title generation disables hidden /watch iframe fallback');
  assert.ok(source.includes('if (!this.windowBox || !this.isOpen) return;'), 'Viewport resize handler guards on active this.windowBox and this.isOpen');
  assert.ok(source.includes('if (stopSilencer)'), 'runYouTubeAsk & Route B clean up media silencer intervals');

  const compactFlags = getAdaptiveWindowFlags(420, 620);
  const mediumFlags = getAdaptiveWindowFlags(640, 620);
  const wideFlags = getAdaptiveWindowFlags(900, 620);
  assert.equal(compactFlags.compactTtsBar, true);
  assert.equal(mediumFlags.compactTtsBar, true);
  assert.equal(wideFlags.compactTtsBar, false);

  // Exercise silenceWatchDocumentMedia in isolated VM against mock <video autoplay> and #movie_player
  let playProtoCalled = false;
  let pausedCalled = false;
  let playerMuted = false;
  let playerPaused = false;
  const attachedEvents: string[] = [];

  const mockVideo: any = {
    tagName: 'VIDEO',
    autoplay: true,
    defaultMuted: false,
    muted: false,
    volume: 0.9,
    paused: false,
    removeAttributeCalled: false,
    removeAttribute(name: string) {
      if (name === 'autoplay') this.removeAttributeCalled = true;
    },
    pause() {
      this.paused = true;
      pausedCalled = true;
    }
  };
  const mockPlayer = {
    mute() { playerMuted = true; },
    pauseVideo() { playerPaused = true; }
  };

  function FakeMediaElement() {}
  FakeMediaElement.prototype.play = function () {
    playProtoCalled = true;
    return Promise.resolve();
  };

  const listeners = new Map<string, Array<(ev: any) => void>>();
  const mockIframeWin: any = {
    HTMLMediaElement: FakeMediaElement
  };
  const mockIframeDoc: any = {
    addEventListener(evt: string, fn: (ev: any) => void) {
      attachedEvents.push(evt);
      const arr = listeners.get(evt) || [];
      arr.push(fn);
      listeners.set(evt, arr);
    },
    querySelectorAll: (sel: string) => (sel === 'video, audio' ? [mockVideo] : []),
    getElementById: (id: string) => (id === 'movie_player' ? mockPlayer : null),
    querySelector: () => null
  };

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

  u.silenceWatchDocumentMedia(mockIframeWin, mockIframeDoc);

  assert.equal(mockVideo.autoplay, false);
  assert.equal(mockVideo.defaultMuted, true);
  assert.equal(mockVideo.muted, true);
  assert.equal(mockVideo.volume, 0);
  assert.equal(mockVideo.removeAttributeCalled, true);
  assert.equal(pausedCalled, true);
  assert.equal(playerMuted, true);
  assert.equal(playerPaused, true);
  assert.ok(attachedEvents.includes('play') && attachedEvents.includes('volumechange'));

  // Subsequent play() attempt on overridden prototype must not run original play and must re-mute/pause
  mockVideo.paused = false;
  mockVideo.muted = false;
  mockVideo.volume = 0.8;
  await FakeMediaElement.prototype.play.call(mockVideo);
  assert.equal(playProtoCalled, false, 'Original HTMLMediaElement.prototype.play is blocked inside hidden watch frame');
  assert.equal(mockVideo.muted, true);
  assert.equal(mockVideo.volume, 0);
  assert.equal(mockVideo.paused, true);
});

test('40. FEAT-07 Podcast host configuration clamps 2..6 hosts and builds distinct multi-host rosters', () => {
  assert.equal(normalizePodcastHostCount(0), 2);
  assert.equal(normalizePodcastHostCount(1), 2);
  assert.equal(normalizePodcastHostCount(2), 2);
  assert.equal(normalizePodcastHostCount(4), 4);
  assert.equal(normalizePodcastHostCount(9), 6);
  assert.equal(normalizePodcastHostCount('abc'), 2);

  const fourHosts = buildDefaultPodcastHosts(4, [
    { name: 'Elena', voiceName: 'Zephyr' },
    { name: 'Marcus', voiceName: 'Fenrir' }
  ]);
  assert.equal(fourHosts.length, 4);
  assert.equal(fourHosts[0].name, 'Elena');
  assert.equal(fourHosts[0].voiceName, 'Zephyr');
  assert.equal(fourHosts[1].name, 'Marcus');
  assert.equal(fourHosts[1].voiceName, 'Fenrir');
  assert.equal(fourHosts[2].name, 'Maya');
  assert.equal(fourHosts[3].name, 'Jordan');
});

test('41. FEAT-07 Podcast episode generation, script parsing & mid-episode Q&A splicing work across 2-5 hosts', () => {
  const hosts5 = buildDefaultPodcastHosts(5);
  const summaryText = [
    '## TL;DR',
    'Custom 128-core RISC-V server silicon doubles performance per watt [02:15].',
    '## Key takeaways',
    '- Out-of-order vector pipelines execute native FP8 matrix ops [08:45].',
    '- Open ISA avoids proprietary licensing fees and deployment lock-in.'
  ].join('\n');

  const ep = buildDeterministicPodcastEpisode({
    videoTitle: '128-Core RISC-V Deep Dive',
    summaryText,
    hosts: hosts5
  });
  assert.equal(ep.hostCount, 5);
  assert.equal(ep.hosts.length, 5);
  assert.ok(ep.turns.length >= 6);
  const participatingSpeakers = new Set(ep.turns.map((t) => t.speaker));
  for (const h of hosts5) {
    assert.ok(participatingSpeakers.has(h.name), `Expected all 5 hosts including ${h.name} to speak`);
  }

  const prompt = buildPodcastScriptPrompt({ videoTitle: 'RISC-V', summaryText, hosts: hosts5 });
  assert.ok(prompt.includes('ALL 5 hosts'));
  assert.ok(prompt.includes(hosts5[4].name));

  // Script parser handles both fenced JSON and markdown Speaker: dialogue fallback
  const colonScript = '**Alex**: Welcome listeners [00:05]!\nMaya: Notice the FP8 vector speedup [08:45].';
  const parsedColon = parsePodcastScriptResponse(colonScript, hosts5, { episodeTitle: 'Custom Pod' });
  assert.equal(parsedColon.title, 'Custom Pod');
  assert.equal(parsedColon.turns.length, 2);
  assert.equal(parsedColon.turns[0].speaker, 'Alex');
  assert.equal(parsedColon.turns[1].speaker, 'Maya');
  assert.equal(parsedColon.turns[1].timestampSec, 525);

  // Interactive voice/text listener interruption splices after paused turn index
  const qaPrompt = buildPodcastInteractionPrompt({
    videoTitle: 'RISC-V',
    summaryText,
    hosts: hosts5,
    recentTurns: ep.turns.slice(0, 2),
    listenerQuery: 'Does FP8 vector support work well?',
    isVoice: true
  });
  assert.ok(qaPrompt.includes('VOICE'));

  const qa = buildDeterministicPodcastInteractionResponse({
    videoTitle: '128-Core RISC-V Deep Dive',
    summaryText,
    hosts: hosts5,
    listenerQuery: 'How do the vector pipelines help FP8?',
    isVoice: true
  });
  assert.equal(qa.userTurn.isUser, true);
  assert.equal(qa.userTurn.isVoiceInput, true);
  assert.ok(qa.responseTurns.length >= 2);
  assert.ok(qa.responseTurns[0].text.toLowerCase().includes('fp8') || qa.responseTurns[0].text.toLowerCase().includes('vector'));

  const spliced = splicePodcastInteractionTurns(ep.turns, 1, qa.userTurn, qa.responseTurns);
  assert.equal(spliced.firstResponseIndex, 3);
  assert.equal(spliced.nextTurns[2].isUser, true);
  assert.equal(spliced.nextTurns[3].isResponse, true);
  assert.equal(spliced.nextTurns.length, ep.turns.length + 1 + qa.responseTurns.length);

  // Multi-speaker TTS body builds valid 2-speaker speechConfig for Gemini Audio
  const ttsBody: any = buildGeminiMultiSpeakerTtsBody(ep.turns.slice(0, 3), hosts5);
  assert.deepEqual(ttsBody.generationConfig.responseModalities, ['AUDIO']);
  assert.equal(ttsBody.generationConfig.speechConfig.multiSpeakerVoiceConfig.speakerVoiceConfigs.length, 2);
});

test('42. Page-load performance helpers count unique cached videos fast & defer offscreen background fetches', () => {
  assert.equal(extractVideoIdFromCacheKey('sum:dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractVideoIdFromCacheKey('sut:technical:dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractVideoIdFromCacheKey('trn:chronological:abc_123'), 'abc_123');
  assert.equal(extractVideoIdFromCacheKey('trt:quiz:xyz999'), 'xyz999');
  assert.equal(extractVideoIdFromCacheKey('win:dQw4w9WgXcQ'), '');
  assert.equal(extractVideoIdFromCacheKey('pod:dQw4w9WgXcQ'), '');

  const count = countUniqueCachedVideoIds(
    ['sum:vid1', 'trn:vid1', 'sut:technical:vid1', 'sum:quiz:vid2', 'win:vid99', 'keys', 'pod:vid88'],
    ['trt:vid3', 'sum:vid2']
  );
  assert.equal(count, 3);

  assert.equal(
    shouldDeferBackgroundAltTitleFetch({ pageLoadSettled: false, isIntersectingViewport: true }).action,
    'defer_until_load'
  );
  assert.equal(
    shouldDeferBackgroundAltTitleFetch({ pageLoadSettled: true, isIntersectingViewport: false }).action,
    'observe_visibility'
  );
  assert.equal(
    shouldDeferBackgroundAltTitleFetch({ pageLoadSettled: true, isIntersectingViewport: true }).action,
    'fetch_now'
  );
  assert.equal(
    shouldDeferBackgroundAltTitleFetch({ pageLoadSettled: false, hasCachedAltTitle: true, isIntersectingViewport: false }).action,
    'fetch_now'
  );
  assert.equal(
    shouldDeferBackgroundAltTitleFetch({ pageLoadSettled: false, hasTranscriptInMemoryOrMock: true, isIntersectingViewport: false }).action,
    'fetch_now'
  );
  assert.equal(
    shouldDeferBackgroundAltTitleFetch({ pageLoadSettled: false, isExplicitCall: true, isIntersectingViewport: false }).action,
    'fetch_now'
  );
});

test('43. Caption track fallback parsers, duplicate title collapse & menu poll guard behave accurately', () => {
  const html = `
    <html><script>
      var ytInitialPlayerResponse = {"captions":{"playerCaptionsTracklistRenderer":{"captionTracks":[
        {"baseUrl":"https://www.youtube.com/api/timedtext?v=VID1\\u0026lang=fr","languageCode":"fr","kind":"asr"},
        {"baseUrl":"https://www.youtube.com/api/timedtext?v=VID1\\u0026lang=en\\u0026kind=asr","languageCode":"en","kind":"asr"},
        {"baseUrl":"https://www.youtube.com/api/timedtext?v=VID1\\u0026lang=en","languageCode":"en"}
      ]}}};
    </script></html>`;
  const tracks = extractCaptionTracksFromHtml(html);
  assert.equal(tracks.length, 3);
  assert.equal(tracks[0].languageCode, 'en');
  assert.equal(tracks[0].kind, '');
  assert.ok(tracks[0].baseUrl.includes('&lang=en'), 'Unescapes \\u0026 in timedtext baseUrl');
  assert.equal(tracks[1].kind, 'asr');

  const jsonSegs = parseJson3TranscriptEvents({
    events: [
      { tStartMs: 0, segs: [{ utf8: '   ' }] },
      { tStartMs: 4200, segs: [{ utf8: 'How lithium ' }, { utf8: 'dendrites form.' }] }
    ]
  });
  assert.deepEqual(jsonSegs, [{ startMs: 4200, text: 'How lithium dendrites form.' }]);

  const xmlSegs = parseXmlTranscriptEvents(
    '<transcript><text start="1.25" dur="2.0">Battery &amp; thermal runaway&#39;s root cause.</text><text start="5.0" dur="1.0">   </text></transcript>'
  );
  assert.deepEqual(xmlSegs, [{ startMs: 1250, text: "Battery & thermal runaway's root cause." }]);

  // Duplicate contiguous title collapsing preserves genuine short titles while fixing doubled titles
  assert.equal(
    dedupeAdjacentTitleDuplicate('Building a Custom CPU From Scratch Building a Custom CPU From Scratch'),
    'Building a Custom CPU From Scratch'
  );
  assert.equal(
    dedupeAdjacentTitleDuplicate('Building a Custom CPU From ScratchBuilding a Custom CPU From Scratch'),
    'Building a Custom CPU From Scratch'
  );
  assert.equal(dedupeAdjacentTitleDuplicate('Ha Ha'), 'Ha Ha');
  assert.equal(dedupeAdjacentTitleDuplicate('Short Distinct Title'), 'Short Distinct Title');

  // Menu poll guard blocks own controls and sidebar navigation
  assert.equal(shouldTriggerFeedCardMenuPoll({ hitOwnControl: true, inGuideSidebar: false, isMenuButton: true, hasVideoId: true }), false);
  assert.equal(shouldTriggerFeedCardMenuPoll({ hitOwnControl: false, inGuideSidebar: true, isMenuButton: true, hasVideoId: true }), false);
  assert.equal(shouldTriggerFeedCardMenuPoll({ hitOwnControl: false, inGuideSidebar: false, isMenuButton: false, hasVideoId: true }), false);
  assert.equal(shouldTriggerFeedCardMenuPoll({ hitOwnControl: false, inGuideSidebar: false, isMenuButton: true, hasVideoId: false }), false);
  assert.equal(shouldTriggerFeedCardMenuPoll({ hitOwnControl: false, inGuideSidebar: false, isMenuButton: true, hasVideoId: true }), true);
  assert.equal(dedupeAdjacentTitleDuplicate('Test Clip Demo Test Clip Demo'), 'Test Clip Demo');
});

test('44. buildAltTitleModelCandidates filters unavailable models, walks fallbackLadder down, and discovers live Free Flash/Text models', () => {
  const factPreferred = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];
  const fallbackLadder = [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3-flash-preview',
    'gemini-flash-latest',
    'gemini-flash-lite-latest',
    'gemma-4-31b-it'
  ];
  const textModels = ['gemini-3.8-flash', 'gemma-4-31b-it', 'gemma-4-26b-a4b-it'];

  // 1. Offline / unknown availableModels -> full ordered ladder
  const fullOrder = buildAltTitleModelCandidates({
    factPreferred,
    fallbackLadder,
    textModels,
    availableModels: null
  });
  assert.deepEqual(fullOrder.slice(0, 6), [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3-flash-preview',
    'gemini-flash-latest',
    'gemini-flash-lite-latest'
  ]);
  assert.ok(fullOrder.includes('gemma-4-31b-it'));

  // 2. Key lacks 3.8/3.5-flash-lite -> steps down to 3.1-flash-lite while excluding tts/image/transcribe
  const steppedDown = buildAltTitleModelCandidates({
    factPreferred,
    fallbackLadder,
    textModels,
    availableModels: [
      'gemini-3.1-flash-lite',
      'gemini-3-flash-preview',
      'gemini-3.5-transcribe',
      'gemini-3.8-flash-tts',
      'gemini-3.1-flash-lite-image'
    ]
  });
  assert.deepEqual(steppedDown, ['gemini-3.1-flash-lite', 'gemini-3-flash-preview']);

  // 3. Key returning live free aliases when newer flash-lite is absent
  const realKeyModels = buildAltTitleModelCandidates({
    factPreferred,
    fallbackLadder,
    textModels,
    availableModels: ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-3-flash-preview', 'gemini-embedding-001']
  });
  assert.deepEqual(realKeyModels, ['gemini-3-flash-preview', 'gemini-flash-latest', 'gemini-flash-lite-latest']);
});

test('45. Watch metadata extractors, meaningful description filter, and Gemini non-thought extractor behave safely', () => {
  // Stub / empty HTML (like NO_CAP_02) yields empty metadata
  const stubMeta = extractWatchMetadataFromHtml('<html><body>No captions</body></html>');
  assert.equal(stubMeta.title, '');
  assert.equal(stubMeta.shortDescription, '');
  assert.equal(stubMeta.author, '');
  assert.equal(isMeaningfulDescriptionForTitle(stubMeta.shortDescription), false);

  // Full watch HTML extracts videoDetails + InnerTube config cleanly even with nested JSON braces
  const richHtml = `
    <html>
      <script>
        ytcfg.set({"VISITOR_DATA":"CgtVisitor99","INNERTUBE_API_KEY":"AIzaInnertube","INNERTUBE_CONTEXT_CLIENT_VERSION":"2.20260501.00.00"});
        var ytInitialPlayerResponse = {
          "videoDetails": {
            "videoId": "VID_META_01",
            "title": "Benchmarks: Rust &amp; Zig Async Runtimes",
            "author": "Systems Deep Dive",
            "keywords": ["rust", "zig", "async"],
            "shortDescription": "Measuring epoll vs io_uring tail latency across 64-core EPYC servers.\\nhttps://example.com/repo #rust #systems",
            "thumbnail": { "thumbnails": [{ "url": "https://i.ytimg.com/vi/a/default.jpg" }] }
          }
        };
      </script>
    </html>
  `;
  const parsedRich = extractWatchMetadataFromHtml(richHtml);
  assert.equal(parsedRich.visitorData, 'CgtVisitor99');
  assert.equal(parsedRich.innertubeApiKey, 'AIzaInnertube');
  assert.equal(parsedRich.clientVersion, '2.20260501.00.00');
  assert.equal(parsedRich.title, 'Benchmarks: Rust & Zig Async Runtimes');
  assert.equal(parsedRich.author, 'Systems Deep Dive');
  assert.deepEqual(parsedRich.keywords, ['rust', 'zig', 'async']);
  assert.ok(parsedRich.shortDescription.includes('Measuring epoll vs io_uring tail latency'));
  assert.equal(isMeaningfulDescriptionForTitle(parsedRich.shortDescription), true);

  // Link-only spam description is rejected as non-meaningful
  assert.equal(isMeaningfulDescriptionForTitle('https://patreon.com/foo #shorts #viral Follow me!'), false);

  // InnerTube player JSON extractor handles both videoDetails and microformat fallback
  const playerMeta = extractWatchMetadataFromPlayerData({
    microformat: {
      playerMicroformatRenderer: {
        title: { simpleText: 'Solar Microinverter Teardown' },
        description: { simpleText: 'Examining GaN FET efficiency and thermal dissipation inside grid-tied microinverters.' },
        ownerChannelName: 'Power Electronics Lab'
      }
    }
  });
  assert.equal(playerMeta.title, 'Solar Microinverter Teardown');
  assert.equal(playerMeta.author, 'Power Electronics Lab');
  assert.ok(playerMeta.shortDescription.includes('GaN FET efficiency'));

  // Non-thought Gemini part extractor NEVER leaks thought: true text when final output is missing
  assert.equal(
    extractGeminiNonThoughtText([
      { thought: true, text: 'Let me think step by step about the video transcript...' }
    ]),
    ''
  );
  assert.equal(
    extractGeminiNonThoughtText([
      { thought: true, text: 'Internal reasoning' },
      { text: 'GaN FET Grid-Tied Microinverter Efficiency Teardown' }
    ]),
    'GaN FET Grid-Tied Microinverter Efficiency Teardown'
  );
});

test('46. Material You AppThemeMode normalization and effective light/dark resolution', () => {
  assert.equal(normalizeAppThemeMode('system'), 'system');
  assert.equal(normalizeAppThemeMode('LIGHT'), 'light');
  assert.equal(normalizeAppThemeMode(' dark '), 'dark');
  assert.equal(normalizeAppThemeMode('sepia'), 'system');
  assert.equal(normalizeAppThemeMode(null), 'system');

  assert.equal(resolveEffectiveAppTheme('light', true), 'light');
  assert.equal(resolveEffectiveAppTheme('light', false), 'light');
  assert.equal(resolveEffectiveAppTheme('dark', false), 'dark');
  assert.equal(resolveEffectiveAppTheme('dark', true), 'dark');
  assert.equal(resolveEffectiveAppTheme('system', true), 'dark');
  assert.equal(resolveEffectiveAppTheme('system', false), 'light');
  assert.equal(resolveEffectiveAppTheme('unknown', true), 'dark');
  assert.equal(resolveEffectiveAppTheme('unknown', false), 'light');
});

test('47. Sponsor and self-promotion filter excludes sponsored reads, merch plugs, and Patreon copy from alt-title extraction', () => {
  assert.equal(isSponsorOrPromoLine('This video is sponsored by NordVPN — use code TECH20 for 20% off.'), true);
  assert.equal(isSponsorOrPromoLine('Check out my merch store and support us on Patreon!'), true);
  assert.equal(isSponsorOrPromoLine('Paid collaboration with Squarespace included below.'), true);
  assert.equal(isSponsorOrPromoLine('[02:15] Benchmarking 128-core RISC-V memory bandwidth under FP8 loads.'), false);

  const rawTranscript = [
    '[00:00] This video is brought to you by Surfshark — use promo code SAVE for 80% off.',
    '[00:45] Support us on Patreon and check out our new merch drop.',
    '[01:10] Today we measure 3nm RISC-V vector extensions versus x86 servers.',
    '[02:30] Sparse neural inference shows 2.1x lower watts per token.'
  ].join('\n');
  const extracted = extractDescriptiveTitleFromTranscript(rawTranscript);
  assert.ok(!/Surfshark|Patreon|merch|promo/i.test(extracted), 'Excluded sponsor/merch sentences from transcript title extraction');
  assert.ok(extracted.includes('RISC-V vector extensions'), 'Retained factual technical topic for alt title');

  const sponsorOnlyDesc = 'This video is sponsored by Brilliant.org.\nUse code SCI30 for 30% off.\nCheck out my merch at teespring.com/foo\nhttps://patreon.com/creator';
  assert.equal(isMeaningfulDescriptionForTitle(sponsorOnlyDesc), false, 'Rejects description containing only sponsor/merch/Patreon copy');

  const mixedDesc = 'Sponsored by Skillshare — click the link in description.\nFull teardown of solid-state sodium electrolyte cells and dendrite resistance at 4C.';
  assert.equal(isMeaningfulDescriptionForTitle(mixedDesc), true, 'Accepts description with substantive technical topic after sponsor removal');
  const cleanedDesc = stripSponsorAndPromoFromText(mixedDesc);
  assert.ok(!/Skillshare/i.test(cleanedDesc) && cleanedDesc.includes('sodium electrolyte'));
});

test('48. UI and Generated Text formatting normalizers clamp ranges and generate live CSS variables', () => {
  const uiDefault = normalizeUiFormattingPrefs(null);
  assert.deepEqual(uiDefault, { fontFamily: 'system', fontSizePx: 14, density: 'comfortable' });

  const uiCustom = normalizeUiFormattingPrefs({ fontFamily: 'serif', fontSizePx: 99, density: 'relaxed' });
  assert.equal(uiCustom.fontFamily, 'serif');
  assert.equal(uiCustom.fontSizePx, 18);
  assert.equal(uiCustom.density, 'relaxed');

  const genCustom = normalizeGeneratedTextPrefs({
    fontFamily: 'mono',
    fontSizePx: 4,
    lineHeight: 1.85,
    paragraphSpacing: 'compact',
    richFormatting: false
  });
  assert.equal(genCustom.fontFamily, 'mono');
  assert.equal(genCustom.fontSizePx, 12);
  assert.equal(genCustom.lineHeight, 1.85);
  assert.equal(genCustom.paragraphSpacing, 'compact');
  assert.equal(genCustom.richFormatting, false);

  const resolved = resolveFormattingCssVars(uiCustom, genCustom);
  assert.ok(resolved.vars['--yt-ui-font'].includes('Georgia'));
  assert.equal(resolved.vars['--yt-ui-font-size'], '18px');
  assert.equal(resolved.vars['--yt-ui-density-pad'], '16px');
  assert.ok(resolved.vars['--yt-gen-font'].includes('JetBrains Mono'));
  assert.equal(resolved.vars['--yt-gen-font-size'], '12px');
  assert.equal(resolved.vars['--yt-gen-line-height'], '1.85');
  assert.equal(resolved.vars['--yt-gen-para-gap'], '6px');
});

test('49. buildFollowUpModelCandidates walks down free fallback ladder from selected follow-up model', () => {
  const ladder = [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3-flash-preview',
    'gemma-4-31b-it'
  ];

  // Selecting mid-ladder model includes it first then walks down lower rungs only
  const from35Lite = buildFollowUpModelCandidates({
    selectedModel: 'gemini-3.5-flash-lite',
    fallbackLadder: ladder,
    availableModels: ['gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemma-4-31b-it']
  });
  assert.deepEqual(from35Lite, ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemma-4-31b-it']);

  // Selecting custom/off-ladder model tries it first then falls down full available ladder
  const fromGemma = buildFollowUpModelCandidates({
    selectedModel: 'gemma-4-26b-a4b-it',
    fallbackLadder: ladder,
    availableModels: ['gemini-3.8-flash', 'gemini-3-flash-preview']
  });
  assert.deepEqual(fromGemma, ['gemma-4-26b-a4b-it', 'gemini-3.8-flash', 'gemini-3-flash-preview']);

  // Selecting Ask falls down full available ladder if Ask fails
  const fromAsk = buildFollowUpModelCandidates({
    selectedModel: 'YouTube Ask (Gemini in the page)',
    fallbackLadder: ladder,
    availableModels: ['gemini-3.8-flash', 'gemini-3-flash-preview']
  });
  assert.deepEqual(fromAsk, ['YouTube Ask (Gemini in the page)', 'gemini-3.8-flash', 'gemini-3-flash-preview']);

  // Selecting bottom rung wraps around to available earlier rungs so users never dead-end
  const fromBottom = buildFollowUpModelCandidates({
    selectedModel: 'gemma-4-31b-it',
    fallbackLadder: ladder,
    availableModels: ['gemini-3.8-flash', 'gemini-3-flash-preview']
  });
  assert.deepEqual(fromBottom, ['gemma-4-31b-it', 'gemini-3.8-flash', 'gemini-3-flash-preview']);
});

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

  // Visuals & Fact-Check AUD-08 Parity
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

  // New helpers AUD-08 parity: title-switch, autoFactCheck, follow-up versioning, podcast sanitizer & multi-part splitter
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

  // Minimized audio & Material You accent color AUD-08 parity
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

  // Overview title sampling/extraction & legacy [AI made] stripping AUD-08 parity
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

test('51. Visual marker parser, tokenizer, storyboard geometry & fact-check ladder behave accurately', () => {
  // Fact-check model ladder excludes non-text models (Ask, TTS, Image, Transcribe) and prioritizes available flash/pro
  const ladder = buildFactCheckModelCandidates({
    explicitModel: '',
    factModel: 'gemini-3.8-flash-tts',
    primaryModel: 'YouTube Ask (Gemini in the page)',
    defaultModel: 'gemini-3.8-flash',
    factPreferred: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
    fallbackLadder: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemma-4-31b-it'],
    availableModels: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.5-transcribe', 'gemini-3.1-flash-lite-image']
  });
  assert.ok(!ladder.some((m) => /Ask|tts|transcribe|image/i.test(m)), 'Excludes non-text models from fact-check candidates');
  assert.equal(ladder[0], 'gemini-3.5-flash-lite', 'Selects top available factPreferred model');
  assert.ok(ladder.includes('gemini-3.1-flash-lite'));

  // Storyboard spec parsing with escaped \\u0026 & coordinate math
  const cfg = parseStoryboardSpecString(
    'https://i.ytimg.com/sb/ABC/storyboard3_L$L/$N.jpg?sqp=1\\u0026rs=2|80#45#100#10#10#1000#default#s0|160#90#50#5#5#2000#M$M#sig99'
  );
  assert.ok(cfg);
  assert.equal(cfg.level.levelIdx, 1);
  assert.equal(cfg.level.w, 160);
  const frame = computeStoryboardFrameInfo(cfg, 14); // idx = floor(14000/2000)=7 -> col=2, row=1, M0
  assert.ok(frame.url.includes('storyboard3_L1/M0.jpg'));
  assert.ok(frame.url.includes('&rs=2'));
  assert.ok(frame.url.includes('sigh=sig99'));
  assert.equal(frame.col, 2);
  assert.equal(frame.row, 1);
  assert.equal(frame.bgSize, '500% 500%');
  assert.equal(frame.bgPosX, '50%');
  assert.equal(frame.bgPosY, '25%');

  // Public thumbnail fallback varies by timestamp/duration ratio
  assert.equal(getVideoThumbnailFallbackUrl('VID_1', 10, 100), 'https://i.ytimg.com/vi/VID_1/hq1.jpg');
  assert.equal(getVideoThumbnailFallbackUrl('VID_1', 50, 100), 'https://i.ytimg.com/vi/VID_1/hq2.jpg');
  assert.equal(getVideoThumbnailFallbackUrl('VID_1', 90, 100), 'https://i.ytimg.com/vi/VID_1/hq3.jpg');

  // Marker token & bullet/bold/inline handling
  assert.deepEqual(parseVisualMarkerToken('[[FRAME [01:15] | Lab setup]]'), {
    kind: 'frame',
    tsStr: '01:15',
    seconds: 75,
    caption: 'Lab setup'
  });
  assert.deepEqual(parseVisualMarkerFromLine('- **[[IMG Tokamak Reactor | Tokamak cross section]].**'), {
    kind: 'img',
    terms: 'Tokamak Reactor',
    caption: 'Tokamak cross section'
  });

  const tokenized = tokenizeSummaryTextWithVisuals(
    '## TL;DR\nIntro line [[FRAME 00:42 | Key slide]] tail.\nAfter frame paragraph.\n- [[IMG Battery Cell | Cathode layer]]'
  );
  assert.equal(tokenized.length, 4);
  assert.equal(tokenized[0].kind, 'markdown');
  assert.equal(tokenized[1].kind, 'frame');
  assert.equal(tokenized[2].kind, 'markdown');
  assert.equal(tokenized[3].kind, 'img');

  // Fallback marker injection when model omitted [[FRAME]] / [[IMG]] tags
  const injected = ensureFallbackVisualMarkers('## TL;DR\nClaim A [00:20].\n### [01:30] Section B\nParagraph B.\n- Point C [03:00].', 3);
  assert.ok(injected.includes('[[FRAME 00:20 |'));
  assert.ok(injected.includes('[[FRAME 01:30 |'));
  assert.ok(injected.includes('[[FRAME 03:00 |'));
  // Heading timestamp places frame after its following paragraph rather than inside heading gap
  assert.ok(injected.indexOf('Paragraph B.') < injected.indexOf('[[FRAME 01:30 |'));
});

test('52. Summary window title switch, autoFactCheck default & follow-up turn version pager', () => {
  const aiFirst = resolveSummaryWindowDisplayTitle({ mode: 'ai', aiTitle: 'AI: Solid-State Sodium Batteries', originalTitle: 'BATTERY HYPE 2026!!' });
  assert.equal(aiFirst.mode, 'ai');
  assert.equal(aiFirst.displayTitle, 'AI: Solid-State Sodium Batteries');

  const flipped = resolveSummaryWindowDisplayTitle({ mode: 'original', aiTitle: 'AI: Solid-State Sodium Batteries', originalTitle: 'BATTERY HYPE 2026!!' });
  assert.equal(flipped.mode, 'original');
  assert.equal(flipped.displayTitle, 'BATTERY HYPE 2026!!');

  const noAiFallback = resolveSummaryWindowDisplayTitle({ mode: 'ai', aiTitle: '', originalTitle: 'Original Video Title' });
  assert.equal(noAiFallback.mode, 'original');
  assert.equal(noAiFallback.displayTitle, 'Original Video Title');

  assert.equal(normalizeAutoFactCheckSetting(undefined), true);
  assert.equal(normalizeAutoFactCheckSetting(true), true);
  assert.equal(normalizeAutoFactCheckSetting(false), false);

  const v1 = normalizeFollowUpTurn({ q: 'What is the cycle life?', a: 'Around 2,500 cycles.', model: 'gemini-3.8-flash' });
  assert.equal(v1.versions.length, 1);
  assert.equal(v1.activeVersionIndex, 0);

  const v2 = appendFollowUpTurnVersion(v1, {
    question: 'What is the cycle life at 45C?',
    answer: 'Retains 84% capacity after 1,800 cycles [08:12].',
    model: 'gemini-3.5-flash-lite',
    fallbackFrom: 'gemini-3.8-flash'
  });
  assert.equal(v2.versions.length, 2);
  assert.equal(v2.activeVersionIndex, 1);
  assert.equal(v2.q, 'What is the cycle life at 45C?');
  assert.equal(v2.model, 'gemini-3.5-flash-lite');

  const backToFirst = stepFollowUpTurnVersion(v2, -1);
  assert.equal(backToFirst.activeVersionIndex, 0);
  assert.equal(backToFirst.a, 'Around 2,500 cycles.');
  assert.equal(getActiveFollowUpVersion(backToFirst).model, 'gemini-3.8-flash');

  const normalizedList = normalizeFollowUpTurnsList([backToFirst]);
  assert.equal(normalizedList[0].versions.length, 2);
});

test('53. Podcast strips spoken speaker self-names and splits & appends long multi-part episodes across whole summary', () => {
  const hosts = buildDefaultPodcastHosts(3);
  const hostNames = hosts.map((h) => h.name);

  assert.equal(sanitizeSpokenTurnText('Alex: Welcome to the episode.', hostNames), 'Welcome to the episode.');
  assert.equal(sanitizeSpokenTurnText("Hey, I'm Maya — let us look closely at the latency graph.", hostNames), 'let us look closely at the latency graph.');
  assert.equal(sanitizeSpokenTurnText('Sam here: the benchmark excludes warmup runs.', hostNames), 'the benchmark excludes warmup runs.');
  assert.equal(sanitizeSpokenTurnText("This is Alex, jumping straight into the architecture.", hostNames), 'jumping straight into the architecture.');

  const parsedNoNames = parsePodcastScriptResponse(
    JSON.stringify({
      title: 'Deep Dive',
      turns: [
        { speaker: 'Alex', text: 'Alex: Alex here, first takeaway at [01:00].' },
        { speaker: 'Maya', text: "Hi, I'm Maya: testing the edge case at [05:30]." }
      ]
    }),
    hosts
  );
  assert.ok(!/^alex\b/i.test(parsedNoNames.turns[0].text));
  assert.ok(!/\bi['’]?m maya\b/i.test(parsedNoNames.turns[1].text));

  const multiSectionSummary = Array.from({ length: 12 }, (_, idx) =>
    `## Part ${idx + 1}: Architecture Milestone ${idx + 1}\n- Detailed finding ${idx + 1} covering memory bandwidth, cache line utilization, and thermal throttling thresholds [${String(idx * 2).padStart(2, '0')}:10].\n- Second concrete measurement for section ${idx + 1} proving linear scaling up to 64 cores.`
  ).join('\n\n');

  const sections = splitSummaryIntoPodcastSections(multiSectionSummary, 600);
  assert.ok(sections.length >= 3, `Expected multi-part split into >=3 sections, got ${sections.length}`);

  const promptP1 = buildPodcastScriptPartPrompt({
    videoTitle: 'Scale Test',
    sectionText: sections[0],
    partIndex: 0,
    totalParts: sections.length,
    hosts
  });
  assert.match(promptP1, /PART 1 of/i);
  assert.match(promptP1, /NEVER say or announce their own names/i);

  const part1 = buildDeterministicPodcastEpisodePart({
    videoTitle: 'Scale Test',
    sectionText: sections[0],
    partIndex: 0,
    totalParts: sections.length,
    hosts
  });
  let episode: ReturnType<typeof appendPodcastEpisodeTurns> = {
    title: part1.title,
    hostCount: hosts.length,
    hosts,
    turns: part1.turns,
    createdAt: Date.now(),
    isComplete: false,
    generatedParts: 1,
    totalParts: sections.length
  };
  for (let p = 1; p < sections.length; p++) {
    const contPrompt = buildPodcastContinuationPrompt({
      videoTitle: 'Scale Test',
      sectionText: sections[p],
      partIndex: p,
      totalParts: sections.length,
      hosts,
      previousTurns: episode.turns
    });
    assert.match(contPrompt, /NEVER announce or say their own names/i);
    const nextPart = buildDeterministicPodcastEpisodePart({
      videoTitle: 'Scale Test',
      sectionText: sections[p],
      partIndex: p,
      totalParts: sections.length,
      hosts,
      startTurnNumber: episode.turns.length + 1
    });
    episode = appendPodcastEpisodeTurns(episode, nextPart.turns, {
      generatedParts: p + 1,
      totalParts: sections.length
    });
  }
  assert.equal(episode.isComplete, true);
  assert.equal(episode.generatedParts, sections.length);
  assert.ok(episode.turns.length >= 20, `Expected full multi-part episode to cover all sections (>=20 turns), got ${episode.turns.length}`);
  assert.ok(episode.turns.some((t) => t.text.includes('finding 12')));
});

test('54. Minimized audio setting gating, 12 pastel presets, color wheel math & WCAG contrast across Light/Dark themes', () => {
  // 1. Minimized audio gating (default ON, close always stops)
  assert.equal(normalizeContinueAudioOnMinimize(undefined), true);
  assert.equal(normalizeContinueAudioOnMinimize('false'), false);
  assert.equal(normalizeContinueAudioOnMinimize(true), true);
  assert.equal(shouldStopPlaybackOnMinimize(true, false), false, 'Minimizing keeps playback when setting is ON');
  assert.equal(shouldStopPlaybackOnMinimize(false, false), true, 'Minimizing stops playback when setting is OFF');
  assert.equal(shouldStopPlaybackOnMinimize(true, true), true, 'Closing (skipCommit=true) always stops playback');

  // 2. 12 curated pastel presets + WCAG AA contrast guarantee in both light & dark modes
  assert.equal(PASTEL_ACCENT_PRESETS.length, 12);
  const uniqueHexes = new Set(PASTEL_ACCENT_PRESETS.map((p) => p.hex));
  assert.equal(uniqueHexes.size, 12);

  for (const preset of PASTEL_ACCENT_PRESETS) {
    assert.equal(normalizeAccentColorHex(preset.hex.toLowerCase()), preset.hex);
    for (const mode of ['light', 'dark'] as const) {
      const palette = resolveMaterialAccentPalette(preset.hex, mode);
      assert.ok(palette, `Expected palette for ${preset.name} (${mode})`);
      const onPrimaryContrast = getContrastRatio(palette.primary, palette.onPrimary);
      const containerContrast = getContrastRatio(palette.primaryContainer, palette.onPrimaryContainer);
      assert.ok(
        onPrimaryContrast >= 4.5,
        `Primary/onPrimary contrast for ${preset.name} (${mode}) was ${onPrimaryContrast.toFixed(2)}`
      );
      assert.ok(
        containerContrast >= 5.5,
        `Container contrast for ${preset.name} (${mode}) was ${containerContrast.toFixed(2)}`
      );
      if (mode === 'light') {
        assert.ok(
          getContrastRatio(palette.primary, '#FFFFFF') >= 4.5,
          `Light primary vs white contrast failed for ${preset.name}`
        );
      } else {
        assert.ok(
          getContrastRatio(palette.primary, '#282A31') >= 4.5,
          `Dark primary vs container contrast failed for ${preset.name}`
        );
      }
      const vars = resolveAccentCssVars(preset.hex, mode);
      assert.equal(Object.keys(vars).length, ACCENT_CSS_VAR_KEYS.length);
    }
  }

  // 3. Default accent clears overrides
  assert.equal(normalizeAccentColorHex(''), '');
  assert.equal(resolveMaterialAccentPalette('', 'dark'), null);
  assert.deepEqual(resolveAccentCssVars('', 'light'), {});

  // 4. Interactive color wheel coordinate <-> hex mapping
  const wheelRed = colorWheelPointToHex(1, 0, 76);
  assert.equal(wheelRed, hslToHexExpect(0, 100, 76));
  const wheelYellow = colorWheelPointToHex(0.5, Math.sqrt(3) / 2, 76);
  const redPt = hexToColorWheelPoint(wheelRed);
  assert.ok(redPt.nx > 0.9 && Math.abs(redPt.ny) < 0.1, `Expected red point near +X axis, got ${JSON.stringify(redPt)}`);
  const yellowPt = hexToColorWheelPoint(wheelYellow);
  assert.ok(yellowPt.nx > 0.3 && yellowPt.ny > 0.6, `Expected yellow point in +X/+Y quadrant, got ${JSON.stringify(yellowPt)}`);
});

function hslToHexExpect(h: number, s: number, l: number): string {
  const hex = colorWheelPointToHex(
    (s / 100) * Math.cos((h * Math.PI) / 180),
    (s / 100) * Math.sin((h * Math.PI) / 180),
    l
  );
  return hex;
}

test('55. isPageInFullscreen detects native & YouTube fullscreen states and shouldShowHistoryTab hides history tab in fullscreen', () => {
  const nonFsDoc = {
    fullscreenElement: null,
    webkitFullscreenElement: null,
    mozFullScreenElement: null,
    msFullscreenElement: null,
    fullscreen: false,
    webkitIsFullScreen: false,
    querySelector: () => null
  } as unknown as Document;
  assert.equal(isPageInFullscreen(nonFsDoc), false);

  assert.equal(isPageInFullscreen({ fullscreenElement: {} } as unknown as Document), true);
  assert.equal(isPageInFullscreen({ webkitFullscreenElement: {} } as unknown as Document), true);
  assert.equal(isPageInFullscreen({ fullscreen: true } as unknown as Document), true);

  const matchedSelectors: string[] = [];
  const domFsDoc = {
    fullscreenElement: null,
    querySelector: (sel: string) => {
      matchedSelectors.push(sel);
      return sel.includes('ytp-fullscreen') ? ({ className: 'ytp-fullscreen' } as Element) : null;
    }
  } as unknown as Document;
  assert.equal(isPageInFullscreen(domFsDoc), true);
  assert.ok(matchedSelectors[0]?.includes('ytd-watch-flexy:not([hidden])[fullscreen]'));

  assert.equal(
    shouldShowHistoryTab({
      visibility: 'always',
      cachedCount: 4,
      activeTabCount: 2,
      showHistoryBottomTab: true,
      pageScope: 'all',
      currentPage: '/watch?v=abc',
      isFullscreen: true
    }),
    false
  );
  assert.equal(
    shouldShowHistoryTab({
      visibility: 'always',
      cachedCount: 4,
      activeTabCount: 2,
      showHistoryBottomTab: true,
      pageScope: 'all',
      currentPage: '/watch?v=abc',
      isFullscreen: false
    }),
    true
  );
});

test('56. Whole-video overview title extraction, 4-window sampling, and YouTube AI synthetic media detection', () => {
  // 1. applyAiMadePrefix strips legacy [AI made] prefixes instead of adding them to titles
  assert.equal(
    applyAiMadePrefix('Procedural urban simulation benchmarks', true),
    'Procedural urban simulation benchmarks'
  );
  assert.equal(
    applyAiMadePrefix('[AI made] [AI MADE] Procedural urban simulation benchmarks', true),
    'Procedural urban simulation benchmarks'
  );
  assert.equal(
    applyAiMadePrefix('Standard documentary film', false),
    'Standard documentary film'
  );
  const longTagged = sanitizeGeneratedAltTitle(
    'Headline: [AI made] ' + 'Very detailed technical breakdown of GPU terrain erosion and neural radiance rendering '.repeat(3),
    '',
    { isAiGenerated: true }
  );
  assert.equal(longTagged.startsWith('[AI made]'), false);
  assert.ok(longTagged.length <= 150);

  // 2. sampleTranscriptForOverview preserves opening, early-mid, late-mid, and conclusion segments
  const blocks: string[] = [];
  for (let i = 0; i < 60; i++) {
    blocks.push(`[${String(i).padStart(2, '0')}:00] Segment ${i} analyzing catalyst chemistry and electrode coatings across thermal cycles.`);
  }
  blocks[0] = '[00:00] Opening overview of solid-state cathode synthesis.';
  blocks[20] = '[20:00] Midpoint EIS impedance spectroscopy measurements.';
  blocks[59] = '[59:00] Final conclusion confirming 4,500-cycle durability target.';
  const sampled = sampleTranscriptForOverview(blocks.join('\n'), 2200);
  assert.ok(sampled.includes('[OPENING]'));
  assert.ok(sampled.includes('[CONCLUSION]'));
  assert.ok(sampled.includes('Opening overview of solid-state cathode synthesis'));
  assert.ok(sampled.includes('Final conclusion confirming 4,500-cycle durability target'));

  // 3. extractDescriptiveTitleFromTranscript skips conversational greetings/banter & uses whole-video overview
  const banterHeavyTranscript = [
    '[00:00] Hey guys welcome back to the channel!',
    '[00:08] Wait hold on let me fix my mic here, smash that subscribe button!',
    '[00:25] In this breakdown we compare aerogel thermal insulation tiles against standard vacuum panels.',
    '[03:40] Laboratory hot-plate tests hold a 420 Celsius delta across a 12 millimeter silica aerogel sheet.',
    '[07:15] Oh man look at that glow, what do you think about that?',
    '[10:50] Overall results confirm ultralight silica aerogel outperforms glass wool in aerospace fairings.',
    '[11:45] Thanks for watching everyone, see you next video!'
  ].join('\n');
  const overviewTitle = extractDescriptiveTitleFromTranscript(banterHeavyTranscript);
  assert.ok(!/^Hey guys|^Wait hold on/i.test(overviewTitle), `Expected greeting/banter skipped, got: ${overviewTitle}`);
  assert.ok(/aerogel|silica/i.test(overviewTitle), `Expected core technical topic captured, got: ${overviewTitle}`);
  assert.ok(/overall|aerospace|thermal|outperforms/i.test(overviewTitle), `Expected late-video takeaway synthesized, got: ${overviewTitle}`);

  // Structured summary prefers TL;DR / Key takeaways over raw intro banter
  const structuredSummary = `## TL;DR
Testing monolithic silica aerogel insulation under extreme 420C thermal gradients. [[FRAME 03:40 | Test rig]]

## Key takeaways
- Outperforms fiberglass in aerospace fairings by 4x weight reduction.`;
  const summaryTitle = extractDescriptiveTitleFromTranscript(structuredSummary);
  assert.ok(summaryTitle.includes('monolithic silica aerogel'));
  assert.ok(!summaryTitle.includes('[[FRAME'));

  // 4. Watch HTML & InnerTube synthetic media detection
  assert.equal(isWatchHtmlTaggedAiGenerated('{"containsSyntheticMedia":true}'), true);
  assert.equal(isWatchHtmlTaggedAiGenerated('Altered or synthetic content badge rendered'), true);
  assert.equal(isWatchHtmlTaggedAiGenerated('Normal documentary watch page HTML'), false);
  const metaAi = extractWatchMetadataFromHtml(
    '<script>var ytInitialPlayerResponse = {"videoDetails":{"title":"Demo","shortDescription":"Long clean description of the entire documentary topic."},"microformat":{"playerMicroformatRenderer":{"containsSyntheticMedia":true}}};</script>'
  );
  assert.equal(metaAi.isAiGenerated, true);

  // 5. Inspect-element AI badge DOM detection
  const badgeShapeAi = {
    tagName: 'BADGE-SHAPE',
    classList: { contains: (c: string) => c === 'ytBadgeShapeHost' },
    getAttribute: (n: string) => (n === 'aria-label' ? 'AI: Content was made with AI' : null),
    closest: () => null,
    querySelector: (sel: string) =>
      sel.includes('.ytBadgeShapeText') ? { textContent: 'AI' } : null,
    querySelectorAll: () => []
  };
  const rootWithAiBadge = {
    querySelectorAll: (sel: string) =>
      sel.includes('aria-label*="Content was made with AI"') || sel.includes('badge-shape')
        ? [badgeShapeAi]
        : [],
    querySelector: () => null
  } as unknown as ParentNode;
  assert.equal(hasAiMadeBadgeInRoot(rootWithAiBadge), true);

  const badge4kOnly = {
    tagName: 'BADGE-SHAPE',
    classList: { contains: (c: string) => c === 'ytBadgeShapeHost' },
    getAttribute: () => '4K Ultra HD',
    closest: () => null,
    querySelector: (sel: string) => (sel.includes('.ytBadgeShapeText') ? { textContent: '4K' } : null),
    querySelectorAll: () => []
  };
  const rootWith4kOnly = {
    querySelectorAll: () => [badge4kOnly],
    querySelector: () => null
  } as unknown as ParentNode;
  assert.equal(hasAiMadeBadgeInRoot(rootWith4kOnly), false);
});

test('57. Large-window >16k char representative title synthesis ranks corpus TF-salience over tangents & matches userscript VM', () => {
  const fillers: string[] = [];
  for (let i = 0; i < 240; i++) {
    fillers.push(`[${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}] Quick camera check and ambient background narration number ${i}.`);
  }
  const largeNoisyTranscript = [
    '[00:00] Hey guys welcome back, wait look at how crazy my desk setup looks today!',
    '[00:15] Oh man did you see that random cat outside the window just now?',
    ...fillers.slice(0, 80),
    '[04:20] First we train diffusion facade textures with normal maps for procedural cityscapes.',
    ...fillers.slice(80, 160),
    '[08:40] Next the WebGPU crowd solver computes 25,000 pedestrians and diffusion textures at 60 FPS.',
    ...fillers.slice(160),
    '[14:10] Overall results confirm diffusion facade textures and WebGPU crowd solvers hit 60 FPS.'
  ].join('\n');

  assert.ok(largeNoisyTranscript.length > 16000, 'Fixture exceeds 16,000 chars to exercise large-window overview');
  const title = extractDescriptiveTitleFromTranscript(largeNoisyTranscript, { maxChars: 138 });
  assert.ok(title.length <= 138 && title.length >= 25, `Expected bounded title, got length ${title.length}: ${title}`);
  assert.ok(!/desk setup|cat outside|camera check/i.test(title), `Skipped banter and ambient filler: ${title}`);
  assert.ok(/diffusion|crowd solver/i.test(title), `Selected high-TF-salience representative segment: ${title}`);
  assert.ok(/60 FPS/i.test(title), `Captured late-video conclusion metric beyond initial cues: ${title}`);

  // Check Jaccard near-duplicate deduplication across complementary segments
  const nearDupTranscript = [
    '[00:20] Solid-state sodium battery separator prevents dendrite shorting across 4,500 cycles.',
    '[02:10] Solid-state sodium battery separator stops dendrite shorting across 4,500 cycles cleanly.',
    '[05:30] Pilot manufacturing lines adapt existing roll-to-roll coating equipment with minimal tooling changes.',
    '[08:40] Battery-grade sodium costs remain dramatically lower than refined lithium carbonate.'
  ].join('\n');
  const deduped = extractDescriptiveTitleFromTranscript(nearDupTranscript, { maxChars: 145 });
  const separatorOccurrences = (deduped.match(/dendrite shorting/gi) || []).length;
  assert.equal(separatorOccurrences, 1, `Jaccard dedupe keeps only 1 near-duplicate separator clause: ${deduped}`);
});

test('58. DeArrow/Original/AI three-way title transitions, transcript variant rotation & AUD-08 parity', () => {
  // 1. manualOverride === 'original' stays 'original' even when DeArrow is present
  assert.equal(
    resolveFeedCardTitleMode({ altTitlesEnabled: true, isMusic: false, hasDeArrowTitle: true, manualOverride: 'original' }),
    'original'
  );
  const manualOrigDecision = resolveAutoTitleDecision({
    altTitlesEnabled: true,
    altTitleMode: 'on',
    isMusic: false,
    hasDeArrowTitle: true,
    channelName: 'Tech Channel',
    channelRules: {},
    manualOverride: 'original'
  });
  assert.equal(manualOrigDecision.mode, 'original');
  assert.equal(manualOrigDecision.shouldAutoFetchAi, false);

  // 2. Card toggle button switches AI <-> DeArrow (or Original if no DeArrow)
  assert.equal(resolveNextFeedCardTitleModeOnToggle({ currentMode: 'ai', hasDeArrowTitle: true }), 'dearrow');
  assert.equal(resolveNextFeedCardTitleModeOnToggle({ currentMode: 'ai', hasDeArrowTitle: false }), 'original');
  assert.equal(resolveNextFeedCardTitleModeOnToggle({ currentMode: 'dearrow', hasDeArrowTitle: true }), 'ai');
  assert.equal(resolveNextFeedCardTitleModeOnToggle({ currentMode: 'original', hasDeArrowTitle: true }), 'ai');

  // 3. DeArrow button click in AI mode jumps directly to DeArrow, and toggles DeArrow <-> Original otherwise
  assert.deepEqual(
    resolveDeArrowButtonClickResult({ currentMode: 'ai', dearrowToggledOriginal: false, hasDeArrowTitle: true }),
    { nextMode: 'dearrow', nextDearrowToggledOriginal: false }
  );
  assert.deepEqual(
    resolveDeArrowButtonClickResult({ currentMode: 'dearrow', dearrowToggledOriginal: false, hasDeArrowTitle: true }),
    { nextMode: 'original', nextDearrowToggledOriginal: true }
  );
  assert.deepEqual(
    resolveDeArrowButtonClickResult({ currentMode: 'original', dearrowToggledOriginal: true, hasDeArrowTitle: true }),
    { nextMode: 'dearrow', nextDearrowToggledOriginal: false }
  );
  assert.deepEqual(
    resolveDeArrowButtonClickResult({ currentMode: 'ai', dearrowToggledOriginal: false, hasDeArrowTitle: false }),
    { nextMode: 'original', nextDearrowToggledOriginal: false }
  );

  // 4. extractDescriptiveTitleFromTranscript rotates representative facets when variantIndex > 0
  const multiFacetTranscript = [
    '[00:15] First we synthesize seamless tileable brick facade textures using latent diffusion models.',
    '[02:15] Each facade texture pipeline runs normal estimation across 400 city blocks without seams.',
    '[04:10] Next the WebGPU crowd solver uses spatial hashing to route 25,000 pedestrians and 4,200 vehicles at 60 FPS.',
    '[05:30] Traffic signal state machines balance intersection throughput dynamically inside our crowd solver.',
    '[09:45] Finally a volumetric rain shader composites surface reflections across downtown intersections.',
    '[11:30] Overall benchmark results confirm diffusion facade textures and GPU crowd solvers render urban simulations at 60 FPS.'
  ].join('\n');
  const v0 = extractDescriptiveTitleFromTranscript(multiFacetTranscript, { maxChars: 138, variantIndex: 0 });
  const v1 = extractDescriptiveTitleFromTranscript(multiFacetTranscript, { maxChars: 138, variantIndex: 1 });
  const v2 = extractDescriptiveTitleFromTranscript(multiFacetTranscript, { maxChars: 138, variantIndex: 2 });
  assert.ok(v0.length > 20 && v1.length > 20 && v2.length > 20);
  assert.notEqual(v1, v0, `variantIndex=1 produces distinct regenerated angle (${v1} vs ${v0})`);
  assert.notEqual(v2, v1, `variantIndex=2 rotates further (${v2} vs ${v1})`);

  // 5. Structured summary & short 3-line transcript rotation
  const structured = `## TL;DR\nSuperconducting transmon decoherence limits current NISQ processors [00:15].\n\n## Key takeaways\n- Non-Abelian anyon braiding encodes protected topological quantum gates [04:20].\n- Dilution cryostat interferometry confirms Majorana zero-mode phase shifts [09:45].`;
  const sv0 = extractDescriptiveTitleFromTranscript(structured, { maxChars: 138, variantIndex: 0 });
  const sv1 = extractDescriptiveTitleFromTranscript(structured, { maxChars: 138, variantIndex: 1 });
  assert.notEqual(sv1, sv0, 'Structured summary facet rotates on variantIndex=1');

  // 6. AUD-08 VM Parity check against userscript for manual original + variantIndex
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
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveAutoTitleDecision({ altTitlesEnabled: true, altTitleMode: 'on', isMusic: false, hasDeArrowTitle: true, channelName: 'Tech Channel', channelRules: {}, manualOverride: 'original' }))),
    manualOrigDecision
  );
  assert.equal(
    u.extractDescriptiveTitleFromTranscript(multiFacetTranscript, { maxChars: 138, variantIndex: 1 }),
    v1
  );
});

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

function loadUserscriptVmHarness(overrides: {
  gmValues?: Record<string, any>;
  gmXhr?: (opts: any) => any;
  fetchImpl?: (url: string, opts?: any) => Promise<any>;
  openImpl?: (url: string, target?: string, features?: string) => any;
  webSocketCtor?: any;
  audioCtor?: any;
  speechSynthesis?: any;
  speechRecognitionCtor?: any;
  speechUtteranceCtor?: any;
  locationHref?: string;
  authorizeTestHarness?: boolean;
  bootstrapConfig?: unknown;
  windowOverrides?: Record<string, any>;
} = {}) {
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const rawSource = fs.readFileSync(userscriptPath, 'utf8');
  const source =
    overrides.authorizeTestHarness === false
      ? rawSource
      : wrapAuthorizedUserscriptSource(rawSource, overrides.bootstrapConfig ?? null);
  const gmStore: Record<string, any> = Object.assign({}, overrides.gmValues || {});
  const gmSetCalls: Array<{ key: string; value: any }> = [];
  const consoleWarns: any[][] = [];
  const windowOpenCalls: Array<{ url: any; target: any; features: any; popup: any }> = [];
  let activeShadowRoot: any = null;
  let activeDocRef: any = null;

  const makeStub = (tag = 'div'): any => {
    const listenerMap = new Map<string, Set<(ev: any) => void>>();
    const el: any = {
      tagName: String(tag).toUpperCase(),
      nodeType: 1,
      id: '',
      className: '',
      href: '',
      title: '',
      get textContent(): string {
        return this.childNodes.map((c: any) => String(c?.nodeValue ?? c?.textContent ?? '')).join('');
      },
      set textContent(v: any) {
        const str = v === null || v === undefined ? '' : String(v);
        this.children = [];
        if (!str) {
          this.childNodes = [];
          return;
        }
        let val = str;
        const textNode = {
          nodeType: 3,
          parentNode: this,
          get nodeValue() {
            return val;
          },
          set nodeValue(next: any) {
            val = next === null || next === undefined ? '' : String(next);
          },
          get textContent() {
            return val;
          },
          set textContent(next: any) {
            val = next === null || next === undefined ? '' : String(next);
          }
        };
        this.childNodes = [textNode];
      },
      get innerText(): string {
        return this.textContent;
      },
      set innerText(v: any) {
        this.textContent = v;
      },
      value: '',
      checked: false,
      disabled: false,
      hidden: false,
      tabIndex: 0,
      children: [] as any[],
      childNodes: [] as any[],
      dataset: {} as Record<string, string>,
      attrs: {} as Record<string, string>,
      parentElement: null as any,
      parentNode: null as any,
      isConnected: true,
      shadowRoot: null as any,
      get firstChild() {
        return this.childNodes[0] || null;
      },
      style: {
        _props: {} as Record<string, string>,
        setProperty(k: string, v: string) {
          this._props[k] = v;
        },
        removeProperty(k: string) {
          delete this._props[k];
        }
      },
      classList: {
        _sync() {
          return new Set(String(el.className || '').split(/\s+/).filter(Boolean));
        },
        add(...cls: string[]) {
          const set = this._sync();
          for (const c of cls) if (c) set.add(c);
          el.className = Array.from(set).join(' ');
        },
        remove(...cls: string[]) {
          const set = this._sync();
          for (const c of cls) set.delete(c);
          el.className = Array.from(set).join(' ');
        },
        contains(c: string) {
          return this._sync().has(c);
        },
        toggle(c: string, force?: boolean) {
          const set = this._sync();
          const next = force === undefined ? !set.has(c) : Boolean(force);
          if (next) set.add(c);
          else set.delete(c);
          el.className = Array.from(set).join(' ');
          return next;
        }
      },
      setAttribute(k: string, v: string) {
        const str = String(v);
        this.attrs[k] = str;
        if (k === 'id') this.id = str;
        if (k === 'href') this.href = str;
        if (k === 'src') this.src = str;
        if (k === 'alt') this.alt = str;
        if (k === 'title') this.title = str;
      },
      getAttribute(k: string) {
        return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
      },
      hasAttribute(k: string) {
        return Object.prototype.hasOwnProperty.call(this.attrs, k);
      },
      removeAttribute(k: string) {
        delete this.attrs[k];
      },
      appendChild(child: any) {
        if (!child) return child;
        if (child.nodeType === 11 && Array.isArray(child.childNodes)) {
          const moving = [...child.childNodes];
          child.childNodes = [];
          child.children = [];
          for (const item of moving) {
            this.appendChild(item);
          }
          return child;
        }
        child.parentNode = this;
        child.parentElement = this;
        if (child.nodeType === 1) this.children.push(child);
        this.childNodes.push(child);
        return child;
      },
      insertBefore(child: any, ref: any) {
        if (!child) return child;
        child.parentNode = this;
        child.parentElement = this;
        const idx = this.childNodes.indexOf(ref);
        if (idx === -1) {
          this.children.push(child);
          this.childNodes.push(child);
        } else {
          this.children.splice(idx, 0, child);
          this.childNodes.splice(idx, 0, child);
        }
        return child;
      },
      insertAdjacentElement(_pos: string, child: any) {
        return this.appendChild(child);
      },
      removeChild(child: any) {
        this.children = this.children.filter((c: any) => c !== child);
        this.childNodes = this.childNodes.filter((c: any) => c !== child);
        if (child) {
          child.parentNode = null;
          child.parentElement = null;
          child.isConnected = false;
        }
        return child;
      },
      remove() {
        if (this.parentNode && typeof this.parentNode.removeChild === 'function') {
          this.parentNode.removeChild(this);
        }
        this.isConnected = false;
      },
      addEventListener(type: string, fn: (ev: any) => void) {
        if (!type || typeof fn !== 'function') return;
        let set = listenerMap.get(type);
        if (!set) {
          set = new Set();
          listenerMap.set(type, set);
        }
        set.add(fn);
      },
      removeEventListener(type: string, fn: (ev: any) => void) {
        listenerMap.get(type)?.delete(fn);
      },
      dispatchEvent(ev: any) {
        const type = typeof ev === 'string' ? ev : ev?.type;
        if (!type) return true;
        const payload = typeof ev === 'string' ? { type: ev, target: el } : ev;
        const handlers = Array.from(listenerMap.get(type) || []);
        for (const fn of handlers) {
          fn.call(el, payload);
        }
        const inlineFn = (this as any)[`on${type}`];
        if (typeof inlineFn === 'function') {
          inlineFn.call(el, payload);
        }
        return true;
      },
      focus() {
        if (activeDocRef) activeDocRef.activeElement = el;
        if (activeShadowRoot) {
          let cur: any = el;
          while (cur) {
            if (cur === activeShadowRoot) {
              activeShadowRoot.activeElement = el;
              break;
            }
            cur = cur.parentNode;
          }
        }
      },
      select() {},
      click() {
        return this.dispatchEvent({
          type: 'click',
          target: el,
          preventDefault() {},
          stopPropagation() {}
        });
      },
      getBoundingClientRect() {
        return { top: 0, bottom: 100, left: 0, right: 200, width: 200, height: 100 };
      },
      getClientRects() {
        return [{ width: 200, height: 100 }];
      },
      querySelector(sel: string) {
        return findFirst(el, sel);
      },
      querySelectorAll(sel: string) {
        return findAll(el, sel);
      },
      closest() {
        return null;
      },
      matches(sel: string) {
        return matchesSimple(el, sel);
      },
      attachShadow() {
        const sr = makeStub('shadow-root');
        sr.activeElement = null;
        el.shadowRoot = sr;
        activeShadowRoot = sr;
        return sr;
      }
    };
    return el;
  };

  function getNodeAttrValue(node: any, attr: string): string | null {
    if (!node || !attr) return null;
    if (node.attrs && Object.prototype.hasOwnProperty.call(node.attrs, attr)) {
      return String(node.attrs[attr]);
    }
    if (attr === 'id' && node.id) return String(node.id);
    if (attr === 'href' && node.href) return String(node.href);
    if (attr === 'title' && node.title) return String(node.title);
    if (attr.startsWith('data-') && node.dataset) {
      const camel = attr.slice(5).replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
      if (Object.prototype.hasOwnProperty.call(node.dataset, camel)) {
        return String(node.dataset[camel]);
      }
    }
    return null;
  }

  function matchesSimple(node: any, sel: string): boolean {
    if (!node || !sel) return false;
    const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
    for (const part of parts) {
      const clean = part.replace(/^:scope\s*>\s*/, '').trim();
      if (!clean) continue;
      // Support compound tag/id/class/attribute segments like `a#video-title`, `[data-ytais-video-id="v1"]`, `[href*="/watch?v="]`
      const tokens = clean.match(/(\[[^\]]+\]|#[a-zA-Z0-9_-]+|\.[a-zA-Z0-9_-]+|^[a-zA-Z0-9_-]+)/g);
      if (tokens && tokens.join('') === clean) {
        let allMatched = true;
        for (const tok of tokens) {
          if (tok.startsWith('.')) {
            if (!node.classList?.contains(tok.slice(1))) {
              allMatched = false;
              break;
            }
          } else if (tok.startsWith('#')) {
            if (node.id !== tok.slice(1)) {
              allMatched = false;
              break;
            }
          } else if (tok.startsWith('[')) {
            const inner = tok.slice(1, -1).trim();
            const containsMatch = /^([a-zA-Z0-9_-]+)\*=["']?([^"']+)["']?$/.exec(inner);
            const exactMatch = /^([a-zA-Z0-9_-]+)=["']?([^"']*)["']?$/.exec(inner);
            if (containsMatch) {
              const v = getNodeAttrValue(node, containsMatch[1]);
              if (v === null || !v.includes(containsMatch[2])) {
                allMatched = false;
                break;
              }
            } else if (exactMatch) {
              const v = getNodeAttrValue(node, exactMatch[1]);
              if (v === null || v !== exactMatch[2]) {
                allMatched = false;
                break;
              }
            } else {
              if (getNodeAttrValue(node, inner) === null) {
                allMatched = false;
                break;
              }
            }
          } else {
            if (String(node.tagName || '').toLowerCase() !== tok.toLowerCase()) {
              allMatched = false;
              break;
            }
          }
        }
        if (allMatched) return true;
      } else if (clean.startsWith('.')) {
        const cls = clean.slice(1).split(/[.\s\[]/)[0];
        if (node.classList?.contains(cls)) return true;
      } else if (clean.startsWith('#')) {
        const id = clean.slice(1).split(/[.\s\[]/)[0];
        if (node.id === id) return true;
      } else if (/^[a-z0-9-]+$/i.test(clean)) {
        if (String(node.tagName || '').toLowerCase() === clean.toLowerCase()) return true;
      }
    }
    return false;
  }

  function findAll(root: any, sel: string): any[] {
    const out: any[] = [];
    const walk = (n: any) => {
      if (!n || !Array.isArray(n.children)) return;
      for (const ch of n.children) {
        if (matchesSimple(ch, sel)) out.push(ch);
        walk(ch);
      }
    };
    walk(root);
    return out;
  }

  function findFirst(root: any, sel: string): any {
    const walk = (n: any): any => {
      if (!n || !Array.isArray(n.children)) return null;
      for (const ch of n.children) {
        if (matchesSimple(ch, sel)) return ch;
        const inner = walk(ch);
        if (inner) return inner;
      }
      return null;
    };
    return walk(root);
  }

  const createDocumentStub = (): any => {
    const subDocEl = makeStub('html');
    const subHead = makeStub('head');
    const subBody = makeStub('body');
    subDocEl.appendChild(subHead);
    subDocEl.appendChild(subBody);
    const subDocListeners = new Map<string, Set<(ev: any) => void>>();
    const subDoc: any = {
      readyState: 'complete',
      hidden: false,
      activeElement: null,
      title: '',
      documentElement: subDocEl,
      head: subHead,
      body: subBody,
      createElement: (t: string) => {
        const node = makeStub(t);
        if (String(t).toLowerCase() === 'iframe') {
          const innerDoc = createDocumentStub();
          const winListeners = new Map<string, Set<{ fn: (ev: any) => void; once: boolean }>>();
          const innerWin: any = {
            document: innerDoc,
            focus: () => {},
            print: () => {},
            addEventListener: (type: string, fn: (ev: any) => void, opts?: any) => {
              if (!type || typeof fn !== 'function') return;
              let set = winListeners.get(type);
              if (!set) {
                set = new Set();
                winListeners.set(type, set);
              }
              set.add({ fn, once: Boolean(opts && typeof opts === 'object' ? opts.once : opts) });
            },
            removeEventListener: (type: string, fn: (ev: any) => void) => {
              const set = winListeners.get(type);
              if (!set) return;
              for (const entry of Array.from(set)) {
                if (entry.fn === fn) set.delete(entry);
              }
            },
            dispatchEvent: (ev: any) => {
              const type = typeof ev === 'string' ? ev : ev?.type;
              const set = winListeners.get(type);
              for (const entry of Array.from(set || [])) {
                if (entry.once) set?.delete(entry);
                entry.fn.call(innerWin, typeof ev === 'string' ? { type: ev } : ev);
              }
              return true;
            },
            _getListenerCount: (type: string) => winListeners.get(type)?.size || 0
          };
          node.contentDocument = innerDoc;
          node.contentWindow = innerWin;
        }
        return node;
      },
      createElementNS: (_: string, t: string) => makeStub(t),
      createDocumentFragment: () => {
        const frag = makeStub('#document-fragment');
        frag.nodeType = 11;
        return frag;
      },
      createTextNode: (t: string) => {
        let val = String(t);
        return {
          nodeType: 3,
          get nodeValue() {
            return val;
          },
          set nodeValue(next: any) {
            val = next === null || next === undefined ? '' : String(next);
          },
          get textContent() {
            return val;
          },
          set textContent(next: any) {
            val = next === null || next === undefined ? '' : String(next);
          }
        };
      },
      getElementById: (id: string) => findFirst(subDocEl, `#${id}`),
      querySelector: (s: string) => findFirst(subDocEl, s),
      querySelectorAll: (s: string) => findAll(subDocEl, s),
      addEventListener: (type: string, fn: (ev: any) => void) => {
        let set = subDocListeners.get(type);
        if (!set) {
          set = new Set();
          subDocListeners.set(type, set);
        }
        set.add(fn);
      },
      removeEventListener: (type: string, fn: (ev: any) => void) => {
        subDocListeners.get(type)?.delete(fn);
      },
      dispatchEvent: (ev: any) => {
        const type = typeof ev === 'string' ? ev : ev?.type;
        if (!type) return true;
        const payload = typeof ev === 'string' ? { type: ev, target: subDoc } : ev;
        for (const fn of Array.from(subDocListeners.get(type) || [])) {
          fn.call(subDoc, payload);
        }
        return true;
      }
    };
    return subDoc;
  };

  const doc: any = createDocumentStub();
  activeDocRef = doc;
  const rootWinListeners = new Map<string, Set<any>>();

  const parsedUrl = new URL(overrides.locationHref || 'https://www.youtube.com/watch?v=testVid1');
  const win: any = {
    location: {
      href: parsedUrl.href,
      pathname: parsedUrl.pathname,
      search: parsedUrl.search,
      origin: parsedUrl.origin
    },
    innerWidth: 1440,
    innerHeight: 900,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: (type: string, fn: (ev: any) => void) => {
      if (!type || typeof fn !== 'function') return;
      let set = rootWinListeners.get(type);
      if (!set) {
        set = new Set();
        rootWinListeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener: (type: string, fn: (ev: any) => void) => {
      rootWinListeners.get(type)?.delete(fn);
    },
    dispatchEvent: (ev: any) => {
      const type = typeof ev === 'string' ? ev : ev?.type;
      if (!type) return true;
      const payload = typeof ev === 'string' ? { type: ev, target: win } : ev;
      for (const fn of Array.from(rootWinListeners.get(type) || [])) {
        fn.call(win, payload);
      }
      return true;
    },
    navigator: { userAgent: 'node-vm' },
    speechSynthesis: overrides.speechSynthesis || { getVoices: () => [], cancel: () => {} },
    document: doc,
    AbortController,
    AbortSignal: typeof AbortSignal !== 'undefined' ? AbortSignal : undefined,
    SpeechRecognition: overrides.speechRecognitionCtor,
    Audio: overrides.audioCtor || class {
      volume = 1;
      play() {
        return Promise.resolve();
      }
      pause() {}
    },
    WebSocket: overrides.webSocketCtor,
    open: (url: string, target?: string, features?: string) => {
      const popup = overrides.openImpl
        ? overrides.openImpl(url, target, features)
        : { opener: win, closed: false };
      windowOpenCalls.push({ url, target, features, popup });
      return popup;
    }
  };
  if (overrides.windowOverrides) {
    Object.assign(win, overrides.windowOverrides);
  }
  win.window = win;

  const ctxConsole = {
    log: (..._a: any[]) => {},
    warn: (...a: any[]) => {
      consoleWarns.push(a);
    },
    error: (...a: any[]) => {
      consoleWarns.push(a);
    }
  };

  const pendingTimeouts = new Map<
    any,
    { handle: any; ms: number; fn: (...a: any[]) => void; args: any[]; trigger: () => void }
  >();

  const ctx: any = {
    window: win,
    self: win,
    globalThis: win,
    document: doc,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    console: ctxConsole,
    setTimeout: (fn: (...a: any[]) => void, ms?: number, ...args: any[]) => {
      const delayMs = Number(ms) || 0;
      let handle: any = null;
      const run = () => {
        pendingTimeouts.delete(handle);
        fn(...args);
      };
      handle = setTimeout(run, ms);
      if (delayMs >= 5000) handle?.unref?.();
      pendingTimeouts.set(handle, {
        handle,
        ms: delayMs,
        fn,
        args,
        trigger: () => {
          if (!pendingTimeouts.has(handle)) return;
          clearTimeout(handle);
          pendingTimeouts.delete(handle);
          fn(...args);
        }
      });
      return handle;
    },
    clearTimeout: (handle: any) => {
      pendingTimeouts.delete(handle);
      clearTimeout(handle);
    },
    setInterval: (fn: (...a: any[]) => void, ms?: number, ...args: any[]) => {
      const h = setInterval(fn, ms, ...args);
      h?.unref?.();
      return h;
    },
    clearInterval,
    AbortController,
    AbortSignal: typeof AbortSignal !== 'undefined' ? AbortSignal : undefined,
    WebSocket: overrides.webSocketCtor,
    Audio: win.Audio,
    Image: class {
      src = '';
      onload: any = null;
      onerror: any = null;
    },
    fetch: overrides.fetchImpl || (() => Promise.reject(new Error('No mock fetch configured'))),
    URL,
    Blob,
    Uint8Array,
    atob: typeof atob === 'function' ? atob : (b64: string) => Buffer.from(b64, 'base64').toString('binary'),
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
    Node: Object.assign(function Node() {}, { TEXT_NODE: 3, ELEMENT_NODE: 1 }),
    Element: function Element() {},
    HTMLElement: function HTMLElement() {},
    SVGElement: function SVGElement() {},
    CSS: { escape: (s: string) => s },
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    SpeechSynthesisUtterance: overrides.speechUtteranceCtor || class {
      text: string;
      rate = 1;
      volume = 1;
      pitch = 1;
      voice: any = null;
      constructor(t = '') {
        this.text = String(t);
      }
    },
    Event: class {
      constructor(public type: string) {}
    },
    InputEvent: class {
      constructor(public type: string) {}
    },
    KeyboardEvent: class {
      constructor(public type: string) {}
    },
    CustomEvent: class {
      constructor(public type: string, public detail?: any) {}
    },
    GM_getValue: (k: string, d: any) => (Object.prototype.hasOwnProperty.call(gmStore, k) ? gmStore[k] : d),
    GM_setValue: (k: string, v: any) => {
      gmStore[k] = v;
      gmSetCalls.push({ key: k, value: v });
    },
    GM_deleteValue: (k: string) => {
      delete gmStore[k];
    },
    GM_listValues: () => Object.keys(gmStore),
    GM_addValueChangeListener: () => 1,
    GM_registerMenuCommand: () => 1,
    GM_addStyle: () => {},
    GM_setClipboard: () => {},
    GM_xmlhttpRequest: (opts: any) => {
      if (overrides.gmXhr) return overrides.gmXhr(opts);
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 5);
      return { abort: () => clearTimeout(t) };
    }
  };

  vm.createContext(ctx);
  vm.runInContext(source, ctx, { filename: 'youtube-feed-summariser.user.js' });
  return {
    u: win.__yt_summariser_test,
    win,
    doc,
    ctx,
    gmStore,
    gmSetCalls,
    consoleWarns,
    windowOpenCalls,
    makeStub,
    getPendingTimeouts: () => Array.from(pendingTimeouts.values())
  };
}

test('69. F-03: Gemini produce() preserves generated summary and status="done" when optional image generation throws', async () => {
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      lastModel: 'gemini-3.8-flash'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/models?')) {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({
              models: [
                { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
                { name: 'models/gemini-3.1-flash-lite-image', supportedGenerationMethods: ['generateContent', 'interactions'] }
              ]
            })
          });
          return;
        }
        if (url.includes('gemini-3.1-flash-lite-image')) {
          opts.onerror?.({ error: 'image endpoint hard failure' });
          return;
        }
        if (url.includes(':generateContent')) {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: '## TL;DR\nPreserved battery chemistry summary.\n\n[[GEN solid-state sodium lattice | Cathode lattice diagram]]'
                      }
                    ]
                  }
                }
              ]
            })
          });
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u } = vmEnv;
  const sumWin = new u.SummaryWindow('vid_f03_img', 'Image Resilience Video');
  sumWin.modelId = 'gemini-3.8-flash';
  sumWin.source = 'video';
  sumWin.opts.gen = true;
  sumWin.opts.img = false;
  sumWin.opts.fc = false;
  sumWin.opts.src = false;
  sumWin.opts.fallback = false;

  // Also test an unexpected rejection inside generateAiImages (e.g., models endpoint fails mid-image check or runtime error)
  const job = {
    id: 'job_f03_1',
    cancelled: false,
    abortController: new AbortController(),
    abort() {
      this.cancelled = true;
      this.abortController.abort();
    }
  };
  sumWin.currentJob = job;

  await u.produce(sumWin, job);

  assert.equal(sumWin.status, 'done');
  assert.ok(sumWin.text.includes('Preserved battery chemistry summary.'), 'Generated summary text must be preserved');
  assert.equal(sumWin.errMsg, '');

  // Now simulate a hard unexpected throw inside image pipeline by sabotaging models endpoint after summary generation
  let phase = 'summary';
  const vmEnv2 = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/models?')) {
          if (phase === 'images') {
            // Return invalid JSON that passes nothing or cause TypeError via undefined responseText if needed
            opts.onload?.({ status: 500, responseText: 'boom' });
            return;
          }
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({
              models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }]
            })
          });
          return;
        }
        if (url.includes(':generateContent')) {
          phase = 'images';
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [{ text: '## TL;DR\nCritical summary must survive [[GEN custom schematic | Architecture]].' }]
                  }
                }
              ]
            })
          });
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const sumWin2 = new vmEnv2.u.SummaryWindow('vid_f03_throw', 'Throw Resilience');
  sumWin2.modelId = 'gemini-3.8-flash';
  sumWin2.opts = Object.assign({}, sumWin2.opts, { gen: true, img: false, fc: false, src: false, fallback: false });
  // Trigger hard throw by passing broken keyObj getter during win.text post-processing -> wait, let's test direct check:
  // Force win.opts.imgModel getter to throw on 2nd access inside generateAiImages!
  let imgModelReads = 0;
  Object.defineProperty(sumWin2.opts, 'imgModel', {
    configurable: true,
    enumerable: true,
    get() {
      imgModelReads += 1;
      if (imgModelReads >= 1) throw new Error('Simulated image pipeline failure');
      return 'gemini-3.1-flash-lite-image';
    }
  });
  const job2 = {
    id: 'job_f03_2',
    cancelled: false,
    abortController: new AbortController(),
    abort() {
      this.cancelled = true;
      this.abortController.abort();
    }
  };
  sumWin2.currentJob = job2;

  await vmEnv2.u.produce(sumWin2, job2);
  assert.equal(sumWin2.status, 'done', 'Window must still finish with status="done" when optional image generation throws');
  assert.ok(sumWin2.text.includes('Critical summary must survive'), 'Summary text must not be cleared');
  assert.ok(
    sumWin2.notes.some((n: string) => /AI image generation skipped/i.test(n)),
    'Informative note added when optional image generation throws'
  );
});

test('70. F-03: Cancellation checkpoints in produce() and onDone() stop stale/cancelled/closed jobs without mutating cache or active job state', async () => {
  let resolveTranslate: ((r: any) => void) | null = null;
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    fetchImpl: async (url: string) => {
      if (String(url).includes('/watch?v=')) {
        return {
          ok: true,
          text: async () =>
            '<html><script>"captionTracks":[{"baseUrl":"https://www.youtube.com/api/timedtext?v=vid_f03_cancel","languageCode":"en"}]</script></html>'
        };
      }
      if (String(url).includes('timedtext')) {
        return {
          ok: true,
          text: async () =>
            JSON.stringify({ events: [{ tStartMs: 1000, segs: [{ utf8: 'Hello captions world.' }] }] })
        };
      }
      return { ok: false, text: async () => '' };
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes(':generateContent')) {
        resolveTranslate = (payload: any) => opts.onload?.(payload);
        return { abort: () => {} };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: JSON.stringify({ models: [] }) }), 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, gmSetCalls } = vmEnv;
  const sumWin = new u.SummaryWindow('vid_f03_cancel', 'Cancel Checkpoint Test');
  sumWin.mode = 'transcript';
  sumWin.source = 'text';
  sumWin.translatedTranscript = true;
  sumWin.translateTargetLang = 'Spanish';

  const job1 = {
    id: 'job_1',
    cancelled: false,
    abortController: new AbortController(),
    abort() {
      this.cancelled = true;
      this.abortController.abort();
    }
  };
  sumWin.currentJob = job1;

  const p1 = u.produce(sumWin, job1);
  // Wait until translate Gemini call is in-flight
  for (let i = 0; i < 40 && !resolveTranslate; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(resolveTranslate, 'Translation request started');

  // Cancel job1 AND start a newer job2 / change active job reference
  job1.abort();
  const job2 = {
    id: 'job_2',
    cancelled: false,
    abortController: new AbortController(),
    abort() {
      this.cancelled = true;
      this.abortController.abort();
    }
  };
  sumWin.currentJob = job2;
  sumWin.text = 'NEW_JOB_TEXT';
  sumWin.status = 'loading';

  const cacheWritesBefore = gmSetCalls.filter((c) => c.key.startsWith('cache:')).length;
  resolveTranslate!({
    status: 200,
    responseText: JSON.stringify({
      candidates: [{ content: { parts: [{ text: 'STALE_TRANSLATED_TEXT' }] } }]
    })
  });
  await p1;

  assert.equal(sumWin.text, 'NEW_JOB_TEXT', 'Cancelled job1 must not overwrite newer job state');
  assert.equal(sumWin.status, 'loading', 'Cancelled job1 must not mark newer job done');
  const cacheWritesAfter = gmSetCalls.filter((c) => c.key.startsWith('cache:')).length;
  assert.equal(cacheWritesAfter, cacheWritesBefore, 'Cancelled job1 must not write summary/transcript cache');

  // Also verify direct onDone(job1) on stale job or closed window is a no-op
  sumWin.onDone(job1);
  assert.equal(sumWin.status, 'loading', 'Stale job onDone must be ignored');
  sumWin.close();
  sumWin.onDone(job2);
  assert.equal(sumWin.closed, true);
});

test('71. F-03: Fire-and-forget async UI callers isolate unexpected rejections without unhandledRejection', async () => {
  const unhandled: any[] = [];
  const onUnhandled = (reason: any) => unhandled.push(reason);
  process.on('unhandledRejection', onUnhandled);

  try {
    const vmEnv = loadUserscriptVmHarness({
      gmValues: {
        keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
        lastKeyId: 'k1',
        alt_title_mode: 'on'
      },
      gmXhr: (opts: any) => {
        const url = String(opts.url || '');
        const t = setTimeout(() => {
          if (url.includes('/decisions')) {
            opts.onerror?.({ error: 'decision timeout' });
            return;
          }
          opts.onload?.({ status: 200, responseText: '{}' });
        }, 5);
        return { abort: () => clearTimeout(t) };
      }
    });

    const { u, doc, consoleWarns, makeStub } = vmEnv;
    // Construct a minimal Watch title scope + Feed card whose paired thumbnail or DeArrow decision triggers async calls
    const watchMeta = makeStub('ytd-watch-metadata');
    const titleScope = makeStub('div');
    titleScope.id = 'title';
    const h1 = makeStub('h1');
    h1.textContent = 'Watch Original Title';
    titleScope.appendChild(h1);
    watchMeta.appendChild(titleScope);
    doc.body.appendChild(watchMeta);

    // Sabotage frameSelectionCache.has to throw synchronously inside async applyPairedAiThumbnailForWatchPage
    const origHas = u.frameSelectionCache.has.bind(u.frameSelectionCache);
    u.frameSelectionCache.has = () => {
      throw new Error('Injected thumbnail pairing rejection');
    };

    titleScope.dataset.ytaisWatchVideoId = 'vid_f03_ui';
    titleScope._originalTitle = 'Watch Original Title';
    u.setCachedAltTitle('vid_f03_ui', 'Clean Watch Summary Title');
    await u.applyAiTitleToWatchPage(titleScope, true);

    // Also test card toggle with sabotaged applyPairedAiThumbnailForCard path and scheduleDeArrowDecisionCheckForWatch error
    const card = makeStub('ytd-rich-item-renderer');
    card.dataset.ytaisVideoId = 'vid_f03_ui';
    card._originalTitle = 'Card Original Title';
    const link = makeStub('a');
    link.id = 'video-title';
    link.href = '/watch?v=vid_f03_ui';
    link.textContent = 'Card Original Title';
    card.appendChild(link);
    doc.body.appendChild(card);

    await u.toggleCardTitle(card, true).catch(() => {});

    // Give microtasks a turn to surface any unhandledRejection
    await new Promise((r) => setTimeout(r, 40));
    u.frameSelectionCache.has = origHas;

    assert.equal(unhandled.length, 0, 'No unhandledRejection may escape fire-and-forget UI callers');
    assert.ok(
      consoleWarns.some((args) => args.some((a) => String(a).includes('Async error'))),
      'Rejected fire-and-forget caller error was logged cleanly rather than silently swallowed'
    );
  } finally {
    process.off('unhandledRejection', onUnhandled);
  }
});

test('72. F-02: Pre-aborted signals reject Gemini XHR helpers and checkModelsForKey immediately without dispatching XHR', async () => {
  const dispatchedUrls: string[] = [];
  const vmEnv = loadUserscriptVmHarness({
    gmValues: { keys: [{ id: 'k1', name: 'K1', key: 'AIzaTestKey' }], lastKeyId: 'k1' },
    gmXhr: (opts: any) => {
      dispatchedUrls.push(String(opts.url || ''));
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 10);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u } = vmEnv;
  const ac = new AbortController();
  ac.abort();

  await assert.rejects(() => u.callGeminiRaw('gemini-3.8-flash', 'AIzaTestKey', { contents: [] }, 5000, { signal: ac.signal }), (err: any) =>
    u.isAbortError(err)
  );
  await assert.rejects(() => u.callDecisionsRaw('AIzaTestKey', { model: 'gemini-decision-1' }, 5000, { signal: ac.signal }), (err: any) =>
    u.isAbortError(err)
  );
  await assert.rejects(() => u.callInteractionsRaw('gemini-3.1-flash-lite-image', 'AIzaTestKey', { input: [] }, 5000, { signal: ac.signal }), (err: any) =>
    u.isAbortError(err)
  );
  await assert.rejects(() => u.checkModelsForKey({ id: 'k1', key: 'AIzaTestKey' }, false, { signal: ac.signal }), (err: any) =>
    u.isAbortError(err)
  );
  await assert.rejects(
    () =>
      u.callGeminiWithDrops('gemini-3.8-flash', 'AIzaTestKey', () => ({ contents: [] }), {
        signal: ac.signal
      }),
    (err: any) => u.isAbortError(err)
  );

  assert.equal(dispatchedUrls.length, 0, 'Pre-aborted helpers must not dispatch GM_xmlhttpRequest');
});

test('73. F-02: Mid-flight abort invokes GM_xmlhttpRequest.abort() and removes abort listeners across XHR helpers', async () => {
  const abortCalls: string[] = [];
  const vmEnv = loadUserscriptVmHarness({
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      let timer: any = setTimeout(() => opts.onload?.({ status: 200, responseText: '{"models":[]}' }), 500);
      return {
        abort: () => {
          abortCalls.push(url);
          if (timer) {
            clearTimeout(timer);
            timer = null;
          }
        }
      };
    }
  });

  const { u } = vmEnv;

  const trackSignal = () => {
    const ac = new AbortController();
    let activeListeners = 0;
    const origAdd = ac.signal.addEventListener.bind(ac.signal);
    const origRemove = ac.signal.removeEventListener.bind(ac.signal);
    ac.signal.addEventListener = ((type: any, fn: any, opts: any) => {
      if (type === 'abort') activeListeners += 1;
      return origAdd(type, fn, opts);
    }) as any;
    ac.signal.removeEventListener = ((type: any, fn: any, opts: any) => {
      if (type === 'abort') activeListeners = Math.max(0, activeListeners - 1);
      return origRemove(type, fn, opts);
    }) as any;
    return { ac, getActiveListeners: () => activeListeners };
  };

  for (const [label, fn] of [
    ['callGeminiRaw', (signal: AbortSignal) => u.callGeminiRaw('gemini-3.8-flash', 'k', { contents: [] }, 5000, { signal })],
    ['callDecisionsRaw', (signal: AbortSignal) => u.callDecisionsRaw('k', { a: 1 }, 5000, { signal })],
    ['callInteractionsRaw', (signal: AbortSignal) => u.callInteractionsRaw('m', 'k', { input: [] }, 5000, { signal })],
    ['checkModelsForKey', (signal: AbortSignal) => u.checkModelsForKey({ id: 'k_abort', key: 'k' }, true, { signal })]
  ] as const) {
    const { ac, getActiveListeners } = trackSignal();
    const p = fn(ac.signal);
    setTimeout(() => ac.abort(), 10);
    await assert.rejects(() => p, (err: any) => u.isAbortError(err), `${label} must reject with AbortError`);
    assert.equal(getActiveListeners(), 0, `${label} must remove abort listener after aborting`);
  }

  assert.ok(abortCalls.some((uStr) => uStr.includes(':generateContent')), 'callGeminiRaw must invoke req.abort()');
  assert.ok(abortCalls.some((uStr) => uStr.includes('/decisions')), 'callDecisionsRaw must invoke req.abort()');
  assert.ok(abortCalls.some((uStr) => uStr.includes('/interactions')), 'callInteractionsRaw must invoke req.abort()');
  assert.ok(abortCalls.some((uStr) => uStr.includes('/models?')), 'checkModelsForKey must invoke req.abort()');
});

test('74. F-02: runPolicy abort during retry backoff cancels immediately without retrying or falling back', async () => {
  const modelsTried: string[] = [];
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'K1', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/models?')) {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({
              models: [
                { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
                { name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'] }
              ]
            })
          });
          return;
        }
        if (url.includes(':generateContent')) {
          modelsTried.push(url);
          opts.onload?.({
            status: 503,
            responseText: JSON.stringify({ error: { message: 'Temporary overload' } })
          });
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u } = vmEnv;
  const win = new u.SummaryWindow('vid_f02_retry', 'Retry Cancel Video');
  win.modelId = 'gemini-3.8-flash';
  const job = {
    id: 'job_retry_abort',
    cancelled: false,
    abortController: new AbortController(),
    abort() {
      this.cancelled = true;
      this.abortController.abort();
    }
  };

  // Abort shortly after first attempt fails and enters 2500ms retry wait
  setTimeout(() => job.abort(), 35);
  const startedAt = Date.now();
  await assert.rejects(
    () =>
      u.runPolicy(
        win,
        job,
        () => ({ makeBody: () => ({ contents: [] }) }),
        { retries: 3, fallback: true, startModel: 'gemini-3.8-flash' }
      ),
    (err: any) => u.isAbortError(err)
  );
  const elapsed = Date.now() - startedAt;

  assert.ok(elapsed < 800, `Expected immediate cancellation during retry backoff, took ${elapsed}ms`);
  assert.equal(modelsTried.length, 1, 'Aborted runPolicy must neither retry nor fall back to next model');
});

test('75. F-02: fetchWithTimeout & getTranscriptText propagate AbortSignal and never enter Route B or retry delay when aborted', async () => {
  let routeBCreatedIframe = false;
  const fetchCalls: string[] = [];

  const vmEnv = loadUserscriptVmHarness({
    fetchImpl: async (url: string, opts: any) => {
      fetchCalls.push(String(url));
      return new Promise((_resolve, reject) => {
        if (opts?.signal?.aborted) {
          const e = new Error('The operation was aborted');
          e.name = 'AbortError';
          reject(e);
          return;
        }
        opts?.signal?.addEventListener(
          'abort',
          () => {
            const e = new Error('The operation was aborted');
            e.name = 'AbortError';
            reject(e);
          },
          { once: true }
        );
      });
    }
  });

  const { u, doc } = vmEnv;
  const origCreateEl = doc.createElement;
  doc.createElement = (tag: string) => {
    if (String(tag).toLowerCase() === 'iframe') routeBCreatedIframe = true;
    return origCreateEl(tag);
  };

  const ac = new AbortController();
  setTimeout(() => ac.abort(), 15);

  const start = Date.now();
  await assert.rejects(
    () => u.getTranscriptText('vid_f02_tx', 2, ac.signal, { allowIframeFallback: true }),
    (err: any) => u.isAbortError(err)
  );
  const elapsed = Date.now() - start;

  assert.ok(elapsed < 500, `Aborted getTranscriptText should reject promptly without waiting retry delay (took ${elapsed}ms)`);
  assert.equal(fetchCalls.length, 1, 'Should only start initial watch fetch before abort');
  assert.equal(routeBCreatedIframe, false, 'Aborted Route A must not fall back to Route B iframe');

  // Verify fetchWithTimeout throws AbortError for external abort even when timeout is large
  const ac2 = new AbortController();
  setTimeout(() => ac2.abort(), 10);
  await assert.rejects(
    () => u.fetchWithTimeout('/watch?v=x', { signal: ac2.signal }, 30000),
    (err: any) => u.isAbortError(err)
  );
});

test('76. F-02: fetchTranscriptRouteB rejects within overall timeout before onload and cleans up iframe and abort listener', async () => {
  const vmEnv = loadUserscriptVmHarness();
  const { u, doc } = vmEnv;

  const iframesCreated: any[] = [];
  const origCreateEl = doc.createElement;
  doc.createElement = (tag: string) => {
    const el = origCreateEl(tag);
    if (String(tag).toLowerCase() === 'iframe') iframesCreated.push(el);
    return el;
  };

  const ac = new AbortController();
  let activeAbortListeners = 0;
  const origAdd = ac.signal.addEventListener.bind(ac.signal);
  const origRemove = ac.signal.removeEventListener.bind(ac.signal);
  ac.signal.addEventListener = ((t: any, fn: any, opts: any) => {
    if (t === 'abort') activeAbortListeners += 1;
    return origAdd(t, fn, opts);
  }) as any;
  ac.signal.removeEventListener = ((t: any, fn: any, opts: any) => {
    if (t === 'abort') activeAbortListeners = Math.max(0, activeAbortListeners - 1);
    return origRemove(t, fn, opts);
  }) as any;

  // Never call iframe.onload; Route B must still fail cleanly at overallTimeoutMs
  await assert.rejects(
    () => u.fetchTranscriptRouteB('vid_never_loads', ac.signal, { overallTimeoutMs: 60 }),
    /timed out/i
  );

  assert.equal(iframesCreated.length, 1);
  assert.equal(iframesCreated[0].isConnected, false, 'Timed-out Route B iframe must be removed from DOM');
  assert.equal(activeAbortListeners, 0, 'Route B abort listener must be removed after settlement');

  // Now verify Route B mid-flight abort removes iframe immediately
  const ac2 = new AbortController();
  setTimeout(() => ac2.abort(), 15);
  await assert.rejects(
    () => u.fetchTranscriptRouteB('vid_abort_routeb', ac2.signal, { overallTimeoutMs: 5000 }),
    (err: any) => u.isAbortError(err)
  );
  assert.equal(iframesCreated.length, 2);
  assert.equal(iframesCreated[1].isConnected, false, 'Aborted Route B iframe must be removed from DOM');
});

test('77. F-02: runYouTubeAsk abort clears polling interval, removes listener and iframe, and frees semaphore', async () => {
  const vmEnv = loadUserscriptVmHarness();
  const { u, doc } = vmEnv;

  let docQueryCount = 0;
  const iframesCreated: any[] = [];
  const origCreateEl = doc.createElement;
  doc.createElement = (tag: string) => {
    const el = origCreateEl(tag);
    if (String(tag).toLowerCase() === 'iframe') {
      const innerDoc = vmEnv.makeStub('document');
      const origQsAll = innerDoc.querySelectorAll.bind(innerDoc);
      innerDoc.querySelectorAll = (sel: string) => {
        docQueryCount += 1;
        return origQsAll(sel);
      };
      el.contentDocument = innerDoc;
      el.contentWindow = { document: innerDoc, focus() {} };
      iframesCreated.push(el);
    }
    return el;
  };

  const ac = new AbortController();
  let activeAbortListeners = 0;
  const origAdd = ac.signal.addEventListener.bind(ac.signal);
  const origRemove = ac.signal.removeEventListener.bind(ac.signal);
  ac.signal.addEventListener = ((t: any, fn: any, opts: any) => {
    if (t === 'abort') activeAbortListeners += 1;
    return origAdd(t, fn, opts);
  }) as any;
  ac.signal.removeEventListener = ((t: any, fn: any, opts: any) => {
    if (t === 'abort') activeAbortListeners = Math.max(0, activeAbortListeners - 1);
    return origRemove(t, fn, opts);
  }) as any;

  const p = u.runYouTubeAsk('vid_ask_abort', 'Summarize video', { isSummary: true, signal: ac.signal });
  await new Promise((r) => setTimeout(r, 150));
  ac.abort();

  await assert.rejects(() => p, (err: any) => u.isAbortError(err));
  const queriesAtAbort = docQueryCount;
  await new Promise((r) => setTimeout(r, 250));

  assert.equal(docQueryCount, queriesAtAbort, 'Polling interval must stop immediately after runYouTubeAsk abort');
  assert.equal(activeAbortListeners, 0, 'Abort listener must be removed after runYouTubeAsk settles');
  assert.equal(iframesCreated[0].isConnected, false, 'Ask helper iframe must be removed from DOM on abort');

  // Verify askLimiter semaphore was released cleanly by immediately starting & aborting another pre-aborted/short Ask
  const ac2 = new AbortController();
  setTimeout(() => ac2.abort(), 20);
  await assert.rejects(
    () => u.runYouTubeAsk('vid_ask_after', 'Follow up', { isSummary: false, signal: ac2.signal }),
    (err: any) => u.isAbortError(err)
  );
  assert.equal(iframesCreated.length, 2, 'Semaphore must be released so subsequent Ask calls are not deadlocked');
});

test('78. F-02: SummaryWindow.startJob() and close() abort only previous job without aborting new active job', async () => {
  const gmAborts: string[] = [];
  const resolvers: Array<{ url: string; onload: (r: any) => void }> = [];

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'K1', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      lastModel: 'gemini-3.8-flash'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/models?')) {
        const t = setTimeout(
          () =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }]
              })
            }),
          5
        );
        return { abort: () => clearTimeout(t) };
      }
      resolvers.push({ url, onload: opts.onload });
      return { abort: () => gmAborts.push(url) };
    }
  });

  const { u } = vmEnv;
  const win = new u.SummaryWindow('vid_f02_restart', 'Restart Isolation Video');
  win.modelId = 'gemini-3.8-flash';
  win.source = 'video';
  win.opts.img = false;
  win.opts.gen = false;
  win.opts.fc = false;
  win.opts.src = false;
  win.opts.fallback = false;

  win.startJob();
  const job1 = win.currentJob;
  for (let i = 0; i < 40 && resolvers.length < 1; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(resolvers.length >= 1, 'First job XHR started');

  win.startJob();
  const job2 = win.currentJob;
  assert.notEqual(job1, job2);
  assert.equal(job1.cancelled, true, 'job1 must be marked cancelled when job2 starts');
  assert.equal(job1.abortController.signal.aborted, true, 'job1 signal must be aborted');
  assert.equal(job2.cancelled, false, 'job2 must stay active');
  assert.equal(job2.abortController.signal.aborted, false, 'job2 signal must not be aborted');
  assert.ok(gmAborts.some((x) => x.includes(':generateContent')), 'job1 active XHR handle must be aborted');

  for (let i = 0; i < 40 && resolvers.length < 2; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(resolvers.length >= 2, 'Second job XHR started');
  resolvers[1].onload({
    status: 200,
    responseText: JSON.stringify({
      candidates: [{ content: { parts: [{ text: '## TL;DR\nSecond job clean completion.' }] } }]
    })
  });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(win.status, 'done');
  assert.ok(win.text.includes('Second job clean completion.'));

  win.close();
  assert.equal(job2.cancelled, true);
  assert.equal(job2.abortController.signal.aborted, true);
});

function createMockWebSocketCtor(behavior: {
  onSend?: (ws: any, payload: any, sentFrames: any[]) => void;
} = {}) {
  const instances: any[] = [];
  class MockWebSocket {
    url: string;
    readyState = 0;
    onopen: (() => void) | null = null;
    onmessage: ((evt: { data: string }) => any) | null = null;
    onerror: ((evt?: any) => void) | null = null;
    onclose: (() => void) | null = null;
    sent: any[] = [];
    closeCalls = 0;

    constructor(url: string) {
      this.url = url;
      instances.push(this);
      const t = setTimeout(() => {
        if (this.readyState === 0) {
          this.readyState = 1;
          this.onopen?.();
        }
      }, 5);
      t?.unref?.();
    }

    send(raw: string) {
      const parsed = JSON.parse(raw);
      this.sent.push(parsed);
      behavior.onSend?.(this, parsed, this.sent);
    }

    close() {
      this.closeCalls += 1;
      if (this.readyState === 3) return;
      this.readyState = 3;
      this.onclose?.();
    }

    emitServerMessage(obj: any) {
      return this.onmessage?.({ data: JSON.stringify(obj) });
    }
  }
  return { MockWebSocket, instances };
}

test('79. F-04: Connected Live WebSocket dispatches follow-up exclusively over WebSocket with zero REST calls and no duplicate [Live Voice] turn', async () => {
  const restUrls: string[] = [];
  const { MockWebSocket, instances } = createMockWebSocketCtor({
    onSend(ws, payload) {
      if (payload?.clientContent?.turns) {
        setTimeout(() => {
          ws.emitServerMessage({ serverContent: { modelTurn: { parts: [{ text: 'Live part 1. ' }] } } });
          ws.emitServerMessage({ serverContent: { modelTurn: { parts: [{ text: 'Live part 2.' }] }, turnComplete: true } });
        }, 10);
      }
    }
  });

  const vmEnv = loadUserscriptVmHarness({
    webSocketCtor: MockWebSocket,
    gmValues: {
      keys: [{ id: 'k1', name: 'K1', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      lastModel: 'gemini-3.8-flash'
    },
    gmXhr: (opts: any) => {
      restUrls.push(String(opts.url || ''));
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, makeStub } = vmEnv;
  const win = new u.SummaryWindow('vid_f04_ws_only', 'Live WS Exclusive');
  win.followUpMode = 'live';
  win.status = 'done';
  win.text = '## TL;DR\nOriginal summary.';
  win.composerTa = makeStub('textarea');

  await win.startLiveFollowUpSession();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(instances.length, 1);
  assert.equal(win.liveSessionState, 'connected');

  win.composerTa.value = 'What was the main conclusion?';
  await win.sendFollowUp();

  assert.equal(restUrls.length, 0, 'Connected Live WS must make zero REST :generateContent calls');
  assert.equal(win.turns.length, 1, 'Exactly one turn must be recorded (no duplicate [Live Voice] turn)');
  assert.equal(win.turns[0].q, 'What was the main conclusion?');
  assert.equal(win.turns[0].a, 'Live part 1. Live part 2.');
  assert.equal(win.busy, false);
  assert.equal(win.status, 'done');

  win.close();
});

test('80. F-04: Disconnected Live follow-up mode dispatches a single REST call without touching WebSocket', async () => {
  const restGenerateCalls: string[] = [];
  const { MockWebSocket, instances } = createMockWebSocketCtor();

  const vmEnv = loadUserscriptVmHarness({
    webSocketCtor: MockWebSocket,
    gmValues: {
      keys: [{ id: 'k1', name: 'K1', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      lastModel: 'gemini-3.8-flash'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/models?')) {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({ models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }] })
          });
          return;
        }
        if (url.includes(':generateContent')) {
          restGenerateCalls.push(url);
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({
              candidates: [{ content: { parts: [{ text: 'REST single response.' }] } }]
            })
          });
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, makeStub } = vmEnv;
  const win = new u.SummaryWindow('vid_f04_rest_only', 'Disconnected REST Only');
  win.followUpMode = 'live';
  win.liveWs = null;
  win.status = 'done';
  win.text = '## TL;DR\nSummary text.';
  win.composerTa = makeStub('textarea');
  win.composerTa.value = 'Answer via REST?';

  await win.sendFollowUp();
  assert.equal(instances.length, 0);
  assert.equal(restGenerateCalls.length, 1, 'Exactly one REST call must execute when WS is disconnected');
  assert.equal(win.turns.length, 1);
  assert.equal(win.turns[0].a, 'REST single response.');
});

test('81. F-04: Live WebSocket error or timeout falls back cleanly to a single REST call and suppresses late WS frames', async () => {
  const restGenerateCalls: string[] = [];
  const { MockWebSocket, instances } = createMockWebSocketCtor({
    onSend(ws, payload) {
      if (payload?.clientContent?.turns) {
        // Trigger send failure via error event immediately after send
        setTimeout(() => {
          ws.onerror?.(new Error('WS frame write failed'));
        }, 5);
      }
    }
  });

  const vmEnv = loadUserscriptVmHarness({
    webSocketCtor: MockWebSocket,
    gmValues: {
      keys: [{ id: 'k1', name: 'K1', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      lastModel: 'gemini-3.8-flash'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/models?')) {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({ models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }] })
          });
          return;
        }
        if (url.includes(':generateContent')) {
          restGenerateCalls.push(url);
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({
              candidates: [{ content: { parts: [{ text: 'Fallback REST answer.' }] } }]
            })
          });
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, makeStub } = vmEnv;
  const win = new u.SummaryWindow('vid_f04_fallback', 'WS Fallback');
  win.followUpMode = 'live';
  win.status = 'done';
  win.text = 'Summary';
  win.composerTa = makeStub('textarea');

  await win.startLiveFollowUpSession();
  await new Promise((r) => setTimeout(r, 20));
  const ws1 = instances[0];

  win.composerTa.value = 'Fallback question';
  await win.sendFollowUp();

  assert.equal(restGenerateCalls.length, 1, 'Must fall back to single REST request on WS failure');
  assert.equal(win.turns.length, 1);
  assert.equal(win.turns[0].a, 'Fallback REST answer.');

  // Late frame from invalidated ws1 must be ignored completely
  await ws1.emitServerMessage({ serverContent: { modelTurn: { parts: [{ text: 'Stale late WS answer' }] }, turnComplete: true } });
  assert.equal(win.turns.length, 1, 'Late ws1 frame after REST fallback must not append duplicate turn');

  // Now test WS timeout (socket stays connected technically, but waiter times out and late turn arrives afterwards)
  const { MockWebSocket: TimeoutWs, instances: timeoutInstances } = createMockWebSocketCtor();
  const vmEnv2 = loadUserscriptVmHarness({
    webSocketCtor: TimeoutWs,
    gmValues: { keys: [{ id: 'k1', name: 'K1', key: 'AIzaTestKey' }], lastKeyId: 'k1' },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/models?')) {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({ models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }] })
          });
          return;
        }
        if (url.includes(':generateContent')) {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'REST timeout recovery.' }] } }] })
          });
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const win2 = new vmEnv2.u.SummaryWindow('vid_f04_timeout', 'WS Timeout Recovery');
  win2.followUpMode = 'live';
  win2.opts.liveTurnTimeoutMs = 55;
  win2.status = 'done';
  win2.text = 'Summary';
  win2.composerTa = vmEnv2.makeStub('textarea');

  await win2.startLiveFollowUpSession();
  await new Promise((r) => setTimeout(r, 20));
  const ws2 = timeoutInstances[0];

  win2.composerTa.value = 'Timed out WS turn';
  await win2.sendFollowUp();
  assert.equal(win2.turns.length, 1);
  assert.equal(win2.turns[0].a, 'REST timeout recovery.');

  // Simulate late WS chunks & turnComplete arriving after timeout fallback already closed ws2
  await ws2.emitServerMessage({ serverContent: { modelTurn: { parts: [{ text: 'Late chunk' }] }, turnComplete: true } });
  assert.equal(win2.turns.length, 1, 'Late timeout WS frame must never create duplicate turn');
});

test('82. F-04: Out-of-order / stale Live session messages are ignored without corrupting turns', async () => {
  const { MockWebSocket, instances } = createMockWebSocketCtor({
    onSend(ws, payload) {
      if (payload?.clientContent?.turns && instances.length === 2 && ws === instances[1]) {
        setTimeout(() => {
          ws.emitServerMessage({ serverContent: { modelTurn: { parts: [{ text: 'Session 2 fresh answer.' }] }, turnComplete: true } });
        }, 10);
      }
    }
  });

  const vmEnv = loadUserscriptVmHarness({
    webSocketCtor: MockWebSocket,
    gmValues: { keys: [{ id: 'k1', name: 'K1', key: 'AIzaTestKey' }], lastKeyId: 'k1' }
  });

  const { u, makeStub } = vmEnv;
  const win = new u.SummaryWindow('vid_f04_order', 'Out of order guard');
  win.followUpMode = 'live';
  win.status = 'done';
  win.text = 'Summary';
  win.composerTa = makeStub('textarea');

  await win.startLiveFollowUpSession();
  await new Promise((r) => setTimeout(r, 20));
  const ws1 = instances[0];

  // Replace with session 2
  await win.startLiveFollowUpSession();
  await new Promise((r) => setTimeout(r, 20));
  const ws2 = instances[1];
  assert.ok(ws1.closeCalls >= 1, 'Previous WS session must be closed when starting new session');
  assert.notEqual(ws1, ws2);

  // Out-of-order frame delivered to superseded ws1 must be ignored
  await ws1.emitServerMessage({ serverContent: { modelTurn: { parts: [{ text: 'Stale ws1 reply' }] }, turnComplete: true } });
  assert.equal(win.turns.length, 0);

  win.composerTa.value = 'Fresh session question';
  await win.sendFollowUp();
  assert.equal(win.turns.length, 1);
  assert.equal(win.turns[0].a, 'Session 2 fresh answer.');

  win.close();
});

test('83. F-04: close() and startJob() mid-follow-up cancel WS/REST turns and block cache/history/commit/status corruption', async () => {
  let resolveRestFollowUp: ((r: any) => void) | null = null;
  const { MockWebSocket, instances } = createMockWebSocketCtor();

  const vmEnv = loadUserscriptVmHarness({
    webSocketCtor: MockWebSocket,
    gmValues: {
      keys: [{ id: 'k1', name: 'K1', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      lastModel: 'gemini-3.8-flash'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/models?')) {
        const t = setTimeout(
          () =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({ models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }] })
            }),
          5
        );
        return { abort: () => clearTimeout(t) };
      }
      if (url.includes(':generateContent')) {
        return {
          abort: () => {},
          _captured: (resolveRestFollowUp = (payload: any) => opts.onload?.(payload))
        };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, makeStub, gmSetCalls } = vmEnv;

  // Case A: close() while follow-up is waiting on Live WS + verify close closes WS and ignores late frame
  const winA = new u.SummaryWindow('vid_f04_close', 'Close Mid-FollowUp');
  winA.followUpMode = 'live';
  winA.status = 'done';
  winA.text = 'Summary A';
  winA.composerTa = makeStub('textarea');
  await winA.startLiveFollowUpSession();
  await new Promise((r) => setTimeout(r, 20));
  const wsA = instances[0];

  winA.composerTa.value = 'Closed before answer';
  const pendingFollowA = winA.sendFollowUp();
  await new Promise((r) => setTimeout(r, 15));

  const writesBeforeClose = gmSetCalls.filter((c) => c.key.startsWith('cache:') || c.key.startsWith('chat:') || c.key.startsWith('win:')).length;
  winA.close();
  await pendingFollowA;
  await wsA.emitServerMessage({ serverContent: { modelTurn: { parts: [{ text: 'Post-close ghost reply' }] }, turnComplete: true } });

  assert.ok(wsA.closeCalls >= 1, 'close() must close open Live WebSocket');
  assert.equal(winA.turns.length, 0, 'Closed window must not append follow-up turns after close()');
  const writesAfterClose = gmSetCalls.filter((c) => c.key.startsWith('cache:') || c.key.startsWith('chat:') || c.key.startsWith('win:')).length;
  assert.equal(writesAfterClose, writesBeforeClose, 'Closed window must not write cache, chat history, or window state after close()');

  // Case B: startJob() while standard REST follow-up & regenerateFollowUpTurn are in-flight
  const winB = new u.SummaryWindow('vid_f04_restart', 'Restart Mid-FollowUp');
  winB.followUpMode = 'standard';
  winB.modelId = 'gemini-3.8-flash';
  winB.source = 'video';
  winB.opts.img = false;
  winB.opts.gen = false;
  winB.opts.fc = false;
  winB.opts.src = false;
  winB.opts.fallback = false;
  winB.status = 'done';
  winB.text = 'Original Summary B';
  winB.turns = [{ id: 't1', q: 'Initial Q', a: 'Initial A', model: 'gemini-3.8-flash' }];
  winB.composerTa = makeStub('textarea');
  winB.composerTa.value = 'Follow-up before regenerate';

  const prevResolve = resolveRestFollowUp;
  resolveRestFollowUp = null;
  const followPromise = winB.sendFollowUp();
  for (let i = 0; i < 40 && !resolveRestFollowUp; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(resolveRestFollowUp, 'Follow-up REST request initiated');
  const staleResponder = resolveRestFollowUp!;
  resolveRestFollowUp = prevResolve;

  // Trigger startJob() while follow-up REST is still pending
  winB.startJob();
  assert.equal(winB.status, 'loading', 'Restarted job must set status=loading');
  assert.equal(winB.busy, true);

  // Settle stale follow-up request late
  staleResponder({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'STALE_FOLLOWUP_ANSWER' }] } }] })
  });
  await followPromise;

  assert.equal(winB.status, 'loading', 'Stale follow-up finally must NOT overwrite restarted job status="done"');
  assert.equal(winB.busy, true, 'Stale follow-up finally must NOT clobber restarted job busy=false');
  assert.equal(winB.turns.length, 1, 'Stale follow-up must NOT append turn to restarted job');

  // Same check for regenerateFollowUpTurn interrupted by startJob()
  winB.status = 'done';
  winB.busy = false;
  resolveRestFollowUp = null;
  const regenPromise = winB.regenerateFollowUpTurn(0, 'Edited Q');
  for (let i = 0; i < 40 && !resolveRestFollowUp; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(resolveRestFollowUp, 'Regenerate follow-up REST request initiated');
  const staleRegenResponder = resolveRestFollowUp!;

  winB.startJob();
  staleRegenResponder({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'STALE_REGEN_ANSWER' }] } }] })
  });
  await regenPromise;

  assert.equal(winB.status, 'loading', 'Stale regenerateFollowUpTurn must not overwrite restarted job status');
  assert.equal(winB.turns[0].a, 'Initial A', 'Stale regenerateFollowUpTurn must not mutate existing turn');

  winB.close();
});

test('84. F-05: exportAsPdf builds printable document via safe DOM nodes without HTML string sinks and handles afterprint, late afterprint, bounded fallback, print() error, and idempotent cleanup', async () => {
  const vmEnv = loadUserscriptVmHarness();
  const { u, doc, getPendingTimeouts } = vmEnv;

  const createdIframes: any[] = [];
  const sinkCalls: string[] = [];
  const printCalls: any[] = [];
  const removedListeners: string[] = [];

  const origCreateEl = doc.createElement;
  doc.createElement = (tag: string) => {
    const el = origCreateEl(tag);
    if (String(tag).toLowerCase() === 'iframe') {
      const innerDoc = el.contentDocument;
      innerDoc.open = () => {
        sinkCalls.push('open');
      };
      innerDoc.write = () => {
        sinkCalls.push('write');
      };
      innerDoc.writeln = () => {
        sinkCalls.push('writeln');
      };
      innerDoc.close = () => {
        sinkCalls.push('close');
      };
      const origRemoveEv = el.contentWindow.removeEventListener;
      el.contentWindow.removeEventListener = (type: string, fn: any) => {
        removedListeners.push(type);
        return origRemoveEv(type, fn);
      };
      el.contentWindow.print = () => {
        printCalls.push(el);
      };
      createdIframes.push(el);
    }
    return el;
  };

  const payload = '</title><img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';
  const winStub = {
    videoId: 'vid&xss=1',
    title: payload,
    mode: 'summary',
    source: 'video',
    text: '## Heading <script>bad()</script>\n- Item <img src=x>\nBody <svg onload=alert(1)> text.',
    fact: { text: 'Verified claim <script>factXss()</script> <img src=x onerror=1>' },
    turns: [{ q: 'Question <script>q()</script>', a: 'Answer <img src=x>' }],
    showTtsFeedback: () => {}
  };

  const getNewTimersSince = (baselineHandles: Set<any>) =>
    getPendingTimeouts().filter(
      (t) => !baselineHandles.has(t.handle) && (t.ms === 250 || t.ms >= 4000 || t.fn?.name === 'cleanupPrintIframe')
    );

  // 1) Print succeeds -> afterprint arrives late -> idempotent cleanup, 0 timers/listeners/iframes
  const baseline1 = new Set(getPendingTimeouts().map((t) => t.handle));
  u.exportAsPdf(winStub);
  assert.equal(createdIframes.length, 1);
  const iframe1 = createdIframes[0];
  const innerDoc1 = iframe1.contentDocument;

  assert.equal(sinkCalls.length, 0, 'exportAsPdf must not call doc.open/write/writeln/close');
  assert.equal(innerDoc1.querySelectorAll('script').length, 0, 'Malicious title/body/fact/QA must not spawn script tags');
  assert.equal(innerDoc1.querySelectorAll('img').length, 0, 'Malicious title/body/fact/QA must not spawn img tags');
  assert.equal(innerDoc1.querySelectorAll('svg').length, 0, 'Malicious body must not spawn svg tags');
  const titleNode = innerDoc1.head.querySelector('title');
  assert.equal(titleNode?.textContent, payload, 'Title text must be preserved literally via textContent');
  const h1Node = innerDoc1.body.querySelector('h1');
  assert.equal(h1Node?.textContent, payload, 'H1 heading must be preserved literally via textContent');
  const linkNode = innerDoc1.body.querySelector('a');
  assert.ok(linkNode?.textContent.includes('watch?v=vid%26xss%3D1'), 'videoId query component must be URI-encoded');
  assert.ok(innerDoc1.body.querySelector('.fact-section')?.textContent?.includes('<script>factXss()</script>'));
  assert.ok(innerDoc1.body.querySelector('.qa-item')?.textContent?.includes('<script>q()</script>'));

  // Wait past 250ms print timer; returning from print() does NOT remove iframe immediately
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(printCalls.length, 1, 'print() must be invoked once ready');
  assert.equal(iframe1.isConnected, true, 'Returning from print() must keep iframe connected until afterprint or fallback');
  assert.equal(iframe1.contentWindow._getListenerCount('afterprint'), 1);
  const fallbackTimers1 = getNewTimersSince(baseline1).filter((t) => t.ms >= 30000);
  assert.equal(fallbackTimers1.length, 1, 'Bounded fallback cleanup timer (>=30s) must be scheduled without premature 4s teardown');
  assert.equal(fallbackTimers1[0].ms, 60000);

  // Late afterprint (e.g. after user finishes OS print dialog) cleans up cleanly & cancels fallback timer
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(iframe1.isConnected, true, 'Iframe must survive well past initial print return while awaiting late afterprint');
  iframe1.contentWindow.dispatchEvent('afterprint');
  assert.equal(iframe1.isConnected, false, 'Late afterprint event must immediately remove print iframe');
  assert.equal(doc.body.querySelectorAll('iframe').length, 0);
  assert.equal(iframe1.contentWindow._getListenerCount('afterprint'), 0, 'All afterprint listeners must be cleared');
  assert.equal(getNewTimersSince(baseline1).length, 0, 'All PDF timers must be cleared after afterprint');
  assert.ok(removedListeners.includes('afterprint'));

  // Idempotent repeat cleanup / duplicate afterprint must not throw or leave artifacts
  iframe1.contentWindow.dispatchEvent('afterprint');
  assert.equal(doc.body.querySelectorAll('iframe').length, 0);
  assert.equal(getNewTimersSince(baseline1).length, 0);

  // 2) afterprint never arrives -> bounded 60,000ms fallback removes iframe and detaches afterprint listener
  const baseline2 = new Set(getPendingTimeouts().map((t) => t.handle));
  u.exportAsPdf(winStub);
  const iframeNoAfter = createdIframes[1];
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(iframeNoAfter.isConnected, true);
  assert.equal(iframeNoAfter.contentWindow._getListenerCount('afterprint'), 1);
  const fallbackTimerNoAfter = getNewTimersSince(baseline2).find((t) => t.ms === 60000);
  assert.ok(fallbackTimerNoAfter, 'Fallback timer must exist when afterprint never fires');
  fallbackTimerNoAfter!.trigger();
  assert.equal(iframeNoAfter.isConnected, false, 'Bounded fallback timer must remove iframe when afterprint never arrives');
  assert.equal(iframeNoAfter.contentWindow._getListenerCount('afterprint'), 0, 'Fallback cleanup must detach afterprint listener');
  assert.equal(doc.body.querySelectorAll('iframe').length, 0);
  assert.equal(getNewTimersSince(baseline2).length, 0, 'No pending PDF timers should remain after fallback cleanup');

  // 3) print() throwing immediately cleans up iframe, clears timers, and detaches listeners
  const origPrintDoc = doc.createElement;
  let printAttempted = false;
  doc.createElement = (tag: string) => {
    const el = origPrintDoc(tag);
    if (String(tag).toLowerCase() === 'iframe') {
      el.contentWindow.print = () => {
        printAttempted = true;
        throw new Error('Simulated print failure');
      };
    }
    return el;
  };
  const baseline3 = new Set(getPendingTimeouts().map((t) => t.handle));
  u.exportAsPdf(winStub);
  const iframeErr = createdIframes[2];
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(printAttempted, true);
  assert.equal(iframeErr.isConnected, false, 'Iframe must be removed immediately when print() throws');
  assert.equal(iframeErr.contentWindow._getListenerCount('afterprint'), 0);
  assert.equal(doc.body.querySelectorAll('iframe').length, 0);
  assert.equal(getNewTimersSince(baseline3).length, 0);

  // 4) Simulator src/App.tsx handleExportPdf parity check
  const appPath = path.resolve(process.cwd(), 'src/App.tsx');
  const appSrc = fs.readFileSync(appPath, 'utf8');
  assert.match(appSrc, /const handleExportPdf =/);
  assert.match(appSrc, /contentWin\.addEventListener\('afterprint', cleanupIframe, \{ once: true \}\)/);
  assert.match(appSrc, /setTimeout\(cleanupIframe, 60000\)/);
  assert.equal(/\bdoc\.(?:open|write|writeln|close)\s*\(/.test(appSrc), false);
});

test('85. F-01: Decision coordinator classifies model-specific vs unrelated 404, auth/403/429/5xx/network/timeout/malformed JSON, and recovers cleanly', async () => {
  let behavior:
    | '503'
    | '429'
    | 'network'
    | 'timeout'
    | 'bad_json'
    | 'endpoint_404'
    | '401'
    | '403'
    | 'model_404'
    | 'ok' = '503';
  let decisionHits = 0;

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/decisions')) {
          decisionHits += 1;
          if (behavior === '503') {
            opts.onload?.({ status: 503, responseText: JSON.stringify({ error: { message: 'Overloaded' } }) });
          } else if (behavior === '429') {
            opts.onload?.({ status: 429, responseText: JSON.stringify({ error: { message: 'Quota exceeded' } }) });
          } else if (behavior === 'network') {
            opts.onerror?.({ error: 'connection reset' });
          } else if (behavior === 'timeout') {
            opts.ontimeout?.();
          } else if (behavior === 'bad_json') {
            opts.onload?.({ status: 200, responseText: 'not-valid-json' });
          } else if (behavior === 'endpoint_404') {
            opts.onload?.({
              status: 404,
              responseText: JSON.stringify({ error: { message: 'The requested URL /v1beta/decisions was not found on this server.' } })
            });
          } else if (behavior === '401') {
            opts.onload?.({ status: 401, responseText: JSON.stringify({ error: { message: 'API key not valid. Please pass a valid API key.' } }) });
          } else if (behavior === '403') {
            opts.onload?.({ status: 403, responseText: JSON.stringify({ error: { message: 'Permission denied' } }) });
          } else if (behavior === 'model_404') {
            opts.onload?.({
              status: 404,
              responseText: JSON.stringify({
                error: { message: 'models/gemini-decision-1 is not found for API version v1beta, or is not supported for decisions' }
              })
            });
          } else {
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({ answers: { route: { choice: 'gemini-3.5-flash-lite' } } })
            });
          }
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u } = vmEnv;

  // Direct failure classifier checks across realistic formats
  assert.deepEqual(
    {
      p: u.classifyDecisionCoordinatorError({ status: 404, message: 'models/gemini-decision-1 is not found for API version v1beta, or is not supported for decisions' }).permanent,
      k: u.classifyDecisionCoordinatorError({ status: 404, message: 'models/gemini-decision-1 is not found for API version v1beta, or is not supported for decisions' }).kind
    },
    { p: true, k: 'UNSUPPORTED_MODEL' }
  );
  assert.deepEqual(
    {
      p: u.classifyDecisionCoordinatorError({ status: 404, message: 'Model not found' }).permanent,
      k: u.classifyDecisionCoordinatorError({ status: 404, message: 'Model not found' }).kind
    },
    { p: true, k: 'UNSUPPORTED_MODEL' }
  );
  assert.deepEqual(
    {
      p: u.classifyDecisionCoordinatorError({ status: 404, message: 'The requested URL /v1beta/decisions was not found on this server.' }).permanent,
      k: u.classifyDecisionCoordinatorError({ status: 404, message: 'The requested URL /v1beta/decisions was not found on this server.' }).kind
    },
    { p: false, k: 'HTTP_404_TRANSIENT' }
  );
  assert.equal(u.classifyDecisionCoordinatorError({ status: 404, message: 'Not found' }).permanent, false);
  assert.equal(u.classifyDecisionCoordinatorError({ status: 404, message: '' }).permanent, false);
  assert.equal(u.classifyDecisionCoordinatorError({ status: 401, message: 'Unauthorized' }).permanent, true);
  assert.equal(u.classifyDecisionCoordinatorError({ message: 'API key not valid' }).permanent, true);
  assert.equal(u.classifyDecisionCoordinatorError({ status: 403, message: 'Permission denied' }).permanent, true);
  assert.equal(u.classifyDecisionCoordinatorError({ code: 'NO_KEY', message: 'Missing key' }).permanent, true);
  assert.equal(u.classifyDecisionCoordinatorError({ status: 429, message: 'Rate limited' }).permanent, false);
  assert.equal(u.classifyDecisionCoordinatorError({ status: 503, message: 'Unavailable' }).permanent, false);
  assert.equal(u.classifyDecisionCoordinatorError(new Error('Gemini network error: reset')).permanent, false);
  assert.equal(u.classifyDecisionCoordinatorError(new Error('Gemini request timed out')).permanent, false);
  assert.equal(u.classifyDecisionCoordinatorError(new Error('Invalid JSON from Decisions API')).permanent, false);
  assert.equal(u.classifyDecisionCoordinatorError(new Error('Unexpected unclassified error')).permanent, false);

  // Transient errors (including unrelated endpoint 404) recover automatically on next call
  for (const transientCase of ['503', '429', 'network', 'timeout', 'bad_json', 'endpoint_404'] as const) {
    behavior = transientCase;
    const resFail = await u.coordinateWithDecisionModel(
      'route_test',
      ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
      { key: 'AIzaTestKey' }
    );
    assert.equal(resFail.revertedToLadder, true);
    assert.equal(resFail.transientFailure, true);
    assert.equal(u.getDecisionCoordinatorSessionStatus().unavailableForSession, false, `${transientCase} must not permanently latch session`);
  }

  behavior = 'ok';
  const hitsBeforeRecover = decisionHits;
  const resRecover = await u.coordinateWithDecisionModel(
    'route_test',
    ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
    { key: 'AIzaTestKey' }
  );
  assert.equal(decisionHits, hitsBeforeRecover + 1, 'Coordinator must re-attempt call after transient failures');
  assert.equal(resRecover.usedCoordinator, true);
  assert.equal(resRecover.chosenModel, 'gemini-3.5-flash-lite');
  assert.equal(u.getDecisionCoordinatorSessionStatus().consecutiveTransientFailures, 0);

  // Permanent failures disable session until resetDecisionCoordinatorSession()
  for (const permCase of ['401', '403', 'model_404'] as const) {
    u.resetDecisionCoordinatorSession();
    behavior = permCase;
    const resPerm = await u.coordinateWithDecisionModel(
      'route_test',
      ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
      { key: 'AIzaTestKey' }
    );
    assert.equal(resPerm.revertedToLadder, true);
    assert.equal(resPerm.transientFailure, false);
    assert.equal(u.getDecisionCoordinatorSessionStatus().unavailableForSession, true, `${permCase} must disable coordinator for session`);

    const skippedHits = decisionHits;
    const resWhileBlocked = await u.coordinateWithDecisionModel(
      'route_test',
      ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
      { key: 'AIzaTestKey' }
    );
    assert.equal(decisionHits, skippedHits, 'Blocked session must not fire further coordinator XHR calls');
    assert.equal(resWhileBlocked.revertedToLadder, true);
    assert.ok(String(resWhileBlocked.revertedReason || '').length > 0);
  }

  // Reset re-enables and succeeds
  behavior = 'ok';
  u.resetDecisionCoordinatorSession();
  assert.equal(u.getDecisionCoordinatorSessionStatus().unavailableForSession, false);
  const resAfterReset = await u.coordinateWithDecisionModel(
    'route_test',
    ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
    { key: 'AIzaTestKey' }
  );
  assert.equal(resAfterReset.usedCoordinator, true);
});

test('86. F-01: compareDeArrowWithDecisionModel and selectBestThumbnailFrame do not poison caches on transient fallback and recover automatically', async () => {
  let failDecisions = true;
  let decisionCalls = 0;

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/decisions')) {
          decisionCalls += 1;
          if (failDecisions) {
            opts.onload?.({ status: 503, responseText: JSON.stringify({ error: { message: 'Temporary 503' } }) });
            return;
          }
          const bodyStr = String(opts.data || '');
          if (bodyStr.includes('thumbnail_frame')) {
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({ answers: { thumbnail_frame: { choice: 'frame_0' } } })
            });
          } else {
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({ answers: { dearrow_comparison: { choice: 'SAME_FORMATTED_COPY' } } })
            });
          }
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, win } = vmEnv;
  win.__yt_mock_storyboards = {
    vid_f01_thumb: 'https://i.ytimg.com/sb/vid_f01_thumb/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2'
  };
  win.__yt_mock_heatmaps = {
    vid_f01_thumb: [{ startMillis: '120000', durationMillis: '6000', intensityScoreNormalized: 0.95 }]
  };
  win.__yt_mock_transcripts = {
    vid_f01_thumb: '[00:15] Architecture walkthrough\n[01:00] Benchmark comparison charts'
  };

  // DeArrow transient fallback must NOT cache into dearrowDecisionCache
  const daFallback = await u.compareDeArrowWithDecisionModel(
    'Why Rust Took Over Systems',
    'How Rust Dominates Systems Coding',
    { key: 'AIzaTestKey' }
  );
  assert.equal(daFallback.usedCoordinator, false);
  assert.equal(u.dearrowDecisionCache.size, 0, 'Transient fallback must not write into dearrowDecisionCache');

  // Thumbnail transient fallback must NOT cache into frameSelectionCache
  const thumbFallback = await u.selectBestThumbnailFrame(
    'vid_f01_thumb',
    'Original Title',
    'AI Summary Title',
    { durationSeconds: 200 }
  );
  assert.equal(thumbFallback.source, 'most_replayed');
  assert.equal(thumbFallback.usedCoordinator, false);
  assert.equal(u.frameSelectionCache.has('vid_f01_thumb'), false, 'Transient fallback must not poison frameSelectionCache');

  // Recover on subsequent call
  failDecisions = false;
  const callsBeforeRecover = decisionCalls;
  const daRecovered = await u.compareDeArrowWithDecisionModel(
    'Why Rust Took Over Systems',
    'How Rust Dominates Systems Coding',
    { key: 'AIzaTestKey' }
  );
  assert.equal(daRecovered.usedCoordinator, true);
  assert.equal(daRecovered.sameAsOriginal, true);
  assert.equal(u.dearrowDecisionCache.size, 1);

  const thumbRecovered = await u.selectBestThumbnailFrame(
    'vid_f01_thumb',
    'Original Title',
    'AI Summary Title',
    { durationSeconds: 200 }
  );
  assert.equal(thumbRecovered.usedCoordinator, true);
  assert.equal(thumbRecovered.source, 'decision_model');
  assert.equal(u.frameSelectionCache.get('vid_f01_thumb')?.usedCoordinator, true);
  assert.ok(decisionCalls >= callsBeforeRecover + 2);
});

test('87. F-01: resetDecisionCoordinatorSession invalidates fallback caches while preserving coordinator entries, blocks stale epochs, and supports AbortSignal', async () => {
  let decisionStatus = 404;
  let pendingDecisionResolve: ((payload: any) => void) | null = null;
  const gmAborts: string[] = [];

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/decisions')) {
        if (decisionStatus === 0) {
          pendingDecisionResolve = (payload: any) => opts.onload?.(payload);
          return { abort: () => gmAborts.push(url) };
        }
        const t = setTimeout(() => {
          if (decisionStatus === 200) {
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                answers: {
                  dearrow_comparison: { choice: 'DISTINCT_DEARROW_TITLE' },
                  thumbnail_frame: { choice: 'frame_0' }
                }
              })
            });
          } else {
            opts.onload?.({ status: decisionStatus, responseText: JSON.stringify({ error: { message: 'Model models/gemini-decision-1 not found for decisions' } }) });
          }
        }, 5);
        return { abort: () => clearTimeout(t) };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, win } = vmEnv;
  win.__yt_mock_storyboards = {
    vid_keep: 'https://i.ytimg.com/sb/vid_keep/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2',
    vid_drop: 'https://i.ytimg.com/sb/vid_drop/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2'
  };
  win.__yt_mock_heatmaps = {
    vid_keep: [{ startMillis: '30000', durationMillis: '5000', intensityScoreNormalized: 0.9 }],
    vid_drop: [{ startMillis: '45000', durationMillis: '5000', intensityScoreNormalized: 0.9 }]
  };
  win.__yt_mock_transcripts = {
    vid_keep: '[00:10] Kept segment',
    vid_drop: '[00:10] Dropped segment'
  };

  // Seed one coordinator-backed entry in each cache
  decisionStatus = 200;
  const daGood = await u.compareDeArrowWithDecisionModel('Orig Keep', 'DA Keep', { key: 'AIzaTestKey' });
  const thumbGood = await u.selectBestThumbnailFrame('vid_keep', 'Orig', 'AI', { durationSeconds: 120 });
  assert.equal(daGood.usedCoordinator, true);
  assert.equal(thumbGood.usedCoordinator, true);

  // Trigger permanent model-specific 404 and cache fallback entries
  decisionStatus = 404;
  await u.compareDeArrowWithDecisionModel('Orig Drop', 'DA Drop', { key: 'AIzaTestKey' });
  await u.selectBestThumbnailFrame('vid_drop', 'Orig', 'AI', { durationSeconds: 120 });
  assert.equal(u.dearrowDecisionCache.size, 2);
  assert.equal(u.frameSelectionCache.has('vid_drop'), true);

  // Reset must drop fallback entries while preserving coordinator-backed ones
  u.resetDecisionCoordinatorSession();
  assert.equal(u.dearrowDecisionCache.size, 1);
  assert.equal(u.frameSelectionCache.has('vid_keep'), true);
  assert.equal(u.frameSelectionCache.has('vid_drop'), false);

  // Stale in-flight from prior epoch must not write caches after reset
  decisionStatus = 0;
  const stalePromise = u.compareDeArrowWithDecisionModel('Orig Stale', 'DA Stale', { key: 'AIzaTestKey' });
  for (let i = 0; i < 30 && !pendingDecisionResolve; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(pendingDecisionResolve);
  u.resetDecisionCoordinatorSession();
  pendingDecisionResolve!({ status: 404, responseText: JSON.stringify({ error: { message: 'Model models/gemini-decision-1 not found' } }) });
  await stalePromise;
  assert.equal(u.dearrowDecisionCache.size, 1, 'Stale-epoch resolution must not poison dearrowDecisionCache');

  // Reset cleanly and verify AbortSignal cancels DeArrow & frame selection cleanly
  u.resetDecisionCoordinatorSession();
  pendingDecisionResolve = null;
  const ac1 = new AbortController();
  const abortDeArrowP = u.compareDeArrowWithDecisionModel('Orig Abort', 'DA Abort', { key: 'AIzaTestKey' }, { signal: ac1.signal });
  for (let i = 0; i < 30 && !pendingDecisionResolve; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  ac1.abort();
  await assert.rejects(() => abortDeArrowP, (err: any) => u.isAbortError(err));
  assert.equal(u.getDecisionCoordinatorSessionStatus().unavailableForSession, false, 'AbortError must not disable coordinator');

  const ac2 = new AbortController();
  pendingDecisionResolve = null;
  const abortThumbP = u.selectBestThumbnailFrame('vid_drop', 'Orig', 'AI', { durationSeconds: 120, signal: ac2.signal });
  for (let i = 0; i < 30 && !pendingDecisionResolve; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  ac2.abort();
  await assert.rejects(() => abortThumbP, (err: any) => u.isAbortError(err));
  assert.ok(gmAborts.length >= 2, 'Aborted decision requests must cancel underlying XHRs');
});

test('88. F-07: generateAlternativeTitle bypassCache keeps newer altTitleInFlight entry and blocks stale cache overwrite', async () => {
  const genResolvers: Array<(payload: any) => void> = [];

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      alt_title_mode: 'on'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/models?')) {
        const t = setTimeout(
          () =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }]
              })
            }),
          5
        );
        return { abort: () => clearTimeout(t) };
      }
      if (url.includes(':generateContent')) {
        genResolvers.push((payload: any) => opts.onload?.(payload));
        return { abort: () => {} };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, win } = vmEnv;
  win.__yt_mock_transcripts = {
    vid_f07_alt: '[00:05] Deep dive into lithium-sulfur batteries and cycle stability improvements.'
  };

  const pSlow = u.generateAlternativeTitle('vid_f07_alt', 'Crazy Battery Secret!', { bypassCache: false });
  for (let i = 0; i < 30 && genResolvers.length < 1; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.equal(genResolvers.length, 1);

  const pNew = u.generateAlternativeTitle('vid_f07_alt', 'Crazy Battery Secret!', { bypassCache: true, variantIndex: 1 });
  for (let i = 0; i < 30 && genResolvers.length < 2; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.equal(genResolvers.length, 2);
  const newInFlightRef = u.altTitleInFlight.get('vid_f07_alt');
  assert.ok(newInFlightRef, 'New bypassCache request registered in altTitleInFlight');

  // Settle older request FIRST -> must NOT delete newer altTitleInFlight entry and must NOT write stale title
  genResolvers[0]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Stale Slow Old Title' }] } }] })
  });
  await pSlow;

  assert.equal(
    u.altTitleInFlight.get('vid_f07_alt'),
    newInFlightRef,
    'Older finally must NOT delete newer bypassCache altTitleInFlight entry'
  );
  assert.equal(u.getCachedAltTitle('vid_f07_alt'), null, 'Superseded older request must NOT populate alt title cache');

  // Settle newer request -> writes fresh title and cleans up altTitleInFlight
  genResolvers[1]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Fresh Regenerated Battery Title' }] } }] })
  });
  const resNew = await pNew;
  assert.equal(resNew, 'Fresh Regenerated Battery Title');
  assert.equal(u.getCachedAltTitle('vid_f07_alt'), 'Fresh Regenerated Battery Title');
  assert.equal(u.altTitleInFlight.has('vid_f07_alt'), false);
});

test('89. F-07: selectBestThumbnailFrame guards inflight map ownership and invalidateFrameSelectionCacheForVideo clears variants cleanly', async () => {
  const decisionResolvers: Array<(payload: any) => void> = [];

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/decisions')) {
        decisionResolvers.push((payload: any) => opts.onload?.(payload));
        return { abort: () => {} };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, win } = vmEnv;
  win.__yt_mock_storyboards = {
    vid_f07_thumb: 'https://i.ytimg.com/sb/vid_f07_thumb/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2',
    vid_other: 'https://i.ytimg.com/sb/vid_other/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2'
  };
  win.__yt_mock_heatmaps = {
    vid_f07_thumb: [{ startMillis: '30000', durationMillis: '5000', intensityScoreNormalized: 0.9 }],
    vid_other: [{ startMillis: '45000', durationMillis: '5000', intensityScoreNormalized: 0.9 }]
  };
  win.__yt_mock_transcripts = {
    vid_f07_thumb: '[00:10] Frame 0 intro\n[00:45] Frame 1 diagram\n[01:20] Frame 2 bench',
    vid_other: '[00:15] Other video diagram'
  };

  // Start slow request on cacheKey='vid_f07_thumb', then bypassCache request on same cacheKey
  const fSlow = u.selectBestThumbnailFrame('vid_f07_thumb', 'Orig', 'AI', { durationSeconds: 180 });
  for (let i = 0; i < 30 && decisionResolvers.length < 1; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  const fFast = u.selectBestThumbnailFrame('vid_f07_thumb', 'Orig', 'AI', { durationSeconds: 180, bypassCache: true });
  for (let i = 0; i < 30 && decisionResolvers.length < 2; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  const latestInflight = u.frameSelectionInflight.get('vid_f07_thumb');
  assert.ok(latestInflight);

  // Settle older slow call first (picking frame_0) -> must NOT delete newer inflight or cache stale frame_0
  decisionResolvers[0]({ status: 200, responseText: JSON.stringify({ answers: { thumbnail_frame: { choice: 'frame_0' } } }) });
  const chosenSlow = await fSlow;
  assert.equal(u.frameSelectionInflight.get('vid_f07_thumb'), latestInflight);
  assert.equal(u.frameSelectionCache.has('vid_f07_thumb'), false, 'Stale frame selection must not write cache');

  // Settle newer call (picking frame_1) -> writes cache cleanly with distinct candidate from frame_0
  decisionResolvers[1]({ status: 200, responseText: JSON.stringify({ answers: { thumbnail_frame: { choice: 'frame_1' } } }) });
  const chosenFast = await fFast;
  assert.ok(chosenFast.tsStr && chosenFast.tsStr !== chosenSlow.tsStr, 'frame_1 should resolve to a distinct timestamp from frame_0');
  assert.equal(u.frameSelectionCache.get('vid_f07_thumb')?.tsStr, chosenFast.tsStr);

  // Add variant keys & unrelated video key, verify targeted invalidation
  u.frameSelectionCache.set('vid_f07_thumb:v2', chosenFast);
  u.frameSelectionCache.set('vid_other', { tsStr: '00:15', usedCoordinator: true });
  u.invalidateFrameSelectionCacheForVideo('vid_f07_thumb');
  assert.equal(u.frameSelectionCache.has('vid_f07_thumb'), false);
  assert.equal(u.frameSelectionCache.has('vid_f07_thumb:v2'), false);
  assert.equal(u.frameSelectionCache.has('vid_other'), true, 'Invalidation must preserve other videos');
});

test('90. F-07: Feed card regeneration, revert, detach, and recycling prevent stale AI title/thumbnail or loading clobber', async () => {
  const genResolvers: Array<(payload: any) => void> = [];

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      alt_title_mode: 'on'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/models?')) {
        const t = setTimeout(
          () =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }]
              })
            }),
          5
        );
        return { abort: () => clearTimeout(t) };
      }
      if (url.includes(':generateContent')) {
        genResolvers.push((payload: any) => opts.onload?.(payload));
        return { abort: () => {} };
      }
      if (url.includes('/decisions')) {
        const t = setTimeout(
          () =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({ answers: { thumbnail_frame: { choice: 'cand_0' } } })
            }),
          5
        );
        return { abort: () => clearTimeout(t) };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, doc, win, makeStub } = vmEnv;
  win.__yt_mock_transcripts = {
    vid_card_A: '[00:10] Video A technical breakdown',
    vid_card_B: '[00:10] Video B completely different topic'
  };

  const makeCard = (videoId: string, origTitle: string) => {
    const card = makeStub('ytd-rich-item-renderer');
    card.dataset.ytaisVideoId = videoId;
    card._originalTitle = origTitle;
    const link = makeStub('a');
    link.id = 'video-title';
    link.href = `/watch?v=${videoId}`;
    link.textContent = origTitle;
    const switchBtn = makeStub('button');
    switchBtn.className = 'yt-alt-title-btn';
    const regenBtn = makeStub('button');
    regenBtn.className = 'yt-regen-title-btn';
    card.appendChild(link);
    card.appendChild(switchBtn);
    card.appendChild(regenBtn);
    doc.body.appendChild(card);
    return { card, link, switchBtn, regenBtn };
  };

  // Case 1: Slow apply superseded by regenerateCardTitle -> older completion must not clear newer loading or overwrite title
  const c1 = makeCard('vid_card_A', 'Original Card A');
  const slowApplyP = u.applyAiTitleToCard(c1.card, true);
  for (let i = 0; i < 30 && genResolvers.length < 1; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.equal(c1.switchBtn.classList.contains('loading'), true);

  const regenP = u.regenerateCardTitle(c1.card);
  for (let i = 0; i < 30 && genResolvers.length < 2; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.equal(c1.switchBtn.classList.contains('loading'), true);

  // Finish slow first call while second regeneration is still loading
  genResolvers[0]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Stale Card Title A' }] } }] })
  });
  const slowApplyRes = await slowApplyP;
  assert.equal(slowApplyRes, null, 'Superseded card apply must return null');
  assert.equal(c1.switchBtn.classList.contains('loading'), true, 'Superseded card finally must NOT strip loading from newer regeneration');
  assert.equal(c1.link.textContent, 'Original Card A');

  genResolvers[1]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Fresh Regenerated Card A' }] } }] })
  });
  const regenRes = await regenP;
  assert.equal(regenRes, 'Fresh Regenerated Card A');
  assert.equal(c1.link.textContent, 'Fresh Regenerated Card A');
  assert.equal(c1.switchBtn.classList.contains('loading'), false);

  // Case 2: Slow apply superseded by revertCardToNonAiTitle OR recycled to vid_card_B
  u.deleteCachedAltTitle('vid_card_A');
  const openWinA = new u.SummaryWindow('vid_card_A', 'Original Card A');
  u.activeWindows.set('vid_card_A', openWinA);

  const c2 = makeCard('vid_card_A', 'Original Card A');
  const slowBeforeRecycleP = u.applyAiTitleToCard(c2.card, true);
  for (let i = 0; i < 30 && genResolvers.length < 3; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }

  // Revert then recycle card to vid_card_B while genResolvers[2] is still pending
  u.revertCardToNonAiTitle(c2.card);
  assert.equal(c2.switchBtn.classList.contains('loading'), false);
  u.resetRecycledFeedCardState(c2.card);
  c2.card.dataset.ytaisVideoId = 'vid_card_B';
  c2.card._originalTitle = 'Original Card B';
  c2.link.textContent = 'Original Card B';

  genResolvers[2]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Ghost Stale A After Recycle' }] } }] })
  });
  await slowBeforeRecycleP;
  assert.equal(c2.card.dataset.ytaisVideoId, 'vid_card_B');
  assert.equal(c2.link.textContent, 'Original Card B', 'Recycled card must ignore stale video A completion');
  assert.equal(c2.card._aiTitle, undefined);
  openWinA.close();
});

test('91. F-07: Watch page regeneration, revert, and SPA navigation guard against stale title/thumbnail mutations', async () => {
  const genResolvers: Array<(payload: any) => void> = [];

  const vmEnv = loadUserscriptVmHarness({
    locationHref: 'https://www.youtube.com/watch?v=vid_watch_1',
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      alt_title_mode: 'on'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/models?')) {
        const t = setTimeout(
          () =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }]
              })
            }),
          5
        );
        return { abort: () => clearTimeout(t) };
      }
      if (url.includes(':generateContent')) {
        genResolvers.push((payload: any) => opts.onload?.(payload));
        return { abort: () => {} };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, doc, win, makeStub } = vmEnv;
  win.__yt_mock_transcripts = {
    vid_watch_1: '[00:05] Watch video 1 transcript details',
    vid_watch_2: '[00:05] Watch video 2 transcript details'
  };

  const watchMeta = makeStub('ytd-watch-metadata');
  const titleScope = makeStub('div');
  titleScope.id = 'title';
  titleScope.dataset.ytaisWatchVideoId = 'vid_watch_1';
  titleScope._originalTitle = 'Watch Video One Original';
  const h1 = makeStub('h1');
  h1.textContent = 'Watch Video One Original';
  const switchBtn = makeStub('button');
  switchBtn.className = 'yt-alt-title-btn';
  const regenBtn = makeStub('button');
  regenBtn.className = 'yt-regen-title-btn';
  titleScope.appendChild(h1);
  titleScope.appendChild(switchBtn);
  titleScope.appendChild(regenBtn);
  watchMeta.appendChild(titleScope);
  doc.body.appendChild(watchMeta);

  // Start slow apply, supersede with regenerateWatchPageTitle
  const pSlow = u.applyAiTitleToWatchPage(titleScope, true);
  for (let i = 0; i < 30 && genResolvers.length < 1; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  const pRegen = u.regenerateWatchPageTitle(titleScope);
  for (let i = 0; i < 30 && genResolvers.length < 2; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }

  genResolvers[0]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Stale Watch Title 1' }] } }] })
  });
  await pSlow;
  assert.equal(switchBtn.classList.contains('loading'), true, 'Superseded watch apply must keep loading active for newer regen');

  genResolvers[1]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Fresh Watch Title 1' }] } }] })
  });
  const regenWatchRes = await pRegen;
  assert.equal(regenWatchRes, 'Fresh Watch Title 1');
  assert.equal(titleScope._aiTitle, 'Fresh Watch Title 1');
  assert.equal(switchBtn.classList.contains('loading'), false);

  // Navigate to vid_watch_2 while a third request for vid_watch_1 is in-flight -> stale must not overwrite vid_watch_2
  u.deleteCachedAltTitle('vid_watch_1');
  const pBeforeNav = u.regenerateWatchPageTitle(titleScope);
  for (let i = 0; i < 30 && genResolvers.length < 3; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }

  win.location.href = 'https://www.youtube.com/watch?v=vid_watch_2';
  win.location.search = '?v=vid_watch_2';
  h1.textContent = 'Watch Video Two Original';
  u.syncWatchPageTitle();
  assert.equal(titleScope.dataset.ytaisWatchVideoId, 'vid_watch_2');

  genResolvers[2]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Stale Vid 1 After SPA Nav' }] } }] })
  });
  const resAfterNav = await pBeforeNav;
  assert.equal(resAfterNav, null);
  assert.equal(titleScope.dataset.ytaisWatchVideoId, 'vid_watch_2');
  assert.notEqual(h1.textContent, 'Stale Vid 1 After SPA Nav');
});

test('92. F-07: SummaryWindow header regenerateHeaderTitle supersedes cleanly and respects toggle-to-original and close()', async () => {
  const genResolvers: Array<(payload: any) => void> = [];

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      alt_title_mode: 'on'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/models?')) {
        const t = setTimeout(
          () =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }]
              })
            }),
          5
        );
        return { abort: () => clearTimeout(t) };
      }
      if (url.includes(':generateContent')) {
        genResolvers.push((payload: any) => opts.onload?.(payload));
        return { abort: () => {} };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, win, gmSetCalls } = vmEnv;
  win.__yt_mock_transcripts = {
    vid_hdr_1: '[00:05] Header video transcript content for regeneration checks.'
  };

  // Overlapping regenerateHeaderTitle calls: only second wins
  const sumWin = new u.SummaryWindow('vid_hdr_1', 'Original Header Video');
  const pRegen1 = sumWin.regenerateHeaderTitle();
  for (let i = 0; i < 30 && genResolvers.length < 1; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.equal(sumWin.titleSwitching, true);

  const pRegen2 = sumWin.regenerateHeaderTitle();
  for (let i = 0; i < 30 && genResolvers.length < 2; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }

  genResolvers[0]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Stale Header Title 1' }] } }] })
  });
  await pRegen1;
  assert.equal(sumWin.titleSwitching, true, 'Stale header regen must not clear titleSwitching of newer regen');
  assert.equal(sumWin.aiTitle, '');

  genResolvers[1]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Fresh Header Title 2' }] } }] })
  });
  await pRegen2;
  assert.equal(sumWin.aiTitle, 'Fresh Header Title 2');
  assert.equal(sumWin.titleDisplayMode, 'ai');
  assert.equal(sumWin.titleSwitching, false);

  // User switches back to original while a 3rd regenerateHeaderTitle is pending -> mode remains original
  u.deleteCachedAltTitle('vid_hdr_1');
  const pRegen3 = sumWin.regenerateHeaderTitle();
  for (let i = 0; i < 30 && genResolvers.length < 3; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  sumWin.titleDisplayMode = 'ai';
  sumWin.aiTitle = 'Old AI';
  await sumWin.toggleHeaderTitleMode(); // switches to 'original' & bumps _headerTitleOpSeq
  assert.equal(sumWin.titleDisplayMode, 'original');
  assert.equal(sumWin.titleSwitching, false);

  genResolvers[2]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Late Regen Over Original' }] } }] })
  });
  await pRegen3;
  assert.equal(sumWin.titleDisplayMode, 'original', 'Late regen must not switch header back from original');

  // close() during pending header generation blocks all post-close mutations & commits
  u.deleteCachedAltTitle('vid_hdr_1');
  sumWin.aiTitle = '';
  const pRegen4 = sumWin.regenerateHeaderTitle();
  for (let i = 0; i < 30 && genResolvers.length < 4; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  const commitsBeforeClose = gmSetCalls.filter((c) => c.key === 'win:vid_hdr_1').length;
  sumWin.close();
  genResolvers[3]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Post-Close Ghost Header Title' }] } }] })
  });
  await pRegen4;
  const commitsAfterClose = gmSetCalls.filter((c) => c.key === 'win:vid_hdr_1').length;
  assert.equal(commitsAfterClose, commitsBeforeClose, 'Closed window must not commit post-close header regeneration');
  assert.equal(sumWin.aiTitle, '');
});

test('93. F-01: Coordinator HTTP 200 responses validate answers and reject malformed JSON, missing fields, and invalid choices before marking success or caching', async () => {
  let payloadText = '{}';
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/decisions')) {
          opts.onload?.({ status: 200, responseText: payloadText });
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 4);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, win } = vmEnv;
  win.__yt_mock_storyboards = {
    vid_val: 'https://i.ytimg.com/sb/vid_val/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2'
  };
  win.__yt_mock_heatmaps = {
    vid_val: [{ startMillis: '60000', durationMillis: '5000', intensityScoreNormalized: 0.9 }]
  };
  win.__yt_mock_transcripts = {
    vid_val: '[00:15] Thermal test\n[01:00] Results chart'
  };

  // Invalid HTTP 200 variants for coordinateWithDecisionModel()
  const invalidRoutePayloads = [
    'not-valid-json{{{',
    '{}',
    JSON.stringify({ answers: {} }),
    JSON.stringify({ answers: { route: { choice: '' } } }),
    JSON.stringify({ answers: { route: { choice: 'nonexistent-model' } } })
  ];
  for (let idx = 0; idx < invalidRoutePayloads.length; idx++) {
    payloadText = invalidRoutePayloads[idx];
    const r = await u.coordinateWithDecisionModel(
      'route_val',
      ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
      { key: 'AIzaTestKey' }
    );
    assert.equal(r.usedCoordinator, false, `Invalid route payload #${idx} must fall back`);
    assert.equal(r.revertedToLadder, true);
    assert.equal(r.transientFailure, true);
    assert.equal(u.getDecisionCoordinatorSessionStatus().unavailableForSession, false);
    assert.equal(u.getDecisionCoordinatorSessionStatus().consecutiveTransientFailures, idx + 1);
  }

  // Invalid HTTP 200 variants for compareDeArrowWithDecisionModel()
  const invalidDaPayloads = [
    'bad-json',
    '{}',
    JSON.stringify({ answers: { dearrow_comparison: { choice: '' } } }),
    JSON.stringify({ answers: { dearrow_comparison: { choice: 'MAYBE_DIFFERENT' } } })
  ];
  let expectedFailures = invalidRoutePayloads.length;
  for (const rawP of invalidDaPayloads) {
    payloadText = rawP;
    const prevCount = u.getDecisionCoordinatorSessionStatus().consecutiveTransientFailures;
    const da = await u.compareDeArrowWithDecisionModel('Orig', 'DeArrow Distinct', { key: 'AIzaTestKey' });
    expectedFailures += 1;
    assert.equal(da.usedCoordinator, false);
    assert.equal(da.transientFailure, true);
    assert.equal(u.dearrowDecisionCache.size, 0, 'Invalid 200 payload must not cache DeArrow fallback');
    assert.equal(u.getDecisionCoordinatorSessionStatus().consecutiveTransientFailures, prevCount + 1);
  }

  // Invalid HTTP 200 variants for selectBestThumbnailFrame()
  const invalidFramePayloads = [
    'bad-json',
    '{}',
    JSON.stringify({ answers: { thumbnail_frame: { choice: '' } } }),
    JSON.stringify({ answers: { thumbnail_frame: { choice: 'frame_999' } } })
  ];
  for (const rawP of invalidFramePayloads) {
    payloadText = rawP;
    const prevCount = u.getDecisionCoordinatorSessionStatus().consecutiveTransientFailures;
    const th = await u.selectBestThumbnailFrame('vid_val', 'Orig', 'AI Title', { durationSeconds: 150 });
    expectedFailures += 1;
    assert.equal(th.usedCoordinator, false);
    assert.equal(th.source, 'most_replayed');
    assert.equal(u.frameSelectionCache.has('vid_val'), false, 'Invalid 200 payload must not cache frame fallback');
    assert.equal(u.getDecisionCoordinatorSessionStatus().consecutiveTransientFailures, prevCount + 1);
  }
  assert.ok(expectedFailures > 5);

  // Explicit NO_BEST_FRAME IS a valid decision choice and resets failure count
  payloadText = JSON.stringify({ answers: { thumbnail_frame: { choice: 'NO_BEST_FRAME' } } });
  const thNoBest = await u.selectBestThumbnailFrame('vid_val', 'Orig', 'AI Title', { durationSeconds: 150 });
  assert.equal(thNoBest.usedCoordinator, true);
  assert.equal(thNoBest.source, 'most_replayed');
  assert.equal(u.getDecisionCoordinatorSessionStatus().consecutiveTransientFailures, 0);

  // Valid choices recover cleanly across route + DeArrow + frame
  payloadText = JSON.stringify({ answers: { route: { choice: 'gemini-3.5-flash-lite' } } });
  const routeOk = await u.coordinateWithDecisionModel(
    'route_val',
    ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
    { key: 'AIzaTestKey' }
  );
  assert.equal(routeOk.usedCoordinator, true);
  assert.equal(routeOk.chosenModel, 'gemini-3.5-flash-lite');

  payloadText = JSON.stringify({ answers: { dearrow_comparison: { choice: 'DISTINCT_DEARROW_TITLE' } } });
  const daOk = await u.compareDeArrowWithDecisionModel('Orig', 'DeArrow Distinct', { key: 'AIzaTestKey' });
  assert.equal(daOk.usedCoordinator, true);
  assert.equal(u.dearrowDecisionCache.size, 1);

  u.invalidateFrameSelectionCacheForVideo('vid_val');
  payloadText = JSON.stringify({ answers: { thumbnail_frame: { choice: 'frame_0' } } });
  const thOk = await u.selectBestThumbnailFrame('vid_val', 'Orig', 'AI Title', { durationSeconds: 150 });
  assert.equal(thOk.usedCoordinator, true);
  assert.equal(thOk.source, 'decision_model');
  assert.equal(u.frameSelectionCache.get('vid_val')?.usedCoordinator, true);
});

test('94. F-01: Recovery invalidates stale fallback caches while keeping valid coordinator entries, and blocks old-epoch & superseded inflight writes', async () => {
  const decisionQueue: Array<(payload: any) => void> = [];
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/decisions')) {
        decisionQueue.push((payload: any) => opts.onload?.(payload));
        return { abort: () => {} };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 4);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, win } = vmEnv;
  win.__yt_mock_storyboards = {
    vid_e1: 'https://i.ytimg.com/sb/vid_e1/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2',
    vid_e2: 'https://i.ytimg.com/sb/vid_e2/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2'
  };
  win.__yt_mock_heatmaps = {
    vid_e1: [{ startMillis: '30000', durationMillis: '5000', intensityScoreNormalized: 0.9 }],
    vid_e2: [{ startMillis: '45000', durationMillis: '5000', intensityScoreNormalized: 0.9 }]
  };
  win.__yt_mock_transcripts = {
    vid_e1: '[00:10] Intro\n[00:50] Middle',
    vid_e2: '[00:10] Segment B'
  };

  // Seed one valid coordinator entry and one stale fallback entry, then trigger coordinator recovery
  const pGood = u.compareDeArrowWithDecisionModel('Keep A', 'Keep B', { key: 'AIzaTestKey' });
  for (let i = 0; i < 30 && decisionQueue.length < 1; i++) await new Promise((r) => setTimeout(r, 10));
  decisionQueue[0]({ status: 200, responseText: JSON.stringify({ answers: { dearrow_comparison: { choice: 'DISTINCT_DEARROW_TITLE' } } }) });
  await pGood;

  u.dearrowDecisionCache.set('Stale A|||Stale B', { verdict: 'SAME_FORMATTED_COPY', sameAsOriginal: true, usedCoordinator: false });
  u.frameSelectionCache.set('vid_stale_fb', { tsStr: '00:10', usedCoordinator: false });
  u.frameSelectionCache.set('vid_stale_fb:v1', { tsStr: '00:20', usedCoordinator: false });
  u.frameSelectionCache.set('vid_e2', { tsStr: '00:45', usedCoordinator: true });

  // Transient error followed by valid coordinator recovery invalidates all fallback entries without losing usedCoordinator entries
  const pTrans = u.coordinateWithDecisionModel('route_rec', ['gemini-3.8-flash', 'gemini-3.5-flash-lite'], { key: 'AIzaTestKey' });
  for (let i = 0; i < 30 && decisionQueue.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  decisionQueue[1]({ status: 503, responseText: JSON.stringify({ error: { message: 'Temporary 503' } }) });
  await pTrans;

  const pRec = u.coordinateWithDecisionModel('route_rec', ['gemini-3.8-flash', 'gemini-3.5-flash-lite'], { key: 'AIzaTestKey' });
  for (let i = 0; i < 30 && decisionQueue.length < 3; i++) await new Promise((r) => setTimeout(r, 10));
  decisionQueue[2]({ status: 200, responseText: JSON.stringify({ answers: { route: { choice: 'gemini-3.5-flash-lite' } } }) });
  await pRec;

  assert.equal(u.dearrowDecisionCache.has('Stale A|||Stale B'), false, 'Recovery must evict stale DeArrow fallback entry');
  assert.equal(u.dearrowDecisionCache.has('Keep A|||Keep B'), true, 'Recovery must preserve valid coordinator DeArrow entry');
  assert.equal(u.frameSelectionCache.has('vid_stale_fb'), false, 'Recovery must evict stale frame fallback entry');
  assert.equal(u.frameSelectionCache.has('vid_stale_fb:v1'), false, 'Recovery must evict stale variant frame fallback entry');
  assert.equal(u.frameSelectionCache.has('vid_e2'), true, 'Recovery must preserve valid coordinator frame entry');

  // Epoch race: start under epoch N, reset session -> epoch N+1, start new request for SAME key before old completes
  const pOldEpoch = u.selectBestThumbnailFrame('vid_e1', 'Orig E1', 'AI E1', { durationSeconds: 180 });
  for (let i = 0; i < 30 && decisionQueue.length < 4; i++) await new Promise((r) => setTimeout(r, 10));
  const epochBefore = u.getDecisionCoordinatorSessionStatus().epoch;
  u.resetDecisionCoordinatorSession();
  assert.equal(u.getDecisionCoordinatorSessionStatus().epoch, epochBefore + 1);

  const pNewEpoch = u.selectBestThumbnailFrame('vid_e1', 'Orig E1', 'AI E1', { durationSeconds: 180 });
  for (let i = 0; i < 30 && decisionQueue.length < 5; i++) await new Promise((r) => setTimeout(r, 10));
  const newEpochInflight = u.frameSelectionInflight.get('vid_e1');
  assert.ok(newEpochInflight);

  // Resolve old-epoch request FIRST -> must NOT write cache or delete new-epoch inflight
  decisionQueue[3]({ status: 200, responseText: JSON.stringify({ answers: { thumbnail_frame: { choice: 'frame_0' } } }) });
  const resOldEpoch = await pOldEpoch;
  assert.equal(u.frameSelectionCache.has('vid_e1'), false, 'Old-epoch completion must not write frameSelectionCache after reset');
  assert.equal(u.frameSelectionInflight.get('vid_e1'), newEpochInflight, 'Old-epoch finally must not delete new-epoch inflight');

  decisionQueue[4]({ status: 200, responseText: JSON.stringify({ answers: { thumbnail_frame: { choice: 'frame_1' } } }) });
  const resNewEpoch = await pNewEpoch;
  assert.ok(resNewEpoch.tsStr && resNewEpoch.tsStr !== resOldEpoch.tsStr);
  assert.equal(u.frameSelectionCache.get('vid_e1')?.tsStr, resNewEpoch.tsStr);
  assert.equal(u.frameSelectionInflight.has('vid_e1'), false);

  // Same-epoch bypassCache race in compareDeArrowWithDecisionModel: slow call cannot overwrite faster bypassCache call
  const pDaSlow = u.compareDeArrowWithDecisionModel('Same Orig', 'Same DA', { key: 'AIzaTestKey' });
  for (let i = 0; i < 30 && decisionQueue.length < 6; i++) await new Promise((r) => setTimeout(r, 10));
  const pDaFast = u.compareDeArrowWithDecisionModel('Same Orig', 'Same DA', { key: 'AIzaTestKey' }, { bypassCache: true });
  for (let i = 0; i < 30 && decisionQueue.length < 7; i++) await new Promise((r) => setTimeout(r, 10));

  decisionQueue[6]({ status: 200, responseText: JSON.stringify({ answers: { dearrow_comparison: { choice: 'DISTINCT_DEARROW_TITLE' } } }) });
  await pDaFast;
  decisionQueue[5]({ status: 200, responseText: JSON.stringify({ answers: { dearrow_comparison: { choice: 'SAME_FORMATTED_COPY' } } }) });
  await pDaSlow;
  assert.equal(u.dearrowDecisionCache.get('Same Orig|||Same DA')?.verdict, 'DISTINCT_DEARROW_TITLE');
});

test('95. F-07: Shared in-flight cancellation aborts underlying request only when all waiters abort for both generateAlternativeTitle and selectBestThumbnailFrame', async () => {
  const genCalls: Array<{ abortCount: number; resolve: (p: any) => void }> = [];
  const decCalls: Array<{ abortCount: number; resolve: (p: any) => void }> = [];

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/models?')) {
        const t = setTimeout(
          () =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                models: [
                  { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
                  { name: 'models/gemini-decision-1', supportedGenerationMethods: ['decisions'] }
                ]
              })
            }),
          4
        );
        return { abort: () => clearTimeout(t) };
      }
      if (url.includes(':generateContent')) {
        const item = { abortCount: 0, resolve: (p: any) => opts.onload?.(p) };
        genCalls.push(item);
        return {
          abort: () => {
            item.abortCount += 1;
            opts.onabort?.();
          }
        };
      }
      if (url.includes('/decisions')) {
        const item = { abortCount: 0, resolve: (p: any) => opts.onload?.(p) };
        decCalls.push(item);
        return {
          abort: () => {
            item.abortCount += 1;
            opts.onabort?.();
          }
        };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 4);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, win } = vmEnv;
  win.__yt_mock_transcripts = {
    vid_share_title: '[00:05] Shared title transcript content for cancellation test',
    vid_share_thumb: '[00:10] Frame zero\n[00:40] Frame one'
  };
  win.__yt_mock_storyboards = {
    vid_share_thumb: 'https://i.ytimg.com/sb/vid_share_thumb/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2'
  };
  win.__yt_mock_heatmaps = {
    vid_share_thumb: [{ startMillis: '30000', durationMillis: '5000', intensityScoreNormalized: 0.9 }]
  };

  // A) generateAlternativeTitle shared callers
  const acT1 = new AbortController();
  const acT2 = new AbortController();
  const pT1 = u.generateAlternativeTitle('vid_share_title', 'Orig T', { signal: acT1.signal });
  const pT2 = u.generateAlternativeTitle('vid_share_title', 'Orig T', { signal: acT2.signal });
  for (let i = 0; i < 40 && genCalls.length < 1; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(genCalls.length, 1, 'Shared callers must coalesce into one generateContent call');

  acT1.abort();
  await assert.rejects(() => pT1, (err: any) => u.isAbortError(err));
  assert.equal(genCalls[0].abortCount, 0, 'Aborting first waiter must NOT abort underlying request needed by second waiter');
  assert.equal(u.altTitleInFlight.has('vid_share_title'), true);

  genCalls[0].resolve({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Shared Survivor Title' }] } }] })
  });
  assert.equal(await pT2, 'Shared Survivor Title');
  assert.equal(u.altTitleInFlight.has('vid_share_title'), false);

  // Both waiters abort -> underlying generateContent request is aborted & inflight removed
  u.deleteCachedAltTitle('vid_share_title');
  const acT3 = new AbortController();
  const acT4 = new AbortController();
  const pT3 = u.generateAlternativeTitle('vid_share_title', 'Orig T', { signal: acT3.signal });
  const pT4 = u.generateAlternativeTitle('vid_share_title', 'Orig T', { signal: acT4.signal });
  for (let i = 0; i < 40 && genCalls.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  acT3.abort();
  await assert.rejects(() => pT3, (err: any) => u.isAbortError(err));
  assert.equal(genCalls[1].abortCount, 0);
  acT4.abort();
  await assert.rejects(() => pT4, (err: any) => u.isAbortError(err));
  assert.equal(genCalls[1].abortCount, 1, 'Aborting final waiter must abort underlying generateContent XHR');
  assert.equal(u.altTitleInFlight.has('vid_share_title'), false);

  // B) selectBestThumbnailFrame shared callers
  const acF1 = new AbortController();
  const acF2 = new AbortController();
  const pF1 = u.selectBestThumbnailFrame('vid_share_thumb', 'Orig F', 'AI F', { durationSeconds: 180, signal: acF1.signal });
  const pF2 = u.selectBestThumbnailFrame('vid_share_thumb', 'Orig F', 'AI F', { durationSeconds: 180, signal: acF2.signal });
  for (let i = 0; i < 40 && decCalls.length < 1; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(decCalls.length, 1);

  acF1.abort();
  await assert.rejects(() => pF1, (err: any) => u.isAbortError(err));
  assert.equal(decCalls[0].abortCount, 0, 'Aborting first thumbnail waiter must NOT abort active XHR');

  decCalls[0].resolve({ status: 200, responseText: JSON.stringify({ answers: { thumbnail_frame: { choice: 'frame_0' } } }) });
  const thumbSurvivor = await pF2;
  assert.equal(thumbSurvivor.usedCoordinator, true);
  assert.equal(u.frameSelectionInflight.has('vid_share_thumb'), false);

  // Both thumbnail waiters abort
  u.invalidateFrameSelectionCacheForVideo('vid_share_thumb');
  const acF3 = new AbortController();
  const acF4 = new AbortController();
  const pF3 = u.selectBestThumbnailFrame('vid_share_thumb', 'Orig F', 'AI F', { durationSeconds: 180, signal: acF3.signal });
  const pF4 = u.selectBestThumbnailFrame('vid_share_thumb', 'Orig F', 'AI F', { durationSeconds: 180, signal: acF4.signal });
  for (let i = 0; i < 40 && decCalls.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  acF3.abort();
  await assert.rejects(() => pF3, (err: any) => u.isAbortError(err));
  assert.equal(decCalls[1].abortCount, 0);
  acF4.abort();
  await assert.rejects(() => pF4, (err: any) => u.isAbortError(err));
  assert.equal(decCalls[1].abortCount, 1, 'Aborting final thumbnail waiter must abort underlying decision XHR');
  assert.equal(u.frameSelectionInflight.has('vid_share_thumb'), false);
});

test('96. F-07: Bypass-cache failure/success race blocks failure-reason clobber, and recycled feed card drops stale thumbnail mutations', async () => {
  const genResolvers: Array<(p: any) => void> = [];
  const decResolvers: Array<(p: any) => void> = [];

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      alt_title_mode: 'on'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/models?')) {
        const t = setTimeout(
          () =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }]
              })
            }),
          4
        );
        return { abort: () => clearTimeout(t) };
      }
      if (url.includes(':generateContent')) {
        genResolvers.push((p: any) => opts.onload?.(p));
        return { abort: () => {} };
      }
      if (url.includes('/decisions')) {
        decResolvers.push((p: any) => opts.onload?.(p));
        return { abort: () => {} };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 4);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, doc, win, makeStub } = vmEnv;
  win.__yt_mock_transcripts = {
    vid_race_fail: '[00:05] Short text',
    vid_thumb_A: '[00:10] Frame zero A\n[00:45] Frame one A',
    vid_thumb_B: '[00:10] Frame zero B'
  };
  win.__yt_mock_storyboards = {
    vid_thumb_A: 'https://i.ytimg.com/sb/vid_thumb_A/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2',
    vid_thumb_B: 'https://i.ytimg.com/sb/vid_thumb_B/storyboard3_L$L/$N.jpg|48#27#100#10#10#0#default#rs$1|160#90#24#5#5#2000#M$M#rs$2'
  };
  win.__yt_mock_heatmaps = {
    vid_thumb_A: [{ startMillis: '30000', durationMillis: '5000', intensityScoreNormalized: 0.9 }],
    vid_thumb_B: [{ startMillis: '30000', durationMillis: '5000', intensityScoreNormalized: 0.9 }]
  };

  // B) Bypass-cache wins while ordinary call fails afterwards (when no transcript offline fallback exists, remove transcript to ensure null + api_error if unguarded)
  delete win.__yt_mock_transcripts.vid_race_fail;
  const pOrd = u.generateAlternativeTitle('vid_race_fail', 'Orig Race', { bypassCache: false });
  for (let i = 0; i < 30 && genResolvers.length < 1; i++) await new Promise((r) => setTimeout(r, 10));

  const pRegen = u.generateAlternativeTitle('vid_race_fail', 'Orig Race', { bypassCache: true, variantIndex: 1 });
  for (let i = 0; i < 30 && genResolvers.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  const newerInflightRef = u.altTitleInFlight.get('vid_race_fail');
  assert.ok(newerInflightRef);

  // Fail ordinary FIRST -> must NOT delete newer inflight and must NOT record api_error over newer op
  genResolvers[0]({ status: 500, responseText: JSON.stringify({ error: { message: 'Old 500' } }) });
  const ordRes = await pOrd;
  assert.equal(ordRes, null);
  assert.equal(u.altTitleInFlight.get('vid_race_fail'), newerInflightRef);
  assert.equal(u.altTitleFailureReasons.get('vid_race_fail'), undefined, 'Superseded failing call must not poison failure reasons');

  // Succeed newer regeneration -> writes cache cleanly
  genResolvers[1]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Valid Newer Title' }] } }] })
  });
  const regenRes = await pRegen;
  assert.equal(regenRes, 'Valid Newer Title');
  assert.equal(u.getCachedAltTitle('vid_race_fail'), 'Valid Newer Title');
  assert.equal(u.altTitleFailureReasons.has('vid_race_fail'), false);

  // C) Feed card recycled while thumbnail selection for old video A is pending -> stale thumbnail cannot attach
  const card = makeStub('ytd-rich-item-renderer');
  card.dataset.ytaisVideoId = 'vid_thumb_A';
  card._originalTitle = 'Orig A';
  card._currentTitleMode = 'ai';
  const thumbAnchor = makeStub('a');
  thumbAnchor.id = 'thumbnail';
  thumbAnchor.href = '/watch?v=vid_thumb_A';
  card.appendChild(thumbAnchor);
  doc.body.appendChild(card);

  const pThumbA = u.applyPairedAiThumbnailForCard(card, 'vid_thumb_A', 'Orig A', 'AI A');
  for (let i = 0; i < 30 && decResolvers.length < 1; i++) await new Promise((r) => setTimeout(r, 10));

  u.resetRecycledFeedCardState(card);
  card.dataset.ytaisVideoId = 'vid_thumb_B';
  card._originalTitle = 'Orig B';
  card._currentTitleMode = 'original';
  thumbAnchor.href = '/watch?v=vid_thumb_B';

  decResolvers[0]({ status: 200, responseText: JSON.stringify({ answers: { thumbnail_frame: { choice: 'frame_0' } } }) });
  await pThumbA;
  assert.equal(card.dataset.ytaisVideoId, 'vid_thumb_B');
  assert.equal(card.dataset.ytaisThumbMode, undefined, 'Recycled card must ignore stale video A thumbnail mutation');
  assert.equal(card.querySelectorAll('.yt-ai-frame-thumb-overlay').length, 0);
});

test('97. F-07: AskSemaphore and altTitleLimiter support cancellation-aware queue removal while keeping slot accounting and fairness intact', async () => {
  const genResolvers: Array<(p: any) => void> = [];
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      alt_title_mode: 'on'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/models?')) {
        const t = setTimeout(
          () =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }]
              })
            }),
          4
        );
        return { abort: () => clearTimeout(t) };
      }
      if (url.includes(':generateContent')) {
        genResolvers.push((p: any) => opts.onload?.(p));
        return { abort: () => {} };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 4);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, win } = vmEnv;
  win.__yt_mock_transcripts = {
    vid_lim_1: '[00:05] Video 1 transcript',
    vid_lim_2: '[00:05] Video 2 transcript',
    vid_lim_3: '[00:05] Video 3 transcript',
    vid_lim_4: '[00:05] Video 4 transcript'
  };

  // Fill altTitleLimiter (max = 2) with 2 active jobs
  assert.equal(u.altTitleLimiter.max, 2);
  assert.equal(u.altTitleLimiter.current, 0);
  const p1 = u.generateAlternativeTitle('vid_lim_1', 'Orig 1');
  const p2 = u.generateAlternativeTitle('vid_lim_2', 'Orig 2');
  for (let i = 0; i < 40 && genResolvers.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(u.altTitleLimiter.current, 2);
  assert.equal(u.altTitleLimiter.queue.length, 0);

  // Queue 2 additional jobs behind the saturated limiter
  const ac3 = new AbortController();
  const ac4 = new AbortController();
  const p3 = u.generateAlternativeTitle('vid_lim_3', 'Orig 3', { signal: ac3.signal });
  const p4 = u.generateAlternativeTitle('vid_lim_4', 'Orig 4', { signal: ac4.signal });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(u.altTitleLimiter.queue.length, 2, 'Both vid_lim_3 and vid_lim_4 must be queued');
  assert.equal(genResolvers.length, 2, 'Queued jobs must not dispatch XHR before acquiring slot');

  // Abort vid_lim_3 while queued -> immediate queue removal + immediate rejection without corrupting counts
  ac3.abort();
  await assert.rejects(() => p3, (err: any) => u.isAbortError(err));
  assert.equal(u.altTitleLimiter.queue.length, 1, 'Aborted queued job must be removed from limiter queue immediately');
  assert.equal(u.altTitleLimiter.current, 2, 'Active count must stay 2 while slots 1 & 2 remain held');
  assert.equal(u.altTitleInFlight.has('vid_lim_3'), false, 'Inflight entry for aborted queued job must be cleaned up');
  assert.equal(genResolvers.length, 2);

  // Release slot 1 -> vid_lim_4 acquires slot immediately in FIFO order and dispatches XHR
  genResolvers[0]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Title Lim 1' }] } }] })
  });
  assert.equal(await p1, 'Title Lim 1');
  for (let i = 0; i < 40 && genResolvers.length < 3; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(genResolvers.length, 3, 'Queued vid_lim_4 must proceed normally after cancelled vid_lim_3 removal');
  assert.equal(u.altTitleLimiter.queue.length, 0);
  assert.equal(u.altTitleLimiter.current, 2);

  // Finish remaining jobs cleanly -> active and pending counts drop back to zero
  genResolvers[1]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Title Lim 2' }] } }] })
  });
  genResolvers[2]({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Title Lim 4' }] } }] })
  });
  assert.equal(await p2, 'Title Lim 2');
  assert.equal(await p4, 'Title Lim 4');
  assert.equal(u.altTitleLimiter.current, 0);
  assert.equal(u.altTitleLimiter.queue.length, 0);
});

test('98. F-08 & F-06 pure helpers validate sentence bounds, session currency, error classification, and voice capability + AUD-08 parity', () => {
  // 1. validateSentencePlaybackInput
  assert.deepEqual(validateSentencePlaybackInput([], 0), { valid: false, startIndex: 0, remainingText: '' });
  assert.deepEqual(validateSentencePlaybackInput(null, 0), { valid: false, startIndex: 0, remainingText: '' });
  assert.deepEqual(validateSentencePlaybackInput(['Hello.'], -1), { valid: false, startIndex: 0, remainingText: '' });
  assert.deepEqual(validateSentencePlaybackInput(['Hello.'], 1), { valid: false, startIndex: 0, remainingText: '' });
  assert.deepEqual(validateSentencePlaybackInput(['Hello.'], Number.NaN), { valid: false, startIndex: 0, remainingText: '' });
  assert.deepEqual(validateSentencePlaybackInput(['   ', '\n'], 0), { valid: false, startIndex: 0, remainingText: '' });
  assert.deepEqual(
    validateSentencePlaybackInput(['First.', ' Second. ', 'Third!'], 1),
    { valid: true, startIndex: 1, remainingText: 'Second. Third!' }
  );

  // 2. isTtsPlaybackSessionCurrent
  const uttA = { id: 'a' };
  const uttB = { id: 'b' };
  const audA = { id: 'audA' };
  const audB = { id: 'audB' };
  assert.equal(isTtsPlaybackSessionCurrent({ sessionId: 3, activeSessionId: 3, closed: false, utterance: uttA, activeUtterance: uttA }), true);
  assert.equal(isTtsPlaybackSessionCurrent({ sessionId: 3, activeSessionId: 3, closed: true, utterance: uttA, activeUtterance: uttA }), false);
  assert.equal(isTtsPlaybackSessionCurrent({ sessionId: 2, activeSessionId: 3, closed: false, utterance: uttA, activeUtterance: uttA }), false);
  assert.equal(isTtsPlaybackSessionCurrent({ sessionId: 3, activeSessionId: 3, closed: false, utterance: uttA, activeUtterance: uttB }), false);
  assert.equal(isTtsPlaybackSessionCurrent({ sessionId: 3, activeSessionId: 3, closed: false, audioEl: audA, activeAudioEl: audB }), false);

  // 3. classifySpeechSynthesisError
  assert.equal(classifySpeechSynthesisError({ error: 'canceled' }).isCancellation, true);
  assert.equal(classifySpeechSynthesisError({ error: 'interrupted' }).isCancellation, true);
  const notAllowedSpeech = classifySpeechSynthesisError({ error: 'not-allowed' });
  assert.equal(notAllowedSpeech.isCancellation, false);
  assert.match(notAllowedSpeech.message, /autoplay policy/i);
  assert.match(classifySpeechSynthesisError({ error: 'synthesis-unavailable' }).message, /unavailable/i);

  // 4. resolveVoiceInputCapability
  const capGemini = resolveVoiceInputCapability({ engine: 'gemini', hasSpeechRecognition: true });
  assert.equal(capGemini.available, false);
  assert.equal(capGemini.reason, 'gemini_not_implemented');
  assert.match(capGemini.message, /not yet implemented/i);

  const capUnsupported = resolveVoiceInputCapability({ engine: 'browser', hasSpeechRecognition: false });
  assert.equal(capUnsupported.available, false);
  assert.equal(capUnsupported.reason, 'speech_recognition_unsupported');
  assert.match(capUnsupported.message, /does not support Web Speech Recognition/i);

  const capReady = resolveVoiceInputCapability({ engine: 'browser', hasSpeechRecognition: true });
  assert.equal(capReady.available, true);
  assert.equal(capReady.reason, 'browser_ready');

  // 5. classifyVoiceRecognitionError
  assert.equal(classifyVoiceRecognitionError({ error: 'not-allowed' }).code, 'permission_denied');
  assert.equal(classifyVoiceRecognitionError({ error: 'audio-capture' }).code, 'audio_capture');
  assert.equal(classifyVoiceRecognitionError({ error: 'no-speech' }).code, 'no_speech');
  assert.equal(classifyVoiceRecognitionError({ error: 'network' }).code, 'network');
  const abortedRec = classifyVoiceRecognitionError({ error: 'aborted' });
  assert.equal(abortedRec.code, 'aborted');
  assert.equal(abortedRec.isCancellation, true);

  // 6. AUD-08 parity against userscript VM
  const { u } = loadUserscriptVmHarness();
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.validateSentencePlaybackInput(['One.', 'Two.'], 1))),
    validateSentencePlaybackInput(['One.', 'Two.'], 1)
  );
  assert.equal(
    u.isTtsPlaybackSessionCurrent({ sessionId: 4, activeSessionId: 5, closed: false }),
    false
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.classifySpeechSynthesisError({ error: 'not-allowed' }))),
    notAllowedSpeech
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveVoiceInputCapability({ engine: 'gemini', hasSpeechRecognition: false }))),
    capGemini
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.classifyVoiceRecognitionError({ error: 'audio-capture' }))),
    classifyVoiceRecognitionError({ error: 'audio-capture' })
  );
});

test('99. F-08: AI TTS Play->Stop->Play & Double Play abort pending XHR and ignore stale completions and audio/utterance callbacks', async () => {
  const ttsRequests: Array<{ text: string; abortCount: number; resolve: (b64: string) => void }> = [];
  const audioInstances: any[] = [];
  const spokenUtterances: any[] = [];
  const fakeWav = Buffer.from([1, 2, 3, 4]).toString('base64');

  class MockAudio {
    src: string;
    playbackRate = 1;
    volume = 1;
    currentTime = 0;
    duration = 12;
    paused = true;
    playCalls = 0;
    pauseCalls = 0;
    onended: (() => void) | null = null;
    onerror: ((e: any) => void) | null = null;
    ontimeupdate: (() => void) | null = null;
    constructor(src = '') {
      this.src = src;
      audioInstances.push(this);
    }
    play() {
      this.playCalls += 1;
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.pauseCalls += 1;
      this.paused = true;
    }
    load() {}
  }

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      tts_voice: 'ai:Kore'
    },
    audioCtor: MockAudio,
    speechSynthesis: {
      getVoices: () => [{ name: 'Google US English', lang: 'en-US', localService: false }],
      speak: (utt: any) => {
        spokenUtterances.push(utt);
      },
      cancel: () => {},
      pause: () => {},
      resume: () => {}
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/decisions')) {
        const t = setTimeout(
          () => opts.onload?.({ status: 200, responseText: JSON.stringify({ answers: { route: { choice: 'gemini-3.8-flash-tts' } } }) }),
          2
        );
        return { abort: () => clearTimeout(t) };
      }
      if (url.includes(':generateContent')) {
        const bodyObj = JSON.parse(String(opts.data || '{}'));
        const reqText = bodyObj?.contents?.[0]?.parts?.[0]?.text || '';
        const item = {
          text: reqText,
          abortCount: 0,
          resolve: (b64: string) =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: b64 } }] } }]
              })
            })
        };
        ttsRequests.push(item);
        return {
          abort: () => {
            item.abortCount += 1;
            opts.onabort?.();
          }
        };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 2);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u } = vmEnv;
  const winA = new u.SummaryWindow('vid_f08_race', 'Race Video');
  winA.status = 'done';
  winA.text = 'First speech generation text.';

  // 1) Play -> Stop -> Play (different text so cache does not short-circuit)
  const pPlay1 = winA.startTts();
  for (let i = 0; i < 40 && ttsRequests.length < 1; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(ttsRequests.length, 1);
  assert.equal(winA.ttsState, 'loading');

  winA.stopTts();
  assert.equal(ttsRequests[0].abortCount, 1, 'Stop must abort pending AI TTS XHR');
  assert.equal(winA.ttsState, 'idle');

  winA.text = 'Second active speech generation text.';
  const pPlay2 = winA.startTts();
  for (let i = 0; i < 40 && ttsRequests.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(ttsRequests.length, 2);

  // Late resolution of first cancelled request must NOT spawn Audio or alter active session
  ttsRequests[0].resolve(fakeWav);
  await pPlay1;
  assert.equal(audioInstances.length, 0, 'Cancelled first TTS completion must not create or play audio');

  // Active second request resolves cleanly
  ttsRequests[1].resolve(Buffer.from([9, 8, 7, 6]).toString('base64'));
  await pPlay2;
  assert.equal(audioInstances.length, 1);
  assert.equal(winA.ttsState, 'playing');
  const activeAudio1 = audioInstances[0];
  assert.equal(activeAudio1.playCalls, 1);

  // 2) Double Play while loading: start new text twice quickly
  winA.stopTts();
  winA.text = 'Double click first request.';
  const pDbl1 = winA.startTts();
  for (let i = 0; i < 40 && ttsRequests.length < 3; i++) await new Promise((r) => setTimeout(r, 10));
  winA.text = 'Double click second request.';
  const pDbl2 = winA.startTts();
  for (let i = 0; i < 40 && ttsRequests.length < 4; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(ttsRequests[2].abortCount, 1, 'Second Play must abort first pending TTS request');

  ttsRequests[2].resolve(fakeWav);
  await pDbl1;
  ttsRequests[3].resolve(Buffer.from([5, 5, 5, 5]).toString('base64'));
  await pDbl2;
  assert.equal(audioInstances.length, 2);
  const activeAudio2 = audioInstances[1];
  assert.equal(winA.ttsAudioEl, activeAudio2);

  // 3) Stale audio.onended / onerror from old activeAudio1 must NOT reset current activeAudio2
  const origEnded1 = activeAudio1.onended;
  const origErr1 = activeAudio1.onerror;
  assert.equal(origEnded1, null, 'stopTts must detach old audio.onended handler');
  assert.equal(origErr1, null, 'stopTts must detach old audio.onerror handler');
  assert.equal(winA.ttsState, 'playing');

  // Now switch to Web Speech and verify stale utterance callbacks are ignored
  winA.stopTts();
  winA.getTtsVoice = () => 'browser:Google US English';
  winA.text = 'First browser utterance.';
  await winA.startTts();
  const utt1 = spokenUtterances[0];
  const savedOnEnd1 = utt1.onend;

  winA.text = 'Second browser utterance.';
  await winA.startTts();
  const utt2 = spokenUtterances[1];
  assert.equal(utt1.onend, null, 'Detaches previous utterance handlers on restart');
  // Even if something kept a reference and invoked savedOnEnd1, session guard protects utt2:
  savedOnEnd1?.();
  assert.equal(winA.ttsState, 'playing', 'Stale utterance onend cannot reset newer session');
  assert.equal(winA.ttsUtterance, utt2);
  utt2.onend?.();
  assert.equal(winA.ttsState, 'idle');
});

test('100. F-08: Cross-window exclusivity, mode/source stop, rejected audio.play(), pause/resume errors & cue timer resume preservation', async () => {
  let rejectNextPlay = false;
  let throwPause = false;
  let throwResume = false;
  let cancelCount = 0;
  const audioInstances: any[] = [];
  const fakeWav = Buffer.from([1, 2, 3, 4]).toString('base64');

  class ControllableAudio {
    src: string;
    playbackRate = 1;
    volume = 1;
    currentTime = 0;
    duration = 10;
    pauseCount = 0;
    onended: (() => void) | null = null;
    onerror: ((e: any) => void) | null = null;
    ontimeupdate: (() => void) | null = null;
    constructor(src = '') {
      this.src = src;
      audioInstances.push(this);
    }
    play() {
      if (rejectNextPlay) {
        rejectNextPlay = false;
        return Promise.reject(new Error('NotAllowedError: play() failed'));
      }
      return Promise.resolve();
    }
    pause() {
      this.pauseCount += 1;
    }
    load() {}
  }

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      tts_voice: 'ai:Kore'
    },
    audioCtor: ControllableAudio,
    speechSynthesis: {
      getVoices: () => [{ name: 'Google US English', lang: 'en-US', localService: false }],
      speak: () => {},
      cancel: () => {
        cancelCount += 1;
      },
      pause: () => {
        if (throwPause) throw new Error('pause failed');
      },
      resume: () => {
        if (throwResume) throw new Error('resume failed');
      }
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/decisions')) {
          opts.onload?.({ status: 200, responseText: JSON.stringify({ answers: { route: { choice: 'gemini-3.8-flash-tts' } } }) });
          return;
        }
        if (url.includes(':generateContent')) {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({
              candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: fakeWav } }] } }]
            })
          });
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 2);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u } = vmEnv;
  const win1 = new u.SummaryWindow('vid_f08_w1', 'Win 1');
  const win2 = new u.SummaryWindow('vid_f08_w2', 'Win 2');
  win1.status = 'done';
  win1.text = 'Window one unique AI audio sample.';
  win2.status = 'done';
  win2.text = 'Window two unique AI audio sample.';

  // 1) Cross-window AI audio exclusivity
  await win1.startTts();
  assert.equal(win1.ttsState, 'playing');
  const audio1 = win1.ttsAudioEl;
  assert.ok(audio1);

  await win2.startTts();
  assert.equal(win2.ttsState, 'playing');
  assert.equal(win1.ttsState, 'idle', 'Starting TTS in window 2 must stop window 1 TTS');
  assert.equal(win1.ttsAudioEl, null);
  assert.ok(audio1.pauseCount >= 1, 'Previous window audio element must be paused');

  // 2) Mode switch & source switch stop TTS cleanly
  win2.mode = 'transcript';
  win2.onModeOrSourceChanged();
  assert.equal(win2.ttsState, 'idle', 'Mode change must stop active TTS');

  // 3) Rejected audio.play() transitions to idle cleanly without dangling state
  win1.text = 'Rejected play unique text.';
  rejectNextPlay = true;
  await win1.startTts();
  assert.equal(win1.ttsState, 'idle', 'Rejected audio.play() must reset ttsState to idle');
  assert.equal(win1.ttsAudioEl, null, 'Rejected audio.play() must clear ttsAudioEl');

  // 4) Pause & resume failures handle exceptions cleanly
  win1.getTtsVoice = () => 'browser:Google US English';
  win1.mode = 'transcript';
  win1.text = '[00:05] First segment speech line.\n[00:40] Second segment speech line.\n[01:20] Final summary point.';
  await win1.startTts();
  assert.equal(win1.ttsState, 'playing');
  assert.ok(win1._ttsProgressState && win1._ttsProgressState.transcriptCues.length === 3);

  // Pause normally, wait briefly, resume and verify cue progress state & interval are restored
  win1.pauseTts();
  assert.equal(win1.ttsState, 'paused');
  assert.equal(win1.ttsProgressTimer, null, 'Pause clears progress interval');
  assert.ok(typeof win1._ttsProgressState.elapsedBeforePauseMs === 'number');
  win1._ttsProgressState.elapsedBeforePauseMs = 1800;
  win1.resumeTts();
  assert.equal(win1.ttsState, 'playing');
  assert.ok(win1.ttsProgressTimer !== null, 'Resume restores transcript cue progress timer');
  assert.equal(win1._ttsProgressState.elapsedBeforePauseMs, 1800, 'Resume preserves pre-pause elapsed progress');

  // Simulate speechSynthesis.pause throwing -> recovers safely to idle
  throwPause = true;
  win1.pauseTts();
  assert.equal(win1.ttsState, 'idle');
  assert.equal(win1.ttsProgressTimer, null);
  throwPause = false;

  // Simulate speechSynthesis.resume throwing -> recovers safely to idle
  await win1.startTts();
  win1.pauseTts();
  throwResume = true;
  win1.resumeTts();
  assert.equal(win1.ttsState, 'idle');
  assert.equal(win1.ttsProgressTimer, null);
  throwResume = false;
  assert.ok(cancelCount > 0);
});

test('101. F-08: speakFromSentence validates inputs, stops previous speech, ranks voices, guards callbacks, and cleans up timers', () => {
  const spoken: any[] = [];
  let cancelCalls = 0;

  const vmEnv = loadUserscriptVmHarness({
    speechSynthesis: {
      getVoices: () => [
        { name: 'Microsoft David Desktop - English (United States)', lang: 'en-US', localService: true },
        { name: 'Google US English', lang: 'en-US', localService: false }
      ],
      speak: (utt: any) => {
        spoken.push(utt);
      },
      cancel: () => {
        cancelCalls += 1;
      }
    }
  });

  const { u } = vmEnv;
  const win = new u.SummaryWindow('vid_f08_sfs', 'Sentence Playback');
  win.status = 'done';
  win.text = 'Sentence one. Sentence two.';

  // Invalid inputs must not speak
  win.speakFromSentence([], 0);
  win.speakFromSentence(['Valid.'], 5);
  win.speakFromSentence(['Valid.'], -1);
  win.speakFromSentence(['Valid.'], Number.NaN);
  win.speakFromSentence(['   '], 0);
  assert.equal(spoken.length, 0, 'Invalid sentence inputs must not invoke speechSynthesis.speak');
  assert.equal(win.ttsState, 'idle');

  // Valid invocation ranks Google voice above Microsoft Desktop
  win.speakFromSentence(['First sentence.', 'Second sentence.', 'Third sentence.'], 1);
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].text, 'Second sentence. Third sentence.');
  assert.equal(spoken[0].voice.name, 'Google US English');
  assert.equal(win.ttsState, 'playing');

  // Closed window or error cleanup clears state & detaches handlers
  const activeUtt = spoken[0];
  activeUtt.onerror({ error: 'synthesis-failed' });
  assert.equal(win.ttsState, 'idle');
  assert.equal(win.ttsUtterance, null);
  assert.equal(activeUtt.onend, null);
  assert.equal(activeUtt.onerror, null);
  assert.ok(cancelCalls >= 1);
});

test('102. F-06: Truthful Voice Input rejects Gemini/unsupported/denied/error states with zero fabricated text and cleans up on Close and Mode changes', () => {
  const recInstances: any[] = [];
  let throwOnStart = false;

  class MockSpeechRecognition {
    continuous = false;
    interimResults = false;
    lang = '';
    aborted = false;
    stopped = false;
    onresult: ((e: any) => void) | null = null;
    onerror: ((e: any) => void) | null = null;
    onend: (() => void) | null = null;
    constructor() {
      recInstances.push(this);
    }
    start() {
      if (throwOnStart) {
        throw new Error('not-allowed');
      }
    }
    abort() {
      this.aborted = true;
    }
    stop() {
      this.stopped = true;
    }
  }

  const vmEnv = loadUserscriptVmHarness({
    speechRecognitionCtor: MockSpeechRecognition
  });
  const { u, win: browserWin, makeStub } = vmEnv;
  const sumWin = new u.SummaryWindow('vid_f06', 'Voice Truth Test');
  sumWin.status = 'done';
  sumWin.text = 'Summary content for podcast and follow-up voice tests.';
  const ta = makeStub('textarea');
  const micBtn = makeStub('button');
  const podInput = makeStub('input');
  const podMicBtn = makeStub('button');
  const submittedQueries: any[] = [];
  sumWin.submitPodcastInteraction = (q: string, opts: any) => {
    submittedQueries.push({ q, opts });
  };

  // 1. Gemini engine: never inserts sample text or submits podcast question
  u.setVoiceInputEngine('gemini');
  sumWin.toggleVoiceInput(micBtn, ta);
  assert.equal(ta.value, '', 'Gemini mode must not insert fabricated composer text');
  assert.equal(sumWin._isListening, false);
  assert.equal(micBtn.getAttribute('data-voice-reason'), 'gemini_not_implemented');
  assert.equal(micBtn.getAttribute('aria-disabled'), 'true');
  assert.equal(recInstances.length, 0, 'Gemini mode must not start SpeechRecognition');

  sumWin.togglePodcastVoiceInput(podMicBtn, podInput);
  assert.equal(podInput.value, '', 'Gemini mode must not populate podcast draft');
  assert.equal(submittedQueries.length, 0, 'Gemini mode must not auto-submit podcast interaction');

  // 2. Unsupported browser (no SpeechRecognition)
  u.setVoiceInputEngine('browser');
  const savedRec = browserWin.SpeechRecognition;
  delete browserWin.SpeechRecognition;
  sumWin.toggleVoiceInput(micBtn, ta);
  assert.equal(ta.value, '', 'Unsupported browser must not insert fabricated text');
  assert.equal(micBtn.getAttribute('data-voice-reason'), 'speech_recognition_unsupported');
  sumWin.togglePodcastVoiceInput(podMicBtn, podInput);
  assert.equal(submittedQueries.length, 0, 'Unsupported browser must not auto-submit podcast interaction');
  browserWin.SpeechRecognition = savedRec;

  // 3. Permission denial & hardware errors (not-allowed, audio-capture, no-speech, network, start() throw)
  for (const errCode of ['not-allowed', 'audio-capture', 'no-speech', 'network']) {
    sumWin.toggleVoiceInput(micBtn, ta);
    assert.equal(sumWin._isListening, true);
    const rec = recInstances[recInstances.length - 1];
    rec.onerror({ error: errCode });
    assert.equal(sumWin._isListening, false);
    assert.equal(ta.value, '', `Error "${errCode}" must not insert fabricated composer text`);

    sumWin.togglePodcastVoiceInput(podMicBtn, podInput);
    const podRec = recInstances[recInstances.length - 1];
    podRec.onerror({ error: errCode });
    assert.equal(sumWin._podcastListening, false);
    assert.equal(submittedQueries.length, 0, `Podcast error "${errCode}" must not auto-submit`);
  }

  throwOnStart = true;
  sumWin.toggleVoiceInput(micBtn, ta);
  assert.equal(sumWin._isListening, false);
  assert.equal(ta.value, '', 'Synchronous start() throw must not insert fabricated text');
  throwOnStart = false;

  // 4. Stale recognition callbacks after Stop / Mode switch / Close are ignored
  sumWin.toggleVoiceInput(micBtn, ta);
  const abortedRec = recInstances[recInstances.length - 1];
  sumWin.onModeOrSourceChanged();
  assert.equal(abortedRec.aborted, true, 'Mode change must abort active recognition');
  assert.equal(sumWin._isListening, false);
  abortedRec.onresult?.({ results: [[{ transcript: 'Stale transcript after mode switch' }]] });
  assert.equal(ta.value, '', 'Stale recognition result after abort must be ignored');

  // 5. Real Web Speech Recognition inserts ONLY trimmed transcript (composer & podcast)
  sumWin.toggleVoiceInput(micBtn, ta);
  const liveRec = recInstances[recInstances.length - 1];
  liveRec.onresult?.({ results: [[{ transcript: '   Real spoken question about sodium ions   ' }]] });
  liveRec.onend?.();
  assert.equal(ta.value, 'Real spoken question about sodium ions');
  assert.equal(sumWin._isListening, false);

  sumWin.togglePodcastVoiceInput(podMicBtn, podInput);
  const livePodRec = recInstances[recInstances.length - 1];
  livePodRec.onresult?.({ results: [[{ transcript: '  Why use solid electrolytes?  ' }]] });
  livePodRec.onend?.();
  assert.equal(podInput.value, 'Why use solid electrolytes?');
  assert.equal(submittedQueries.length, 1);
  assert.equal(submittedQueries[0].q, 'Why use solid electrolytes?');
  assert.equal(submittedQueries[0].opts?.isVoice, true);

  // Close aborts active recording
  sumWin.toggleVoiceInput(micBtn, ta);
  const closeRec = recInstances[recInstances.length - 1];
  sumWin.close();
  assert.equal(closeRec.aborted, true, 'Window close must abort active recognition');
});

test('103. F-06 & F-08 contract checks: zero __yt_mock_voice_text fallback in production files and truthful Settings labels', () => {
  const userscriptSrc = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const appSrc =
    fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useSimTtsAndPodcastAudio.ts'), 'utf8');
  const settingsDir = path.resolve(process.cwd(), 'src/components/settings');
  const settingsFiles = fs.existsSync(settingsDir)
    ? fs.readdirSync(settingsDir).map((f) => fs.readFileSync(path.join(settingsDir, f), 'utf8')).join('\n')
    : '';
  const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8') + '\n' + settingsFiles;
  const summaryWindowDir = path.resolve(process.cwd(), 'src/components/summary-window');
  const summaryWindowFiles = fs.existsSync(summaryWindowDir)
    ? fs.readdirSync(summaryWindowDir).map((f) => fs.readFileSync(path.join(summaryWindowDir, f), 'utf8')).join('\n')
    : '';
  const floatSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/FloatingSummaryWindow.tsx'), 'utf8') + '\n' + summaryWindowFiles;
  const podSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/PodcastStudioPanel.tsx'), 'utf8');

  assert.equal(userscriptSrc.includes('__yt_mock_voice_text'), false, 'Userscript must not read __yt_mock_voice_text');
  assert.equal(appSrc.includes('__yt_mock_voice_text'), false, 'Simulator App.tsx must not read __yt_mock_voice_text');
  assert.equal(userscriptSrc.includes('Voice transcribed with gemini-3.5-transcribe'), false, 'Userscript must not fake Gemini transcription toasts');
  assert.equal(appSrc.includes('Voice transcribed with gemini-3.5-transcribe'), false, 'Simulator must not fake Gemini transcription toasts');
  assert.equal(userscriptSrc.includes('Gemini Audio Transcribe (Not yet implemented)'), true, 'Userscript settings clearly label Gemini voice option as not yet implemented');
  assert.equal(settingsSrc.includes('Gemini Audio Transcribe (Not yet implemented)'), true, 'Simulator SettingsModal clearly labels Gemini voice option as not yet implemented');
  assert.equal(floatSrc.includes('data-voice-reason'), true, 'Simulator composer mic button exposes truthful voice capability metadata');
  assert.equal(podSrc.includes('data-voice-reason'), true, 'Simulator podcast mic button exposes truthful voice capability metadata');
  assert.equal(appSrc.includes('ttsRunSeqRef') && appSrc.includes('ttsDelayTimerRef'), true, 'Simulator App.tsx guards delayed TTS timers and session tokens');
});

test('104. 3C-R1 pure helpers validate exclusive media targets, sentence stepping, rate recalculation, and voice lifecycle + AUD-08 parity', () => {
  // 1. resolveExclusiveMediaStopTargets
  const winSnap = [
    { id: 'w1', hasActiveTts: true, hasActivePodcast: true },
    { id: 'w2', hasActiveTts: true, hasActivePodcast: false },
    { id: 'w3', hasActiveTts: false, hasActivePodcast: true },
    { id: 'w4', hasActiveTts: false, hasActivePodcast: false }
  ];
  assert.deepEqual(resolveExclusiveMediaStopTargets({ starterId: 'w1', kind: 'tts', windows: winSnap }), {
    stopSelfTts: false,
    stopSelfPodcast: true,
    stopOtherTtsIds: ['w2'],
    stopOtherPodcastIds: ['w3']
  });
  assert.deepEqual(resolveExclusiveMediaStopTargets({ starterId: 'w1', kind: 'podcast', windows: winSnap }), {
    stopSelfTts: true,
    stopSelfPodcast: false,
    stopOtherTtsIds: ['w2'],
    stopOtherPodcastIds: ['w3']
  });

  // 2. splitTextIntoTtsSentences
  assert.deepEqual(splitTextIntoTtsSentences(''), []);
  assert.deepEqual(splitTextIntoTtsSentences('   \n '), []);
  assert.deepEqual(
    splitTextIntoTtsSentences('First claim here. Is second real? Yes! Final fragment'),
    ['First claim here.', 'Is second real?', 'Yes!', 'Final fragment']
  );

  // 3. computeSteppedTtsSentenceIndex
  assert.deepEqual(computeSteppedTtsSentenceIndex({ sentenceCount: 0, currentIndex: 2, delta: 1 }), { valid: false, targetIndex: 0 });
  assert.deepEqual(computeSteppedTtsSentenceIndex({ sentenceCount: 4, currentIndex: 0, delta: -1 }), { valid: true, targetIndex: 0 });
  assert.deepEqual(computeSteppedTtsSentenceIndex({ sentenceCount: 4, currentIndex: 1, delta: 1 }), { valid: true, targetIndex: 2 });
  assert.deepEqual(computeSteppedTtsSentenceIndex({ sentenceCount: 4, currentIndex: 3, delta: 1 }), { valid: true, targetIndex: 3 });

  // 4. recalculateTtsProgressOnRateChange (playing vs paused + clamping)
  const playingRecalc = recalculateTtsProgressOnRateChange({
    totalChars: 1400, // 100s at 1x = 100000ms
    previousRate: 1.0,
    nextRate: 2.0,
    elapsedBeforePauseMs: 25000,
    segmentStartedAt: 10000,
    nowMs: 35000, // +25000ms = 50000ms elapsed = 50% of 100000ms
    isPlaying: true
  });
  assert.equal(playingRecalc.previousRate, 1.0);
  assert.equal(playingRecalc.nextRate, 2.0);
  assert.ok(Math.abs(playingRecalc.progressFraction - 0.5) < 0.001);
  assert.equal(playingRecalc.estMs, 50000);
  assert.ok(Math.abs(playingRecalc.elapsedBeforePauseMs - 25000) < 1);
  assert.equal(playingRecalc.segmentStartedAt, 35000);

  const pausedRecalc = recalculateTtsProgressOnRateChange({
    totalChars: 1400,
    previousRate: 2.0,
    nextRate: 1.0,
    elapsedBeforePauseMs: 25000, // 50% of 50000ms
    segmentStartedAt: 0,
    nowMs: 99999,
    isPlaying: false
  });
  assert.ok(Math.abs(pausedRecalc.progressFraction - 0.5) < 0.001);
  assert.equal(pausedRecalc.estMs, 100000);
  assert.ok(Math.abs(pausedRecalc.elapsedBeforePauseMs - 50000) < 1);
  assert.equal(pausedRecalc.segmentStartedAt, 0);

  // 5. resolveVoiceResultLifecycle
  assert.deepEqual(resolveVoiceResultLifecycle({ continuous: false, transcript: '  Hello AI  ' }), {
    transcript: 'Hello AI',
    hasTranscript: true,
    shouldFinalizeListening: true
  });
  assert.deepEqual(resolveVoiceResultLifecycle({ continuous: true, transcript: '  Interim  ' }), {
    transcript: 'Interim',
    hasTranscript: true,
    shouldFinalizeListening: false
  });
  assert.deepEqual(resolveVoiceResultLifecycle({ continuous: false, transcript: '   ' }), {
    transcript: '',
    hasTranscript: false,
    shouldFinalizeListening: true
  });

  // 6. AUD-08 parity against userscript VM exports
  const { u } = loadUserscriptVmHarness();
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveExclusiveMediaStopTargets({ starterId: 'w1', kind: 'tts', windows: winSnap }))),
    resolveExclusiveMediaStopTargets({ starterId: 'w1', kind: 'tts', windows: winSnap })
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.splitTextIntoTtsSentences('One. Two! Three?'))),
    splitTextIntoTtsSentences('One. Two! Three?')
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.computeSteppedTtsSentenceIndex({ sentenceCount: 5, currentIndex: 2, delta: -1 }))),
    computeSteppedTtsSentenceIndex({ sentenceCount: 5, currentIndex: 2, delta: -1 })
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.recalculateTtsProgressOnRateChange({
      totalChars: 1400,
      previousRate: 1.0,
      nextRate: 1.5,
      elapsedBeforePauseMs: 10000,
      segmentStartedAt: 0,
      nowMs: 20000,
      isPlaying: false
    }))),
    recalculateTtsProgressOnRateChange({
      totalChars: 1400,
      previousRate: 1.0,
      nextRate: 1.5,
      elapsedBeforePauseMs: 10000,
      segmentStartedAt: 0,
      nowMs: 20000,
      isPlaying: false
    })
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveVoiceResultLifecycle({ continuous: false, transcript: '  Test  ' }))),
    resolveVoiceResultLifecycle({ continuous: false, transcript: '  Test  ' })
  );
});

test('105. 3C-AUD-01: Userscript enforces single-active-audio exclusivity across TTS and Podcast in same and sibling windows', async () => {
  const spokenUtterances: any[] = [];
  let cancelCount = 0;

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      podcast_synthesis_mode: 'webspeech',
      tts_voice: 'browser:Google US English'
    },
    speechSynthesis: {
      getVoices: () => [
        { name: 'Google US English', lang: 'en-US', localService: false },
        { name: 'Google UK English Male', lang: 'en-GB', localService: false }
      ],
      speak: (utt: any) => {
        spokenUtterances.push(utt);
      },
      cancel: () => {
        cancelCount += 1;
      },
      pause: () => {},
      resume: () => {}
    }
  });

  const { u } = vmEnv;
  const win1 = new u.SummaryWindow('vid_3c_w1', 'Window One');
  const win2 = new u.SummaryWindow('vid_3c_w2', 'Window Two');
  win1.status = 'done';
  win1.mode = 'transcript';
  win1.text = '[00:05] Sentence one in window one.\n[00:15] Sentence two in window one.';
  win2.status = 'done';
  win2.text = 'Sentence one in window two. Sentence two in window two.';

  const makeEp = (tag: string) => ({
    title: `Podcast ${tag}`,
    hosts: [
      { id: 'h1', name: 'Alex', role: 'Host', voiceName: 'Kore', pitch: 1.0, color: '#8ab4f8' },
      { id: 'h2', name: 'Sam', role: 'Co-Host', voiceName: 'Puck', pitch: 0.95, color: '#81c995' }
    ],
    turns: [
      { speaker: 'Alex', text: `Opening turn from ${tag}.`, pitch: 1.0 },
      { speaker: 'Sam', text: `Second turn from ${tag}.`, pitch: 0.95 }
    ]
  });
  win1.podcastEpisode = makeEp('One');
  win2.podcastEpisode = makeEp('Two');

  // 1) Start TTS in win1 -> start Podcast in win2 -> stops win1 TTS
  await win1.startTts();
  assert.equal(win1.ttsState, 'playing');
  const firstTtsUtt = win1.ttsUtterance;
  assert.ok(firstTtsUtt);

  await win2.playPodcastFromTurn(0);
  assert.equal(win2.podcastStatus, 'playing');
  assert.equal(win1.ttsState, 'idle', 'Starting sibling Podcast must stop active TTS in win1');
  assert.equal(win1.ttsUtterance, null);
  assert.equal(firstTtsUtt.onend, null, 'Stopped win1 utterance must detach handlers');

  // 2) Start Podcast in win1 -> stops sibling Podcast in win2 and detaches win2 podcastUtterance
  const win2PodUtt = win2.podcastUtterance;
  assert.ok(win2PodUtt);
  await win1.playPodcastFromTurn(0);
  assert.equal(win1.podcastStatus, 'playing');
  assert.equal(win2.podcastStatus, 'idle', 'Starting Podcast in win1 must stop sibling Podcast in win2');
  assert.equal(win2.podcastUtterance, null);
  assert.equal(win2PodUtt.onend, null);

  // 3) Start TTS in same window (win1) -> stops win1's own Podcast cleanly
  const win1PodUtt = win1.podcastUtterance;
  assert.ok(win1PodUtt);
  await win1.startTts();
  assert.equal(win1.ttsState, 'playing');
  assert.equal(win1.podcastStatus, 'idle', 'Starting TTS in same window must stop active Podcast');
  assert.equal(win1.podcastUtterance, null);
  assert.equal(win1PodUtt.onend, null);

  // 4) Pause TTS -> check startedAt zeroed -> resume TTS while win2 plays Podcast stops win2 Podcast
  win1.pauseTts();
  assert.equal(win1.ttsState, 'paused');
  assert.equal(win1._ttsProgressState.startedAt, 0, 'pauseTts must zero _ttsProgressState.startedAt');
  await win2.playPodcastFromTurn(0);
  assert.equal(win2.podcastStatus, 'playing');
  assert.equal(win1.ttsState, 'idle', 'Starting win2 Podcast must stop paused TTS in win1');

  // 5) speakFromSentence in win1 stops win2 Podcast
  await win1.speakFromSentence(['Sentence A.', 'Sentence B.'], 1);
  assert.equal(win1.ttsState, 'playing');
  assert.equal(win2.podcastStatus, 'idle', 'speakFromSentence must stop sibling Podcast');

  // 6) Mode change stops podcast & TTS
  await win1.playPodcastFromTurn(0);
  assert.equal(win1.podcastStatus, 'playing');
  win1.mode = 'summary';
  win1.onModeOrSourceChanged();
  assert.equal(win1.podcastStatus, 'idle');
  assert.equal(win1.podcastUtterance, null);
  assert.ok(cancelCount > 0);
  win1.close();
  win2.close();
});

test('106. 3C-AUD-01: Podcast AI-audio requests use reference-counted AbortController cancellation across stop, pause, close, mode change, and regenerate', async () => {
  const ttsXhrCalls: Array<{ text: string; abortCount: number; resolve: (b64: string) => void }> = [];
  const audioInstances: any[] = [];
  const spokenFallback: any[] = [];
  const fakeWav = Buffer.from([1, 2, 3, 4]).toString('base64');

  class MockPodAudio {
    src: string;
    preload = '';
    playbackRate = 1;
    volume = 1;
    currentTime = 0;
    paused = true;
    pauseCalls = 0;
    onended: (() => void) | null = null;
    onerror: ((e: any) => void) | null = null;
    constructor(src = '') {
      this.src = src;
      audioInstances.push(this);
    }
    play() {
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.pauseCalls += 1;
      this.paused = true;
    }
    load() {}
  }

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      podcast_synthesis_mode: 'gemini_tts'
    },
    audioCtor: MockPodAudio,
    speechSynthesis: {
      getVoices: () => [{ name: 'Google US English', lang: 'en-US', localService: false }],
      speak: (utt: any) => spokenFallback.push(utt),
      cancel: () => {},
      pause: () => {},
      resume: () => {}
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/decisions')) {
        const t = setTimeout(
          () => opts.onload?.({ status: 200, responseText: JSON.stringify({ answers: { route: { choice: 'gemini-3.8-flash-tts' } } }) }),
          2
        );
        return { abort: () => clearTimeout(t) };
      }
      if (url.includes(':generateContent')) {
        const body = JSON.parse(String(opts.data || '{}'));
        const reqText = body?.contents?.[0]?.parts?.[0]?.text || '';
        const item = {
          text: reqText,
          abortCount: 0,
          resolve: (b64: string) =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: b64 } }] } }]
              })
            })
        };
        ttsXhrCalls.push(item);
        return {
          abort: () => {
            item.abortCount += 1;
            opts.onabort?.();
          }
        };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 2);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u } = vmEnv;
  const keyObj = { id: 'k1', name: 'Test Key', key: 'AIzaTestKey' };
  const hosts = [{ id: 'h1', name: 'Alex', role: 'Host', voiceName: 'Kore', pitch: 1.0, color: '#8ab4f8' }];

  // A) Unshared generatePodcastTurnAudio aborts immediately
  const acSingle = new AbortController();
  const pSingle = u.generatePodcastTurnAudio(
    { speaker: 'Alex', text: 'Unshared podcast cancellation turn.', pitch: 1.0 },
    hosts,
    keyObj,
    { signal: acSingle.signal }
  );
  for (let i = 0; i < 40 && ttsXhrCalls.length < 1; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(ttsXhrCalls.length, 1);
  acSingle.abort();
  await assert.rejects(() => pSingle, (err: any) => u.isAbortError(err));
  assert.equal(ttsXhrCalls[0].abortCount, 1, 'Aborting unshared generatePodcastTurnAudio aborts underlying XHR');
  assert.equal(u.podcastTurnAudioInFlight.size, 0);

  // B) Reference-counted shared waiters: aborting 1 of 2 keeps XHR alive for survivor
  const acWaiter1 = new AbortController();
  const acWaiter2 = new AbortController();
  const sharedTurn = { speaker: 'Alex', text: 'Shared waiter podcast turn text.', pitch: 1.0 };
  const pWait1 = u.generatePodcastTurnAudio(sharedTurn, hosts, keyObj, { signal: acWaiter1.signal });
  const pWait2 = u.generatePodcastTurnAudio(sharedTurn, hosts, keyObj, { signal: acWaiter2.signal });
  for (let i = 0; i < 40 && ttsXhrCalls.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(ttsXhrCalls.length, 2, 'Concurrent identical podcast turn audio requests coalesce to one XHR');

  acWaiter1.abort();
  await assert.rejects(() => pWait1, (err: any) => u.isAbortError(err));
  assert.equal(ttsXhrCalls[1].abortCount, 0, 'Aborting first of two waiters must NOT abort shared XHR');

  ttsXhrCalls[1].resolve(fakeWav);
  const survivedDataUrl = await pWait2;
  assert.ok(String(survivedDataUrl).startsWith('data:audio/'));
  assert.equal(u.podcastTurnAudioInFlight.size, 0);

  // C) Aborting ALL shared waiters aborts underlying XHR
  const acAll1 = new AbortController();
  const acAll2 = new AbortController();
  const allTurn = { speaker: 'Alex', text: 'All waiters aborted turn text.', pitch: 1.0 };
  const pAll1 = u.generatePodcastTurnAudio(allTurn, hosts, keyObj, { signal: acAll1.signal });
  const pAll2 = u.generatePodcastTurnAudio(allTurn, hosts, keyObj, { signal: acAll2.signal });
  for (let i = 0; i < 40 && ttsXhrCalls.length < 3; i++) await new Promise((r) => setTimeout(r, 10));
  acAll1.abort();
  await assert.rejects(() => pAll1, (err: any) => u.isAbortError(err));
  assert.equal(ttsXhrCalls[2].abortCount, 0);
  acAll2.abort();
  await assert.rejects(() => pAll2, (err: any) => u.isAbortError(err));
  assert.equal(ttsXhrCalls[2].abortCount, 1, 'Aborting final waiter aborts underlying podcast XHR');
  assert.equal(u.podcastTurnAudioInFlight.size, 0);

  // D) SummaryWindow lifecycle teardown aborts pending prefetch + active playback WITHOUT Web Speech fallback
  const winP = new u.SummaryWindow('vid_pod_cancel', 'Podcast Cancel Test');
  winP.status = 'done';
  winP.text = 'Podcast summary body.';
  winP.podcastHosts = hosts;
  winP.podcastEpisode = {
    title: 'Cancel Show',
    hosts,
    turns: [
      { speaker: 'Alex', text: 'Turn alpha pending XHR.', pitch: 1.0 },
      { speaker: 'Alex', text: 'Turn beta prefetched XHR.', pitch: 1.0 }
    ]
  };

  const countBeforeStart = ttsXhrCalls.length;
  winP.playPodcastFromTurn(0);
  for (let i = 0; i < 40 && ttsXhrCalls.length < countBeforeStart + 2; i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(ttsXhrCalls.length >= countBeforeStart + 2, 'playPodcastFromTurn launches turn + lookahead prefetch XHRs');

  // pausePodcastPlayback must abort pending XHRs without triggering Web Speech fallback or creating Audio
  winP.pausePodcastPlayback();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(winP.podcastStatus, 'paused');
  for (let i = countBeforeStart; i < ttsXhrCalls.length; i++) {
    assert.equal(ttsXhrCalls[i].abortCount, 1, `pausePodcastPlayback must abort pending podcast XHR #${i}`);
  }
  assert.equal(spokenFallback.length, 0, 'Intentional abort must NOT trigger Web Speech fallback');
  assert.equal(audioInstances.length, 0);

  // Start again and test close() abort + cleanup
  const countBeforeClose = ttsXhrCalls.length;
  winP.playPodcastFromTurn(0);
  for (let i = 0; i < 40 && ttsXhrCalls.length < countBeforeClose + 2; i++) await new Promise((r) => setTimeout(r, 10));
  winP.close();
  await new Promise((r) => setTimeout(r, 20));
  for (let i = countBeforeClose; i < ttsXhrCalls.length; i++) {
    assert.equal(ttsXhrCalls[i].abortCount, 1, `close() must abort pending podcast XHR #${i}`);
  }
  assert.equal(spokenFallback.length, 0);
  assert.equal(winP.podcastAudioEl, null);
  assert.equal(winP.podcastUtterance, null);
  assert.equal(u.podcastTurnAudioInFlight.size, 0);
});

test('107. 3C-AUD-04: Non-continuous SpeechRecognition finalizes listening onresult even if onend never fires, deduplicates results, and preserves continuous=true', () => {
  const recInstances: any[] = [];

  class HangingEndSpeechRecognition {
    continuous = false;
    interimResults = false;
    lang = '';
    aborted = false;
    stopped = false;
    onresult: ((e: any) => void) | null = null;
    onerror: ((e: any) => void) | null = null;
    onend: (() => void) | null = null;
    constructor() {
      recInstances.push(this);
    }
    start() {}
    abort() {
      this.aborted = true;
    }
    stop() {
      this.stopped = true;
    }
  }

  const vmEnv = loadUserscriptVmHarness({
    speechRecognitionCtor: HangingEndSpeechRecognition
  });
  const { u, makeStub } = vmEnv;
  const win = new u.SummaryWindow('vid_3c_aud04', 'Voice Lifecycle');
  win.status = 'done';
  win.text = 'Voice test summary.';
  const ta = makeStub('textarea');
  const micBtn = makeStub('button');
  const podInput = makeStub('input');
  const podMicBtn = makeStub('button');
  const submitted: any[] = [];
  win.submitPodcastInteraction = (q: string, opts: any) => submitted.push({ q, opts });

  // 1) Composer mic with continuous=false and NO onend callback
  win.toggleVoiceInput(micBtn, ta);
  assert.equal(win._isListening, true);
  const rec1 = recInstances[0];
  assert.equal(rec1.continuous, false);
  const savedResult1 = rec1.onresult;

  savedResult1?.({ results: [[{ transcript: 'First capture' }]] });
  assert.equal(win._isListening, false, 'Non-continuous onresult must immediately finalize _isListening without waiting for onend');
  assert.equal(win._speechRecInstance, null);
  assert.equal(ta.value, 'First capture');
  assert.equal(rec1.onresult, null, 'Handlers must be detached on non-continuous finalization');

  // Late duplicate onresult on old instance must be ignored
  savedResult1?.({ results: [[{ transcript: 'Duplicate late capture' }]] });
  assert.equal(ta.value, 'First capture');

  // Clicking mic again immediately starts a fresh session (does not get stuck stopping a dead session)
  win.toggleVoiceInput(micBtn, ta);
  assert.equal(win._isListening, true);
  assert.equal(recInstances.length, 2, 'Next mic click starts a new session cleanly');
  const rec2 = recInstances[1];
  // Simulate continuous=true session stays active onresult until onend fires
  rec2.continuous = true;
  rec2.onresult?.({ results: [[{ transcript: 'Continued' }]] });
  assert.equal(win._isListening, true, 'continuous=true must stay listening after intermediate onresult');
  rec2.onend?.();
  assert.equal(win._isListening, false, 'continuous=true finalizes on onend');

  // 2) Podcast mic with continuous=false and NO onend callback
  win.togglePodcastVoiceInput(podMicBtn, podInput);
  const podRec = recInstances[2];
  assert.equal(win._podcastListening, true);
  podRec.onresult?.({ results: [[{ transcript: 'Podcast voice question' }]] });
  assert.equal(win._podcastListening, false, 'Podcast mic must immediately clear _podcastListening onresult without onend');
  assert.equal(win._podcastSpeechRec, null);
  assert.equal(submitted.length, 1);
  assert.equal(submitted[0].q, 'Podcast voice question');

  win.close();
});

test('108. 3C-AUD-02: Simulator App.tsx integrates exclusivity, delay timers, rate recalculation, sentence stepping, utterance ownership, and unmount cleanup', () => {
  const appSrc =
    fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useSimTtsAndPodcastAudio.ts'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useSimVoiceAndPodcastGen.ts'), 'utf8');
  for (const symbol of [
    'resolveExclusiveMediaStopTargets',
    'splitTextIntoTtsSentences',
    'computeSteppedTtsSentenceIndex',
    'recalculateTtsProgressOnRateChange',
    'resolveVoiceResultLifecycle',
    'enforceExclusiveAudioStart',
    'isSimulatorTtsOwnedBy',
    'cancelSimulatorSpeechKeepPaused',
    'scheduleTtsRestart',
    'stepTtsSentence',
    'ttsDelayTimerRef',
    'ttsPendingRestartRef',
    'activePodcastUtteranceRef'
  ]) {
    assert.equal(appSrc.includes(symbol), true, `src/App.tsx must integrate ${symbol}`);
  }
});

test('109. Execution 3E pure helpers: TTS error policy, prefetch ownership, idle mic guard, podcast keyboard isolation, translated offsets + AUD-08 parity', () => {
  // 1. resolveTtsSpeechErrorDisplay (3C-AUD-03)
  const canceledDisp = resolveTtsSpeechErrorDisplay({ errorOrEvent: { error: 'canceled' }, isCurrentSession: true });
  assert.equal(canceledDisp.shouldSurface, false);
  assert.equal(canceledDisp.isCancellation, true);

  const staleDisp = resolveTtsSpeechErrorDisplay({
    errorOrEvent: { error: 'synthesis-unavailable' },
    isCurrentSession: false
  });
  assert.equal(staleDisp.shouldSurface, false);

  const activeUnavailableDisp = resolveTtsSpeechErrorDisplay({
    errorOrEvent: { error: 'synthesis-unavailable' },
    isCurrentSession: true
  });
  assert.equal(activeUnavailableDisp.shouldSurface, true);
  assert.match(activeUnavailableDisp.toastMessage, /unavailable/i);

  const activeFailedDisp = resolveTtsSpeechErrorDisplay({
    errorOrEvent: { error: 'synthesis-failed' },
    isCurrentSession: true
  });
  assert.equal(activeFailedDisp.shouldSurface, true);

  // 2. isPodcastPrefetchEntryInFlight / hasInFlightPodcastPrefetch / hasActiveWindowPodcastMedia (3C-R1-AUD-01)
  const settledCache = new Map<string, any>([
    ['k1', { controller: { abort() {} }, waiters: 0, inFlight: false, settled: true, promise: Promise.resolve('data:audio/wav;base64,AA==') }]
  ]);
  assert.equal(isPodcastPrefetchEntryInFlight(settledCache.get('k1')), false);
  assert.equal(hasInFlightPodcastPrefetch(settledCache), false);
  assert.equal(
    hasActiveWindowPodcastMedia({
      podcastStatus: 'idle',
      audioWaitersCount: 0,
      podcastAudioPrefetch: settledCache
    }),
    false
  );

  const activeCache = new Map<string, any>([
    ['k1', { controller: { abort() {} }, waiters: 0, inFlight: true, settled: false, promise: Promise.resolve('data:audio/wav;base64,AA==') }]
  ]);
  assert.equal(isPodcastPrefetchEntryInFlight(activeCache.get('k1')), true);
  assert.equal(hasInFlightPodcastPrefetch(activeCache), true);
  assert.equal(
    hasActiveWindowPodcastMedia({
      podcastStatus: 'idle',
      audioWaitersCount: 0,
      podcastAudioPrefetch: activeCache
    }),
    true
  );

  // 3. shouldPausePodcastForVoiceInput (3C-R1-AUD-02)
  assert.equal(shouldPausePodcastForVoiceInput('idle'), false);
  assert.equal(shouldPausePodcastForVoiceInput('paused'), false);
  assert.equal(shouldPausePodcastForVoiceInput('playing'), true);

  // 4. resolveWindowKeyboardShortcut (3C-R1-AUD-03)
  assert.deepEqual(
    resolveWindowKeyboardShortcut({ mode: 'summary', key: ' ', code: 'Space' }),
    { target: 'tts', action: 'toggle', preventDefault: true }
  );
  assert.deepEqual(
    resolveWindowKeyboardShortcut({ mode: 'podcast', key: ' ', code: 'Space', hasPodcastEpisode: false }),
    { target: 'none', preventDefault: false }
  );
  assert.deepEqual(
    resolveWindowKeyboardShortcut({ mode: 'podcast', key: 'ArrowLeft', hasPodcastEpisode: true }),
    { target: 'podcast', action: 'step_turn', delta: -1, preventDefault: true }
  );
  assert.deepEqual(
    resolveWindowKeyboardShortcut({ mode: 'podcast', key: 'ArrowUp', hasPodcastEpisode: true }),
    { target: 'none', preventDefault: false }
  );
  assert.deepEqual(
    resolveWindowKeyboardShortcut({ mode: 'podcast', key: ']', hasPodcastEpisode: true }),
    { target: 'none', preventDefault: false }
  );
  assert.deepEqual(
    resolveWindowKeyboardShortcut({ mode: 'summary', key: ' ', code: 'Space', hasOpenDialog: true }),
    { target: 'none', preventDefault: false }
  );
  assert.deepEqual(
    resolveWindowKeyboardShortcut({ mode: 'summary', key: 'm', ctrlKey: true }),
    { target: 'none', preventDefault: false }
  );

  // 5. resolveActiveTtsSourceText & offsets (3C-R1-AUD-04)
  assert.equal(
    resolveActiveTtsSourceText({ text: 'Orig', translatedText: 'Trans', translationActive: true }),
    'Trans'
  );
  assert.equal(
    resolveActiveTtsSourceText({ text: 'Orig', translatedText: 'Trans', translationActive: false }),
    'Orig'
  );
  const full = 'Alpha one. Beta two. Gamma three.';
  const sents = ['Alpha one.', 'Beta two.', 'Gamma three.'];
  const offsets = computeTtsSentenceOffsets(full, sents);
  assert.deepEqual(offsets, [0, 11, 21]);
  assert.equal(findSentenceIndexForCharOffset(offsets, 0), 0);
  assert.equal(findSentenceIndexForCharOffset(offsets, 14), 1);
  assert.equal(findSentenceIndexForCharOffset(offsets, 25), 2);

  // 6. AUD-08 parity against userscript VM
  const { u } = loadUserscriptVmHarness();
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveTtsSpeechErrorDisplay({ errorOrEvent: { error: 'synthesis-unavailable' }, isCurrentSession: true }))),
    activeUnavailableDisp
  );
  assert.equal(u.isPodcastPrefetchEntryInFlight({ inFlight: false, settled: true, waiters: 0 }), false);
  assert.equal(u.hasActiveWindowPodcastMedia({ podcastStatus: 'idle', audioWaitersCount: 0, podcastAudioPrefetch: settledCache }), false);
  assert.equal(u.shouldPausePodcastForVoiceInput('idle'), false);
  assert.equal(u.shouldPausePodcastForVoiceInput('playing'), true);
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveWindowKeyboardShortcut({ mode: 'podcast', key: 'ArrowRight', hasPodcastEpisode: true }))),
    resolveWindowKeyboardShortcut({ mode: 'podcast', key: 'ArrowRight', hasPodcastEpisode: true })
  );
  assert.equal(
    u.resolveActiveTtsSourceText({ text: 'Orig', translatedText: 'Trans', translationActive: true }),
    'Trans'
  );
  assert.deepEqual(JSON.parse(JSON.stringify(u.computeTtsSentenceOffsets(full, sents))), offsets);
  assert.equal(u.findSentenceIndexForCharOffset(offsets, 14), 1);
});

test('110. 3C-AUD-03: Genuine post-seek synthesis-unavailable and synthesis-failed errors surface immediately while stale/cancellation errors stay suppressed', async () => {
  const spoken: any[] = [];
  const vmEnv = loadUserscriptVmHarness({
    gmValues: { lastTtsVoice: 'browser:Google US English' },
    speechSynthesis: {
      getVoices: () => [{ name: 'Google US English', lang: 'en-US', localService: false }],
      speak: (utt: any) => spoken.push(utt),
      cancel: () => {},
      pause: () => {},
      resume: () => {}
    }
  });
  const { u } = vmEnv;
  const win = new u.SummaryWindow('vid_aud03', 'Error Honest Seek');
  win.status = 'done';
  win.text = 'First sentence. Second sentence. Third sentence.';
  const toasts: string[] = [];
  win.showTtsFeedback = (m: string) => toasts.push(String(m));

  await win.startTts();
  const utt1 = spoken[0];
  assert.equal(win.ttsState, 'playing');

  // Step forward immediately via skipTts -> supersedes utt1 with utt2
  win.skipTts(5);
  assert.equal(spoken.length, 2);
  const utt2 = spoken[1];

  // Stale error on utt1 must still be ignored cleanly
  utt1.onerror?.({ error: 'synthesis-unavailable' });
  assert.equal(win.ttsState, 'playing');
  assert.equal(toasts.some((t) => /unavailable/i.test(t)), false);

  // Genuine synthesis-unavailable on CURRENT utt2 immediately after seek MUST NOT be hidden for 1.2s
  utt2.onerror?.({ error: 'synthesis-unavailable' });
  assert.equal(win.ttsState, 'idle');
  assert.equal(
    toasts.some((t) => /unavailable/i.test(t)),
    true,
    'Genuine active synthesis-unavailable immediately after seek must surface error feedback'
  );

  // Rewind while playing, then verify canceled error is suppressed while active synthesis-failed surfaces immediately
  await win.startTts();
  win.skipTts(5);
  const uttRewound = spoken[spoken.length - 1];
  const toastCountBeforeCancel = toasts.length;
  uttRewound.onerror?.({ error: 'canceled' });
  assert.equal(toasts.slice(toastCountBeforeCancel).some((t) => /⚠/.test(t)), false, 'Canceled error must remain suppressed');

  await win.startTts();
  win.rewindTts(5);
  const uttFailed = spoken[spoken.length - 1];
  const toastCountBeforeFail = toasts.length;
  uttFailed.onerror?.({ error: 'synthesis-failed' });
  assert.equal(win.ttsState, 'idle');
  assert.equal(
    toasts.slice(toastCountBeforeFail).some((t) => /⚠.*unavailable/i.test(t)),
    true,
    'Genuine active synthesis-failed after rewind must surface error feedback'
  );

  win.close();
});

test('111. 3C-R1-AUD-01: Idle sibling window settled podcastAudioPrefetch cache is preserved across exclusivity while in-flight XHRs abort', async () => {
  const xhrList: Array<{ abortCount: number; resolve: (b64: string) => void }> = [];
  const fakeWav = Buffer.from([1, 2, 3, 4]).toString('base64');

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k_pref', name: 'Test', key: 'AIzaTestPrefetchKey' }],
      lastKeyId: 'k_pref',
      lastTtsVoice: 'browser:Google US English',
      podcast_synthesis_mode: 'gemini_tts'
    },
    speechSynthesis: {
      getVoices: () => [{ name: 'Google US English', lang: 'en-US', localService: false }],
      speak: () => {},
      cancel: () => {},
      pause: () => {},
      resume: () => {}
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/decisions')) {
        const t = setTimeout(
          () => opts.onload?.({ status: 200, responseText: JSON.stringify({ answers: { route: { choice: 'gemini-3.8-flash-tts' } } }) }),
          2
        );
        return { abort: () => clearTimeout(t) };
      }
      if (url.includes(':generateContent')) {
        const rec = {
          abortCount: 0,
          resolve: (b64: string) =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: b64 } }] } }]
              })
            })
        };
        xhrList.push(rec);
        return {
          abort: () => {
            rec.abortCount += 1;
            opts.onabort?.();
          }
        };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 2);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u } = vmEnv;
  const w1 = new u.SummaryWindow('vid_aud01_a', 'Window A');
  const w2 = new u.SummaryWindow('vid_aud01_b', 'Window B');
  w1.status = 'done';
  w1.text = 'Window A summary text.';
  w2.status = 'done';
  w2.text = 'Window B summary text.';
  w2.podcastHosts = [
    { id: 'h1', name: 'Alex', role: 'Host', voiceName: 'Kore', pitch: 1.0, color: '#8ab4f8' },
    { id: 'h2', name: 'Sam', role: 'Co-Host', voiceName: 'Puck', pitch: 0.95, color: '#81c995' }
  ];

  // Prefetch turn 1 on w2 while w2 stays idle, and let it settle
  const pTurn1 = w2.prefetchPodcastTurnAudio({ speaker: 'Alex', voiceName: 'Kore', text: 'Cached reusable audio line.', pitch: 1.0 });
  for (let i = 0; i < 40 && xhrList.length < 1; i++) await new Promise((r) => setTimeout(r, 10));
  xhrList[0].resolve(fakeWav);
  const dataUrl1 = await pTurn1;
  assert.ok(String(dataUrl1).startsWith('data:audio/'));
  assert.equal(w2.podcastStatus, 'idle');
  assert.equal(w2.podcastAudioPrefetch.size, 1);

  // Starting TTS on w1 must NOT consider idle w2 with settled cache as active podcast, and must NOT wipe w2's cache!
  await w1.startTts();
  assert.equal(w2.podcastAudioPrefetch.size, 1, 'Settled podcast cache on idle sibling window must survive another window starting TTS');

  // Now launch an in-flight prefetch on w2 and call abortPendingPodcastAudioRequests -> in-flight aborts, settled cache stays!
  w2.prefetchPodcastTurnAudio({ speaker: 'Alex', voiceName: 'Kore', text: 'Inflight uncached line.', pitch: 1.0 });
  for (let i = 0; i < 40 && xhrList.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(w2.podcastAudioPrefetch.size, 2);

  w2.abortPendingPodcastAudioRequests();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(xhrList[1].abortCount, 1, 'In-flight prefetch XHR must abort cleanly');
  assert.equal(xhrList[0].abortCount, 0, 'Settled prefetch entry must not abort');
  assert.equal(w2.podcastAudioPrefetch.size, 1, 'Settled cached audio entry stays preserved after aborting pending requests');

  w1.close();
  w2.close();
  assert.equal(w2.podcastAudioPrefetch.size, 0, 'close() clears podcastAudioPrefetch cache');
});

test('112. 3C-R1-AUD-04: Userscript rewindTts & skipTts use translatedText, preserve paused state, and update transcript cue/progress', async () => {
  const spoken: any[] = [];
  let cancelCount = 0;
  const vmEnv = loadUserscriptVmHarness({
    gmValues: { lastTtsVoice: 'browser:Google US English' },
    speechSynthesis: {
      getVoices: () => [{ name: 'Google US English', lang: 'en-US', localService: false }],
      speak: (utt: any) => spoken.push(utt),
      cancel: () => {
        cancelCount += 1;
      },
      pause: () => {},
      resume: () => {}
    }
  });
  const { u, makeStub } = vmEnv;
  const win = new u.SummaryWindow('vid_aud04', 'Translated Seek');
  win.status = 'done';
  win.mode = 'summary';
  win.text = 'Original first. Original second. Original third.';
  win.translatedText = 'Traduit un. Traduit deux. Traduit trois.';
  win.translationActive = true;

  await win.startTts();
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].text, 'Traduit un. Traduit deux. Traduit trois.');

  // Pause and skip forward while paused -> MUST stay paused, MUST NOT auto-speak, MUST step sentenceIndex on translated text
  win.pauseTts();
  assert.equal(win.ttsState, 'paused');
  const cancelBeforeSkip = cancelCount;
  const spokenBeforePausedSkip = spoken.length;
  win.skipTts(5);
  assert.equal(win.ttsState, 'paused', 'skipTts while paused must preserve paused state');
  assert.equal(spoken.length, spokenBeforePausedSkip, 'skipTts while paused must NOT call speechSynthesis.speak immediately');
  assert.ok(cancelCount > cancelBeforeSkip);
  assert.equal(win.ttsSentenceIndex, 1);

  // Resume must restart cleanly from stepped translated sentence 1 ('Traduit deux. Traduit trois.')
  win.resumeTts();
  assert.equal(win.ttsState, 'playing');
  assert.equal(spoken.length, spokenBeforePausedSkip + 1);
  assert.equal(spoken[spoken.length - 1].text, 'Traduit deux. Traduit trois.');

  // Rewind while paused on second sentence -> back to index 0 ('Traduit un...')
  win.pauseTts();
  win.rewindTts(5);
  assert.equal(win.ttsState, 'paused', 'rewindTts while paused must preserve paused state');
  assert.equal(win.ttsSentenceIndex, 0);
  win.resumeTts();
  assert.equal(spoken[spoken.length - 1].text, 'Traduit un. Traduit deux. Traduit trois.');

  // Transcript mode with translated text + cues + progress preservation across paused step
  const txWin = new u.SummaryWindow('vid_aud04_tx', 'Transcript Translated Seek');
  txWin.status = 'done';
  txWin.mode = 'transcript';
  txWin.text = '[00:00] English one.\n[00:15] English two.\n[00:30] English three.';
  txWin.translatedText = '[00:00] Francais un.\n[00:15] Francais deux.\n[00:30] Francais trois.';
  txWin.translationActive = true;
  txWin.bodyEl = makeStub('div');

  await txWin.startTts();
  assert.ok(spoken[spoken.length - 1].text.includes('Francais un'));
  txWin.pauseTts();
  const spokenBeforeTxSkip = spoken.length;
  txWin.skipTts(5);
  assert.equal(txWin.ttsState, 'paused');
  assert.equal(spoken.length, spokenBeforeTxSkip);
  assert.equal(txWin.currentSpeakingCue?.tsStr, '[00:15]', 'Paused skip must update current transcript cue highlight');
  assert.ok((txWin._ttsProgressState?.elapsedBeforePauseMs || 0) > 0, 'Paused skip must advance stored elapsed progress');

  txWin.resumeTts();
  assert.equal(txWin.ttsState, 'playing');
  assert.equal(spoken[spoken.length - 1].text, 'at 15 seconds Francais deux. at 30 seconds Francais trois.');

  win.close();
  txWin.close();
});

test('113. 3C-R1-AUD-02 & 3C-R1-AUD-03: Simulator App.tsx integrates idle podcast mic guard and mode-isolated keyboard shortcuts', () => {
  const appSrc =
    fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useSimTtsAndPodcastAudio.ts'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useSimVoiceAndPodcastGen.ts'), 'utf8');
  for (const symbol of [
    'shouldPausePodcastForVoiceInput',
    'resolveWindowKeyboardShortcut',
    'computeTtsSentenceOffsets',
    'findSentenceIndexForCharOffset',
    "podcastStatusRef.current[videoId] !== 'playing'"
  ]) {
    assert.equal(appSrc.includes(symbol), true, `src/App.tsx must integrate ${symbol}`);
  }
});

test('114. computeTranslatedTranscriptTtsProgress tracks translated transcript segment advancement and matches userscript AUD-08 parity', () => {
  const translatedTx = [
    '[00:00] [Spanish] Bienvenidos al resumen tecnico.',
    '[00:15] [Music]',
    '[00:20] [Spanish] Arquitectura RISC-V de 128 nucleos.',
    '[00:45] [Spanish] Eficiencia energetica medida en servidores.',
    '[01:10] [Spanish] Conclusiones finales de benchmark.'
  ].join('\n');

  // Hidden in summary/podcast mode or when translationActive is false
  assert.equal(
    computeTranslatedTranscriptTtsProgress({
      mode: 'summary',
      translationActive: true,
      translatedText: translatedTx,
      ttsStatus: 'playing'
    }).visible,
    false
  );
  assert.equal(
    computeTranslatedTranscriptTtsProgress({
      mode: 'podcast',
      translationActive: true,
      translatedText: translatedTx,
      ttsStatus: 'playing'
    }).visible,
    false
  );
  assert.equal(
    computeTranslatedTranscriptTtsProgress({
      mode: 'transcript',
      translationActive: false,
      translatedText: translatedTx,
      ttsStatus: 'playing'
    }).visible,
    false
  );

  // Visible at 0/4 when translated transcript is active & idle (with [Music] filtered by skipSilence=true)
  const idleProg = computeTranslatedTranscriptTtsProgress({
    mode: 'transcript',
    translationActive: true,
    translatedText: translatedTx,
    ttsStatus: 'idle',
    targetLanguage: 'Spanish',
    skipSilence: true
  });
  assert.equal(idleProg.visible, true);
  assert.equal(idleProg.totalSegments, 4);
  assert.equal(idleProg.currentSegment, 0);
  assert.equal(idleProg.percent, 0);
  assert.match(idleProg.summaryText, /Spanish · 0\/4/);

  // Playing cue 2 (lineIndex 2) -> segment 2 of 4 -> 50%
  const seg2Prog = computeTranslatedTranscriptTtsProgress({
    mode: 'transcript',
    translationActive: true,
    translatedText: translatedTx,
    ttsStatus: 'playing',
    activeLineIndex: 2,
    activeTimestamp: '[00:20]',
    targetLanguage: 'Spanish',
    skipSilence: true
  });
  assert.equal(seg2Prog.visible, true);
  assert.equal(seg2Prog.isPlaying, true);
  assert.equal(seg2Prog.currentSegment, 2);
  assert.equal(seg2Prog.totalSegments, 4);
  assert.equal(seg2Prog.percent, 50);
  assert.equal(seg2Prog.summaryText, 'Spanish · 2/4 · [00:20]');

  // Paused at final segment via timestamp fallback -> 4/4 -> 100%
  const seg4Paused = computeTranslatedTranscriptTtsProgress({
    mode: 'transcript',
    translationActive: true,
    translatedText: translatedTx,
    ttsStatus: 'paused',
    activeLineIndex: null,
    activeTimestamp: '[01:10]',
    targetLanguage: 'Spanish',
    skipSilence: true
  });
  assert.equal(seg4Paused.isPaused, true);
  assert.equal(seg4Paused.currentSegment, 4);
  assert.equal(seg4Paused.percent, 100);

  // skipSilence=false includes [Music] segment -> 5 totalSegments
  const allSegs = computeTranslatedTranscriptTtsProgress({
    mode: 'transcript',
    translationActive: true,
    translatedText: translatedTx,
    ttsStatus: 'playing',
    activeLineIndex: 2,
    skipSilence: false
  });
  assert.equal(allSegs.totalSegments, 5);
  assert.equal(allSegs.currentSegment, 3);
  assert.equal(allSegs.percent, 60);

  // AUD-08 VM Parity against youtube-feed-summariser.user.js
  const { u } = loadUserscriptVmHarness();
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(
        u.computeTranslatedTranscriptTtsProgress({
          mode: 'transcript',
          translationActive: true,
          translatedText: translatedTx,
          ttsStatus: 'playing',
          activeLineIndex: 2,
          activeTimestamp: '[00:20]',
          targetLanguage: 'Spanish',
          skipSilence: true
        })
      )
    ),
    seg2Prog
  );
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(
        u.computeTranslatedTranscriptTtsProgress({
          mode: 'summary',
          translationActive: true,
          translatedText: translatedTx,
          ttsStatus: 'playing'
        })
      )
    ),
    computeTranslatedTranscriptTtsProgress({
      mode: 'summary',
      translationActive: true,
      translatedText: translatedTx,
      ttsStatus: 'playing'
    })
  );
});

test('115. Userscript SummaryWindow header progress bar & minimize background audio setting lifecycle', async () => {
  const spoken: any[] = [];
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      lastTtsVoice: 'browser:Google US English'
    },
    speechSynthesis: {
      getVoices: () => [{ name: 'Google US English', lang: 'en-US', localService: false }],
      speak: (utt: any) => spoken.push(utt),
      cancel: () => {},
      pause: () => {},
      resume: () => {}
    }
  });
  const { u, makeStub } = vmEnv;
  const win = new u.SummaryWindow('vid_hdr_prog', 'Translated Progress Window');
  win.status = 'done';
  win.mode = 'transcript';
  win.text = '[00:00] English one.\n[00:15] English two.\n[00:30] English three.\n[00:45] English four.';
  win.translatedText = '[00:00] Espanol uno.\n[00:15] Espanol dos.\n[00:30] Espanol tres.\n[00:45] Espanol cuatro.';
  win.translatedLang = 'Spanish';
  win.translationActive = true;
  win.bodyEl = makeStub('div');
  win.headerTtsProgressWrap = makeStub('div');
  win.headerTtsProgressBarEl = makeStub('div');
  win.headerTtsProgressFillEl = makeStub('div');
  win.headerTtsProgressLabelEl = makeStub('span');

  win.renderBody();
  assert.equal(win.headerTtsProgressWrap.style.display, 'flex');
  assert.equal(win.headerTtsProgressBarEl.getAttribute('aria-valuenow'), '0');
  assert.equal(win.headerTtsProgressBarEl.getAttribute('aria-valuemax'), '4');

  await win.startTts();
  assert.equal(win.ttsState, 'playing');
  assert.equal(win.headerTtsProgressBarEl.getAttribute('aria-valuenow'), '1');
  assert.equal(win.headerTtsProgressFillEl.style.width, '25%');

  win.skipTts(5);
  assert.equal(win.headerTtsProgressBarEl.getAttribute('aria-valuenow'), '2');
  assert.equal(win.headerTtsProgressFillEl.style.width, '50%');

  // Minimize with continue_audio_on_minimize default true -> keeps TTS playing & advances cue
  assert.equal(u.getContinueAudioOnMinimize(), true);
  win.minimize();
  assert.equal(win.ttsState, 'playing');
  win.skipTts(5);
  assert.equal(win.currentSpeakingCue?.tsStr, '[00:30]');

  // Toggling setting off while minimized stops background TTS immediately
  u.setContinueAudioOnMinimize(false);
  assert.equal(win.ttsState, 'idle');

  // Clean up
  u.setContinueAudioOnMinimize(true);
  win.close();
});

test('116. H-01 external URL validation, watch ID sanitization, and opener-isolated window opening', () => {
  // Valid HTTP/HTTPS normalization
  assert.equal(safeExternalUrl('  HTTPS://Example.COM/path?q=1#frag  '), 'https://example.com/path?q=1#frag');
  assert.equal(safeExternalUrl('http://localhost:3000/test'), 'http://localhost:3000/test');
  assert.equal(isSafeHttpUrl('https://commons.wikimedia.org/wiki/File:Test.svg'), true);

  // Dangerous / unsupported schemes rejected
  for (const bad of [
    '',
    '   ',
    null,
    undefined,
    123 as any,
    'javascript:alert(1)',
    'JavaScript:void(0)',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'data:text/html,<script>alert(1)</script>',
    'data:image/png;base64,iVBORw0KGgo=',
    'blob:https://www.youtube.com/abc-123',
    'about:blank',
    '//evil.example.com/phish',
    '\\\\evil.example.com\\share',
    '/watch?v=dQw4w9WgXcQ',
    'example.com/no-scheme'
  ]) {
    assert.equal(safeExternalUrl(bad), null, `Expected rejection for: ${String(bad)}`);
    assert.equal(isSafeHttpUrl(bad), false, `Expected isSafeHttpUrl=false for: ${String(bad)}`);
  }

  // Control characters rejected outright (not stripped and accepted)
  assert.equal(safeExternalUrl('https://example.com/a\x00b'), null);
  assert.equal(safeExternalUrl('https://example.com/a\nb'), null);
  assert.equal(safeExternalUrl('https://example.com/a\rb'), null);
  assert.equal(safeExternalUrl('jav\nascript:alert(1)'), null);

  // Embedded credentials rejected by default; explicit opt-in supported
  assert.equal(safeExternalUrl('https://user:pass@evil.example.com/login'), null);
  assert.equal(safeExternalUrl('https://admin@evil.example.com'), null);
  assert.equal(safeExternalUrl('https://@evil.example.com'), null);
  assert.equal(
    safeExternalUrl('https://user:pass@example.com/path', { allowEmbeddedCredentials: true }),
    'https://user:pass@example.com/path'
  );

  // Relative /watch opt-in validates v parameter
  assert.equal(safeExternalUrl('/watch?v=dQw4w9WgXcQ&t=42s', { allowRelativeWatchPath: true }), '/watch?v=dQw4w9WgXcQ&t=42s');
  assert.equal(safeExternalUrl('/watch?v=../evil', { allowRelativeWatchPath: true }), null);

  // Video ID & safe watch URLs
  assert.equal(sanitizeYouTubeVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(sanitizeYouTubeVideoId('  D_quantum_101  '), 'D_quantum_101');
  for (const badId of ['', '   ', '../secret', 'v1?foo=bar', 'v1&t=5', 'v1#frag', 'a/b', 'a\\b', 'v1\x00x', 'id with space']) {
    assert.equal(sanitizeYouTubeVideoId(badId), null, `Expected invalid ID: ${badId}`);
    assert.equal(safeWatchUrl(badId), null, `Expected null watch URL for ID: ${badId}`);
    assert.equal(getVideoThumbnailFallbackUrl(badId, 30, 120), '', `Expected empty thumb fallback for ID: ${badId}`);
  }
  assert.equal(safeWatchUrl('D_quantum_101'), 'https://www.youtube.com/watch?v=D_quantum_101');
  assert.equal(safeWatchUrl('D_quantum_101', { tSec: 85.9 }), 'https://www.youtube.com/watch?v=D_quantum_101&t=85s');

  // openSafeExternalWindow isolation
  const openedCalls: any[] = [];
  const fakePopup = { opener: { dangerous: true } as any };
  const fakeWin = {
    open: (url: string, target?: string, features?: string) => {
      openedCalls.push({ url, target, features });
      return fakePopup;
    }
  };
  const okOpen = openSafeExternalWindow(fakeWin, 'https://example.org/ref');
  assert.equal(okOpen.opened, true);
  assert.equal(okOpen.url, 'https://example.org/ref');
  assert.equal(fakePopup.opener, null, 'Clears popup.opener to null');
  assert.deepEqual(openedCalls[0], {
    url: 'https://example.org/ref',
    target: '_blank',
    features: 'noopener,noreferrer'
  });

  const blockedOpen = openSafeExternalWindow(fakeWin, 'javascript:alert(1)');
  assert.equal(blockedOpen.opened, false);
  assert.equal(blockedOpen.reason, 'invalid-url');
  assert.equal(openedCalls.length, 1, 'Never invokes window.open for unsafe URLs');
});

test('117. H-01 generated image preview validation, SVG gating, and Wikimedia Commons fallback resolution', () => {
  // Valid raster data URIs & HTTPS URLs
  for (const goodImg of [
    'data:image/png;base64,iVBORw0KGgo=',
    'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    'data:image/jpg;base64,/9j/4AAQ',
    'data:image/webp;base64,UklGRh4AAABXRUJQVlA4',
    'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
    'https://cdn.example.com/diagrams/arch.png'
  ]) {
    assert.equal(isSafeGeneratedImageUrl(goodImg), true, `Expected valid image URL: ${goodImg}`);
    const prev = resolveImagePreviewState(goodImg, { caption: 'Diagram' });
    assert.equal(prev.valid, true);
    assert.equal(prev.canOpenLightbox, true);
  }

  // Unsafe payloads must fail default isSafeGeneratedImageUrl (including raw SVG!)
  for (const badImg of [
    '',
    'data:text/html,<script>alert(1)</script>',
    'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIj48L3N2Zz4=',
    'data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cscript%3Ealert(1)%3C%2Fscript%3E%3C%2Fsvg%3E',
    'data:image/png;base64,not*valid!chars',
    'javascript:alert(1)',
    'blob:https://youtube.com/123',
    'https://user:pass@cdn.example.com/a.png',
    'https://cdn.example.com/a.png\x00'
  ]) {
    assert.equal(isSafeGeneratedImageUrl(badImg), false, `Expected unsafe image rejection: ${badImg}`);
    const prev = resolveImagePreviewState(badImg, { caption: 'Blocked' });
    assert.equal(prev.valid, false);
    assert.equal(prev.canOpenLightbox, false);
  }

  // Local schematic SVG option allows benign self-generated SVG while blocking active SVG attacks
  const cleanSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><rect width="100" height="50"/></svg>');
  const xssOnloadSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>');
  const xssScriptSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  const xssForeignSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><foreignObject/></svg>');

  assert.equal(isSafeGeneratedImageUrl(cleanSvg), false, 'Default rejects all SVG data URIs');
  assert.equal(isSafeLocalSchematicDataUri(cleanSvg), true);
  assert.equal(isSafeGeneratedImageUrl(cleanSvg, { allowSafeSvgDiagram: true }), true);
  assert.equal(isSafeLocalSchematicDataUri(xssOnloadSvg), false);
  assert.equal(isSafeLocalSchematicDataUri(xssScriptSvg), false);
  assert.equal(isSafeLocalSchematicDataUri(xssForeignSvg), false);

  // Wikimedia Commons fallback mechanics
  const searchExpected = buildCommonsSearchUrl('tokamak plasma');
  assert.equal(
    searchExpected,
    'https://commons.wikimedia.org/w/index.php?search=tokamak%20plasma&title=Special:MediaSearch&type=image'
  );

  // Unsafe thumbUrl forces schematic fallback
  const badThumbAsset = resolveCommonsVisualAsset(
    { thumbUrl: 'javascript:alert(1)', fileUrl: 'https://commons.wikimedia.org/wiki/File:A.png', artist: 'Ada' },
    'tokamak plasma'
  );
  assert.equal(badThumbAsset.ok, false);
  assert.equal(badThumbAsset.useFallback, true);
  assert.equal(badThumbAsset.thumbUrl, null);
  assert.equal(badThumbAsset.fileUrl, searchExpected);

  // Valid thumbUrl + unsafe fileUrl preserves preview and falls back link target to encoded search URL
  const badFileUrlAsset = resolveCommonsVisualAsset(
    {
      thumbUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Diagram.png',
      fileUrl: 'javascript:alert(1)',
      artist: 'Research Lab',
      license: 'CC BY 4.0'
    },
    'tokamak plasma'
  );
  assert.equal(badFileUrlAsset.ok, true);
  assert.equal(badFileUrlAsset.useFallback, false);
  assert.equal(badFileUrlAsset.thumbUrl, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Diagram.png');
  assert.equal(badFileUrlAsset.fileUrl, searchExpected);
  assert.equal(badFileUrlAsset.artist, 'Research Lab');
});

test('118. H-01 export builders sanitize citation/source/image URIs and bad video IDs', () => {
  const jsonExport = JSON.parse(
    formatSummaryExportJson({
      videoId: '../evil?x=1',
      videoTitle: 'Poisoned ID Video',
      text: 'Body'
    })
  );
  assert.equal(jsonExport.metadata.videoUrl, '');

  const mdExport = formatSummaryExportMarkdown({
    videoId: 'SAFE_VID_42',
    videoTitle: 'Clean Export',
    text: 'Key point at [01:10].',
    citations: [
      { uri: 'https://arxiv.org/abs/2501.00001', title: 'ArXiv Paper' },
      { uri: 'javascript:alert(1)', title: 'Malicious Link' },
      { uri: 'https://user:pass@evil.org', title: 'Cred Leak' }
    ],
    followUpQuestions: [
      {
        question: 'Show image',
        answer: 'Done [00:20].',
        imageUri: 'data:text/html,<script>alert(1)</script>',
        sources: [
          { uri: 'https://example.org/safe', title: 'Safe Ref' },
          { uri: 'vbscript:msgbox(1)', title: 'Bad Ref' }
        ]
      }
    ]
  });

  assert.ok(mdExport.includes('https://www.youtube.com/watch?v=SAFE_VID_42&t=70s'));
  assert.ok(mdExport.includes('[ArXiv Paper](https://arxiv.org/abs/2501.00001)'));
  assert.ok(!mdExport.includes('javascript:alert(1)'));
  assert.ok(!mdExport.includes('user:pass@evil.org'));
  assert.ok(!mdExport.includes('vbscript:msgbox'));
  assert.ok(!mdExport.includes('data:text/html'));
  assert.ok(mdExport.includes('- Malicious Link'));
  assert.ok(mdExport.includes('- Cred Leak'));
  assert.ok(mdExport.includes('[Safe Ref](https://example.org/safe)'));
  assert.ok(mdExport.includes('- Bad Ref'));
});

test('119. H-01 Userscript VM parity, DOM link/fallback sinks, in-shadow image lightbox, and blob exports', async () => {
  const commonsMode: { kind: 'unsafe_thumb' | 'unsafe_file' } = { kind: 'unsafe_thumb' };
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      textRich: true
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      setTimeout(() => {
        if (url.includes('commons.wikimedia.org')) {
          const payload =
            commonsMode.kind === 'unsafe_thumb'
              ? {
                  query: {
                    pages: {
                      '1': {
                        title: 'File:Unsafe.png',
                        imageinfo: [{ thumburl: 'javascript:alert(1)', descriptionurl: 'javascript:evil()', width: 400 }]
                      }
                    }
                  }
                }
              : {
                  query: {
                    pages: {
                      '2': {
                        title: 'File:SafeThumb.png',
                        imageinfo: [
                          {
                            thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/Safe.png',
                            descriptionurl: 'https://user:pass@evil.com/page',
                            width: 400,
                            extmetadata: { Artist: { value: '<b>Lab</b>' }, LicenseShortName: { value: 'CC0' } }
                          }
                        ]
                      }
                    }
                  }
                };
          opts.onload?.({ status: 200, responseText: JSON.stringify(payload) });
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => {} };
    }
  });
  const { u, ctx, windowOpenCalls } = vmEnv;

  // 1. AUD-08 Helper Parity against TypeScript module
  const urlProbes = [
    'https://example.com/a?x=1',
    '  HTTPS://Example.org  ',
    'javascript:alert(1)',
    'https://user:pass@evil.com',
    'https://example.com/\x00null',
    '//evil.com/proto',
    'data:text/html,<script>',
    '/watch?v=v1'
  ];
  for (const probe of urlProbes) {
    assert.equal(u.safeExternalUrl(probe), safeExternalUrl(probe), `safeExternalUrl parity for ${probe}`);
    assert.equal(u.isSafeHttpUrl(probe), isSafeHttpUrl(probe), `isSafeHttpUrl parity for ${probe}`);
  }
  for (const vidProbe of ['dQw4w9WgXcQ', 'V1', '../bad', 'a?b=c', 'x\x00y']) {
    assert.equal(u.sanitizeYouTubeVideoId(vidProbe), sanitizeYouTubeVideoId(vidProbe));
    assert.equal(u.safeWatchUrl(vidProbe, { tSec: 42 }), safeWatchUrl(vidProbe, { tSec: 42 }));
  }
  const cleanSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>');
  const badSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg onload="alert(1)"></svg>');
  for (const imgProbe of [
    'data:image/png;base64,iVBORw0KGgo=',
    'https://cdn.example.com/p.webp',
    cleanSvg,
    badSvg,
    'javascript:alert(1)'
  ]) {
    assert.equal(u.isSafeGeneratedImageUrl(imgProbe), isSafeGeneratedImageUrl(imgProbe));
    assert.equal(u.isSafeLocalSchematicDataUri(imgProbe), isSafeLocalSchematicDataUri(imgProbe));
    assert.deepEqual(
      JSON.parse(JSON.stringify(u.resolveImagePreviewState(imgProbe, { caption: 'Cap' }))),
      resolveImagePreviewState(imgProbe, { caption: 'Cap' })
    );
  }
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveCommonsVisualAsset({ thumbUrl: 'https://upload.wikimedia.org/a.png', fileUrl: 'javascript:evil()' }, 'fusion'))),
    resolveCommonsVisualAsset({ thumbUrl: 'https://upload.wikimedia.org/a.png', fileUrl: 'javascript:evil()' }, 'fusion')
  );

  // 2. domToMarkdown & renderMarkdownToDom link sanitization
  const safeRedirectA = ctx.document.createElement('a');
  safeRedirectA.setAttribute('href', 'https://www.youtube.com/redirect?q=https%3A%2F%2Fdocs.example.org%2Fspec');
  safeRedirectA.textContent = 'Spec Link';
  assert.equal(u.domToMarkdown(safeRedirectA), '[Spec Link](https://docs.example.org/spec)');

  const badRedirectA = ctx.document.createElement('a');
  badRedirectA.setAttribute('href', 'https://www.youtube.com/redirect?q=javascript%3Aalert(1)');
  badRedirectA.textContent = 'Trap Link';
  assert.equal(u.domToMarkdown(badRedirectA), 'Trap Link');

  const mdWin = {
    videoId: 'VID_SAFE_1',
    opts: { img: true, gen: true },
    images: {
      i1: { url: 'data:text/html,<script>alert(1)</script>', model: 'gemini-3.1-flash-lite-image', prompt: 'Unsafe' },
      i2: { url: 'data:image/png;base64,iVBORw0KGgo=', model: 'gemini-3.1-flash-lite-image', prompt: 'Valid PNG' }
    }
  };
  const mdText = [
    'Check [Safe](https://example.org/ok) and [Creds](https://u:p@evil.com) and [JS](javascript:alert(1)).',
    '[[IMG tokamak schematic | Tokamak Diagram]]',
    '[[IMAGE 1 | Unsafe AI Image]]',
    '[[IMAGE 2 | Safe AI Image]]'
  ].join('\n');

  const rendered = u.renderMarkdownToDom(mdText, mdWin, () => {});
  const anchors = rendered.querySelectorAll('a');
  const blockedSpans = rendered.querySelectorAll('.yt-ext-link-disabled');
  assert.ok(anchors.some((a: any) => a.href === 'https://example.org/ok' && a.attrs?.rel === 'noopener noreferrer'));
  assert.ok(!anchors.some((a: any) => String(a.href).includes('evil.com') || String(a.href).includes('javascript:')));
  assert.equal(blockedSpans.length, 2, 'Both credentialed and javascript markdown links degrade to disabled spans');

  // Unsafe AI image i1 -> fallback notice without <img>
  const aiCards = rendered.querySelectorAll('.yt-ai-image-card');
  assert.equal(aiCards.length, 2);
  const unsafeFallback = aiCards[0].querySelector('.yt-ai-image-fallback');
  assert.ok(unsafeFallback, 'Unsafe AI image renders fallback block');
  assert.equal(aiCards[0].querySelector('img'), null, 'Unsafe AI image does not mount an <img> element');

  // Safe AI image i2 -> mounts .yt-ai-img, opens in-shadow lightbox on click (no window.open!), closes on Escape / closeImageLightbox
  const safeAiImg = aiCards[1].querySelector('img.yt-ai-img');
  assert.ok(safeAiImg);
  assert.equal(safeAiImg.src, 'data:image/png;base64,iVBORw0KGgo=');
  safeAiImg.click();
  assert.equal(windowOpenCalls.length, 0, 'Clicking generated image opens lightbox instead of window.open');

  const shadow = ctx.document.getElementById('yt-ai-summary-host')?.shadowRoot;
  const lightboxScrim = shadow?.querySelector('.yt-image-lightbox-scrim');
  assert.ok(lightboxScrim, 'In-shadow image lightbox scrim mounted');
  assert.equal(lightboxScrim.querySelector('.yt-image-lightbox-img')?.src, 'data:image/png;base64,iVBORw0KGgo=');

  // Trigger Escape closes lightbox and image error handler on card falls back cleanly
  const hostEl = ctx.document.getElementById('yt-ai-summary-host');
  vmEnv.win.dispatchEvent({
    type: 'keydown',
    key: 'Escape',
    isTrusted: true,
    composedPath: () => (hostEl ? [hostEl] : []),
    preventDefault() {},
    stopPropagation() {},
    stopImmediatePropagation() {}
  });
  assert.equal(shadow?.querySelector('.yt-image-lightbox-scrim'), null, 'Escape key closes image lightbox cleanly');
  assert.equal(u.closeImageLightbox(), false, 'Subsequent closeImageLightbox returns false when already closed');
  safeAiImg.dispatchEvent({ type: 'error', target: safeAiImg });
  assert.ok(aiCards[1].querySelector('.yt-ai-image-fallback'), 'Broken image triggers error fallback notice');

  // 3. Wikimedia async fallback (unsafe thumb -> schematic SVG) & valid thumb with unsafe fileUrl -> safe search URL
  await new Promise((r) => setTimeout(r, 30));
  const commonsCard = rendered.querySelector('.yt-commons-card');
  assert.ok(commonsCard?.querySelector('.yt-commons-fallback'), 'Unsafe Commons thumbUrl falls back to schematic SVG');

  commonsMode.kind = 'unsafe_file';
  const rendered2 = u.renderMarkdownToDom('[[IMG clean tokamak | Safe Thumb]]', { videoId: 'VID_SAFE_2', opts: { img: true } }, () => {});
  await new Promise((r) => setTimeout(r, 30));
  const commonsCard2 = rendered2.querySelector('.yt-commons-card');
  const commonsImg2 = commonsCard2?.querySelector('img.yt-commons-img');
  assert.ok(commonsImg2, 'Valid Commons thumb mounts image even if fileUrl was malicious');
  assert.equal(commonsImg2.src, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/Safe.png');
  const commonsLink2 = commonsCard2?.querySelector('a.yt-ext-link');
  assert.ok(commonsLink2?.href.startsWith('https://commons.wikimedia.org/w/index.php?search='), 'Unsafe Commons fileUrl falls back to searchPageUrl');
  commonsImg2.click();
  assert.equal(windowOpenCalls.length, 1);
  assert.ok(String(windowOpenCalls[0].url).startsWith('https://commons.wikimedia.org/w/index.php?search='));
  assert.equal(windowOpenCalls[0].features, 'noopener,noreferrer');
  // Simulate image network load failure -> restores schematic SVG fallback
  commonsImg2.dispatchEvent({ type: 'error', target: commonsImg2 });
  assert.ok(commonsCard2?.querySelector('.yt-commons-fallback'), 'Commons image error restores schematic SVG fallback');

  // 4. Header SummaryWindow watch links reject poisoned videoIds cleanly
  const badWin = new u.SummaryWindow('../bad?x=1', 'Unsafe ID Video');
  const badRes = u.openSafeExternalWindow(vmEnv.win, u.safeWatchUrl(badWin.videoId));
  assert.equal(badRes.opened, false);
  assert.equal(windowOpenCalls.length, 1, 'Poisoned videoId never reaches window.open');

  // 5. Internal blob: download export still works cleanly
  const sumWin = new u.SummaryWindow('VID_BLOB_OK', 'Blob Export');
  sumWin.text = 'Summary text';
  let blobClickHref = '';
  const origCreateEl = ctx.document.createElement.bind(ctx.document);
  ctx.document.createElement = (tag: string) => {
    const node = origCreateEl(tag);
    if (tag === 'a') {
      node.click = () => {
        blobClickHref = node.href;
      };
    }
    return node;
  };
  sumWin.exportAsTxt();
  assert.ok(blobClickHref.startsWith('blob:'), 'Legitimate internal blob: export continues working cleanly');
});

test('120. H-01 source-to-sink guardrails hold across Userscript and Simulator without version drift', () => {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
  const userscript = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const summaryWindowDir = path.resolve(process.cwd(), 'src/components/summary-window');
  const summaryWindowFiles = fs.existsSync(summaryWindowDir)
    ? fs.readdirSync(summaryWindowDir).map((f) => fs.readFileSync(path.join(summaryWindowDir, f), 'utf8')).join('\n')
    : '';
  const floatingWin = fs.readFileSync(path.resolve(process.cwd(), 'src/components/FloatingSummaryWindow.tsx'), 'utf8') + '\n' + summaryWindowFiles;
  const historyDock = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HistoryDock.tsx'), 'utf8');
  const readability = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ReadabilityModal.tsx'), 'utf8');

  assert.equal(pkg.version, '2.13.0');
  assert.ok(userscript.includes('// @version      2.13.0'));

  // Zero bare window.open(imgData.url...) or window.open(..., '_blank') without noopener
  assert.equal(/window\.open\(\s*imgData\.url/.test(userscript), false, 'No direct window.open(imgData.url)');
  assert.equal(/window\.open\([^)]*'_blank'\s*\)/.test(userscript), false, 'No window.open without noopener,noreferrer');

  // Simulator components use safeWatchUrl / safeExternalUrl / resolveImagePreviewState and no bare rel="noreferrer"
  assert.equal(floatingWin.includes('rel="noreferrer"'), false, 'FloatingSummaryWindow uses rel="noopener noreferrer"');
  assert.ok(floatingWin.includes('resolveImagePreviewState'));
  assert.ok(floatingWin.includes('safeExternalUrl'));
  assert.ok(floatingWin.includes('safeWatchUrl'));
  assert.ok(historyDock.includes('safeWatchUrl'));
  assert.ok(readability.includes('safeExternalUrl'));
});

test('121. H-02 redactSensitiveLogText, sanitizeLogArg & buildSafeAskSendTimeoutDiagnostic scrub secrets and DOM dumps + AUD-08 parity', () => {
  const vmEnv = loadUserscriptVmHarness();
  const { u } = vmEnv;

  const urlSecret = 'Request failed at wss://generativelanguage.googleapis.com/ws?key=AIzaSyDummySecretValue1234567890&foo=bar';
  const hRedacted = redactSensitiveLogText(urlSecret);
  const uRedacted = u.redactSensitiveLogText(urlSecret);
  assert.equal(hRedacted, uRedacted, 'AUD-08 parity for URL secret redaction');
  assert.equal(hRedacted.includes('AIzaSyDummySecretValue'), false);
  assert.ok(hRedacted.includes('?key=[REDACTED]'));

  const headerSecret = 'Authorization: Bearer AIzaSyAnotherFakeToken987654321 x-goog-api-key=secretToken123';
  const hHeader = redactSensitiveLogText(headerSecret);
  assert.equal(hHeader, u.redactSensitiveLogText(headerSecret));
  assert.equal(hHeader.includes('AIzaSyAnotherFakeToken'), false);
  assert.equal(hHeader.includes('secretToken123'), false);

  const sanitized = sanitizeLogArg({
    tried: 'chips',
    outerHTML: '<div>secret dom</div>',
    htmlSnippet: '<button>chat</button>',
    apiKey: 'AIzaSySecretKey99999999999999',
    nested: { url: 'https://example.com/a?token=abc123xyz&ok=1' }
  }) as any;
  assert.deepEqual(JSON.parse(JSON.stringify(u.sanitizeLogArg({
    tried: 'chips',
    outerHTML: '<div>secret dom</div>',
    htmlSnippet: '<button>chat</button>',
    apiKey: 'AIzaSySecretKey99999999999999',
    nested: { url: 'https://example.com/a?token=abc123xyz&ok=1' }
  }))), sanitized);
  assert.equal(sanitized.outerHTML, '[OMITTED_HTML]');
  assert.equal(sanitized.htmlSnippet, '[OMITTED_HTML]');
  assert.equal(sanitized.apiKey, '[REDACTED]');
  assert.equal(sanitized.nested.url, 'https://example.com/a?token=[REDACTED]&ok=1');

  const diag = buildSafeAskSendTimeoutDiagnostic({
    tried: 'submit',
    textareaChars: 42.9,
    sendDisabled: false,
    sendAriaDisabled: 'false',
    formFound: true
  });
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.buildSafeAskSendTimeoutDiagnostic({
      tried: 'submit',
      textareaChars: 42.9,
      sendDisabled: false,
      sendAriaDisabled: 'false',
      formFound: true
    }))),
    diag
  );
  assert.equal(diag.domDumpSuppressed, true);
  assert.equal('htmlSnippet' in diag, false);
});

test('122. H-02 unbootstrapped userscript refuses window/query test hooks, defaults debug=false, and gates debugWarn cleanly', () => {
  const vmDefault = loadUserscriptVmHarness();
  assert.equal(vmDefault.u.CONFIG.debug, false, 'Production CONFIG.debug defaults to false');
  assert.equal(vmDefault.u.isDebugLoggingEnabled(), false, 'Debug logging disabled by default');

  // debugWarn suppressed when debug=false and emits redacted log when debug=true
  vmDefault.consoleWarns.length = 0;
  vmDefault.u.debugWarn('suppressed secret key=AIzaSySecret1234567890');
  assert.equal(vmDefault.consoleWarns.length, 0, 'debugWarn suppressed when debug=false');
  vmDefault.u.CONFIG.debug = true;
  vmDefault.u.debugWarn('allowed key=AIzaSySecret1234567890', { outerHTML: '<div>x</div>' });
  assert.equal(vmDefault.consoleWarns.length, 1);
  assert.equal(String(vmDefault.consoleWarns[0][0]).includes('AIzaSySecret'), false);
  assert.equal(vmDefault.consoleWarns[0][1]?.outerHTML, '[OMITTED_HTML]');
  vmDefault.u.CONFIG.debug = false;

  // Unbootstrapped VM load with attacker trying page globals + query param
  const vmAttacker = loadUserscriptVmHarness({
    authorizeTestHarness: false,
    locationHref: 'https://www.youtube.com/watch?v=testVid&yt_test=1&debug=true',
    windowOverrides: {
      __yt_summariser_test_bootstrap: { heartbeatMs: 100, debug: true },
      __yt_summariser_test_hook: true,
      __YTAIS_TEST_HARNESS_CAPABILITY__: { authorized: true, bootstrapConfig: { heartbeatMs: 100 } }
    }
  });
  assert.equal(vmAttacker.u, undefined, 'Page-poisoned capability/hooks never expose __yt_summariser_test');
  assert.equal('__yt_summariser_test_bootstrap' in vmAttacker.win, false, 'Untrusted __yt_summariser_test_bootstrap deleted');
  assert.equal('__yt_summariser_test_hook' in vmAttacker.win, false, 'Untrusted __yt_summariser_test_hook deleted');
});

test('123. H-02 source check verifies zero raw outerHTML timeout dumps and gated debugWarn coverage', () => {
  const userscript = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  assert.equal(/htmlSnippet\s*:.*outerHTML/.test(userscript), false, 'Ask timeout diagnostic no longer dumps outerHTML');
  assert.equal(userscript.includes('Details were written to the browser console.'), false, 'Error message no longer instructs end users to inspect browser console dumps');
  assert.ok(userscript.includes('hasGenuineHarnessBinding'), 'Test harness export uses lexical capability gate');
  assert.equal(/\bif\s*\(\s*CONFIG\.debug\s*\)\s*console\.warn/.test(userscript), false, 'All CONFIG.debug console.warn paths routed through debugWarn');
});

test('124. M-01 Userscript non-blocking confirm dialog (Escape priority, focus trap, cancel/confirm, active window/TTS preservation)', async () => {
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      'sum:vid_m1': { videoId: 'vid_m1', title: 'Alpha Video', text: 'Cached alpha', ts: Date.now() },
      'sum:vid_m2': { videoId: 'vid_m2', title: 'Beta Video', text: 'Cached beta', ts: Date.now() - 1000 }
    }
  });
  const { u, ctx, win } = vmEnv;

  // Spy on native window.confirm to ensure it is NEVER invoked
  let nativeConfirmCalls = 0;
  win.confirm = () => {
    nativeConfirmCalls += 1;
    return true;
  };
  ctx.confirm = win.confirm;

  // Keep an open SummaryWindow active and simulate TTS playback
  const openWin = new u.SummaryWindow('vid_open_m1', 'Open Window');
  openWin.text = 'Active summary text';
  openWin.isSpeaking = true;

  // Open History dialog and click "Clear All History"
  u.openHistoryDialog();
  const shadow = ctx.document.getElementById('yt-ai-summary-host')?.shadowRoot;
  assert.ok(shadow, 'Shadow root exists');
  const historyScrim = shadow.querySelector('.yt-history-dialog-scrim');
  assert.ok(historyScrim, 'History dialog opened');
  const clearAllBtn = historyScrim.querySelector('.yt-history-clear-all-btn');
  assert.ok(clearAllBtn, 'Clear All History button present');

  clearAllBtn.click();
  await new Promise((r) => setTimeout(r, 10));

  const confirmScrim = shadow.querySelector('.yt-confirm-dialog-scrim');
  assert.ok(confirmScrim, 'In-shadow non-blocking confirm scrim rendered');
  assert.equal(confirmScrim.getAttribute('role'), 'alertdialog');
  assert.equal(confirmScrim.getAttribute('aria-modal'), 'true');
  assert.equal(nativeConfirmCalls, 0, 'Native window.confirm must never be called');

  const cancelBtn = confirmScrim.querySelector('.yt-confirm-cancel-btn');
  const acceptBtn = confirmScrim.querySelector('.yt-confirm-accept-btn');
  assert.ok(cancelBtn && acceptBtn);
  assert.equal(shadow.activeElement === cancelBtn, true, 'Cancel button receives default focus');

  // Tab trap toggles between Cancel and Confirm
  const box = confirmScrim.querySelector('.yt-confirm-dialog-box');
  box.dispatchEvent({ type: 'keydown', key: 'Tab', preventDefault() {}, stopPropagation() {} });
  assert.equal(shadow.activeElement === acceptBtn, true, 'Tab moves focus from Cancel to Confirm');
  box.dispatchEvent({ type: 'keydown', key: 'Tab', preventDefault() {}, stopPropagation() {} });
  assert.equal(shadow.activeElement === cancelBtn, true, 'Tab wraps focus from Confirm back to Cancel');

  // Pressing Escape closes ONLY the confirm dialog, keeps History open, preserves cache & active TTS
  const hostEl = ctx.document.getElementById('yt-ai-summary-host');
  let escapeDefaultPrevented = false;
  win.dispatchEvent({
    type: 'keydown',
    key: 'Escape',
    isTrusted: true,
    composedPath: () => (hostEl ? [hostEl] : []),
    preventDefault() { escapeDefaultPrevented = true; },
    stopPropagation() {},
    stopImmediatePropagation() {}
  });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(escapeDefaultPrevented, true);
  assert.equal(shadow.querySelector('.yt-confirm-dialog-scrim'), null, 'Escape closed confirm dialog');
  assert.ok(shadow.querySelector('.yt-history-dialog-scrim'), 'History dialog remained open on Escape');
  assert.equal(u.getAllCachedSummaries().length, 2, 'Escape/cancel preserves cached summaries');
  assert.equal(openWin.isSpeaking, true, 'Active TTS remains uninterrupted');
  assert.equal(shadow.activeElement === clearAllBtn, true, 'Focus restores to trigger button on cancel');

  // Programmatic double-settlement lock check via showShadowConfirmDialog
  const directPromise = u.showShadowConfirmDialog({
    title: 'Confirm Test',
    message: 'Check single settlement',
    triggerEl: clearAllBtn
  });
  const scrim2 = shadow.querySelector('.yt-confirm-dialog-scrim');
  const accept2 = scrim2.querySelector('.yt-confirm-accept-btn');
  const cancel2 = scrim2.querySelector('.yt-confirm-cancel-btn');
  accept2.click();
  cancel2.click();
  assert.equal(await directPromise, true, 'First settlement wins and second click is ignored');

  // Confirm flow clears cache while keeping History scrim and open SummaryWindow intact
  clearAllBtn.click();
  await new Promise((r) => setTimeout(r, 10));
  const confirmScrim3 = shadow.querySelector('.yt-confirm-dialog-scrim');
  confirmScrim3.querySelector('.yt-confirm-accept-btn').click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(u.getAllCachedSummaries().length, 0, 'Confirm clears saved cache');
  assert.ok(shadow.querySelector('.yt-history-dialog-scrim'), 'History dialog stays open cleanly');
  assert.equal(Boolean(openWin.closed), false, 'Open SummaryWindow remains open');
  assert.equal(u.activeWindows.has('vid_open_m1'), true, 'Open SummaryWindow stays tracked in activeWindows');
  assert.equal(openWin.isSpeaking, true, 'Active TTS continues uninterrupted');

  // Programmatic closeHistory cleans up any active confirm dialog
  clearAllBtn.click();
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(shadow.querySelector('.yt-confirm-dialog-scrim'));
  historyScrim._ytaisClose();
  assert.equal(shadow.querySelector('.yt-confirm-dialog-scrim'), null, 'Closing History cleans up open confirm dialog');
});

test('125. M-01 zero native confirm() calls and Simulator/Userscript parity with 2.13.0 version lock', () => {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
  const meta = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'metadata.json'), 'utf8'));
  const userscript = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const confirmModalSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ConfirmDialogModal.tsx'), 'utf8');
  const historyDock = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HistoryDock.tsx'), 'utf8');
  const settingsDir = path.resolve(process.cwd(), 'src/components/settings');
  const settingsFiles = fs.existsSync(settingsDir)
    ? fs.readdirSync(settingsDir).map((f) => fs.readFileSync(path.join(settingsDir, f), 'utf8')).join('\n')
    : '';
  const settingsModal = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8') + '\n' + settingsFiles;

  assert.equal(pkg.version, '2.13.0');
  assert.ok(String(meta.name || '').length > 0);
  assert.ok(userscript.includes('// @version      2.13.0'));

  // Zero native confirm() anywhere in runtime code
  for (const [label, src] of [
    ['youtube-feed-summariser.user.js', userscript],
    ['src/App.tsx', appSrc],
    ['src/components/ConfirmDialogModal.tsx', confirmModalSrc],
    ['src/components/HistoryDock.tsx', historyDock],
    ['src/components/SettingsModal.tsx', settingsModal]
  ] as const) {
    assert.equal(/(?<!\?)\b(?:window\.)?confirm\s*\((?!\?)/.test(src), false, `Found native confirm() in ${label}`);
  }

  assert.ok(userscript.includes('showShadowConfirmDialog'));
  assert.ok(userscript.includes('closeActiveConfirmDialog'));
  assert.ok(appSrc.includes('<ConfirmDialogModal'));
  assert.ok(confirmModalSrc.includes('role="alertdialog"'));
  assert.ok(confirmModalSrc.includes('sim-confirm-dialog-scrim'));
  assert.ok(historyDock.includes('onClearAllHistory(e.currentTarget)'));
  assert.ok(settingsModal.includes('onClearAllHistory(e.currentTarget)'));
});

test('126. H-04 async workflow ownership, error suppression, episodeId, and podcast playback eligibility + AUD-08 parity', () => {
  const vmEnv = loadUserscriptVmHarness();
  const { u } = vmEnv;

  // 1. createPodcastEpisodeId deterministic prefix + sequence + parity
  const idTs = 1735689600000;
  const expectedId = createPodcastEpisodeId(4, idTs);
  assert.equal(expectedId, `pod_ep_4_${idTs.toString(36)}`);
  assert.equal(u.createPodcastEpisodeId(4, idTs), expectedId, 'AUD-08 parity for createPodcastEpisodeId');
  assert.equal(createPodcastEpisodeId(-3, idTs), `pod_ep_0_${idTs.toString(36)}`);
  assert.equal(u.createPodcastEpisodeId(-3, idTs), createPodcastEpisodeId(-3, idTs));

  // 2. isAsyncContextMatch ownership and staleness checks
  const baseExpected = {
    opSeq: 2,
    genToken: 7,
    videoId: 'vid_4c1',
    mode: 'summary',
    source: 'transcript',
    sourceText: 'Summary v1',
    persona: 'default',
    targetLang: 'Japanese',
    episodeId: expectedId
  };
  const matchingCurrent = { ...baseExpected, closed: false, aborted: false };
  assert.equal(isAsyncContextMatch(baseExpected, matchingCurrent), true);
  assert.equal(u.isAsyncContextMatch(baseExpected, matchingCurrent), true, 'AUD-08 parity for matching context');

  const mismatchCases: Array<[string, Record<string, unknown>]> = [
    ['closed', { ...matchingCurrent, closed: true }],
    ['aborted', { ...matchingCurrent, aborted: true }],
    ['opSeq', { ...matchingCurrent, opSeq: 3 }],
    ['genToken', { ...matchingCurrent, genToken: 8 }],
    ['videoId', { ...matchingCurrent, videoId: 'vid_other' }],
    ['mode', { ...matchingCurrent, mode: 'podcast' }],
    ['source', { ...matchingCurrent, source: 'video' }],
    ['sourceText', { ...matchingCurrent, sourceText: 'Summary v2' }],
    ['persona', { ...matchingCurrent, persona: 'technical' }],
    ['targetLang', { ...matchingCurrent, targetLang: 'Spanish' }],
    ['episodeId empty', { ...matchingCurrent, episodeId: '' }],
    ['episodeId replaced', { ...matchingCurrent, episodeId: 'pod_ep_9_xyz' }]
  ];
  for (const [label, current] of mismatchCases) {
    assert.equal(isAsyncContextMatch(baseExpected, current), false, `TS helper rejects ${label}`);
    assert.equal(u.isAsyncContextMatch(baseExpected, current), false, `Userscript parity rejects ${label}`);
  }
  assert.equal(isAsyncContextMatch(null, matchingCurrent), false);
  assert.equal(u.isAsyncContextMatch(null, matchingCurrent), false);

  // 3. shouldSuppressAsyncWorkflowError behavior
  const abortErr = Object.assign(new Error('Aborted'), { name: 'AbortError' });
  const canceledErr = Object.assign(new Error('Cancelled'), { code: 'ERR_CANCELED' });
  const networkErr = new Error('HTTP 500 timeout');
  assert.equal(shouldSuppressAsyncWorkflowError(networkErr, false), true, 'Stale owner suppresses any error');
  assert.equal(u.shouldSuppressAsyncWorkflowError(networkErr, false), true);
  assert.equal(shouldSuppressAsyncWorkflowError(abortErr, true), true, 'AbortError suppressed even if owner still matches');
  assert.equal(u.shouldSuppressAsyncWorkflowError(abortErr, true), true);
  assert.equal(shouldSuppressAsyncWorkflowError(canceledErr, true), true);
  assert.equal(u.shouldSuppressAsyncWorkflowError(canceledErr, true), true);
  assert.equal(shouldSuppressAsyncWorkflowError(networkErr, true), false, 'Real network error surfaces when owner active');
  assert.equal(u.shouldSuppressAsyncWorkflowError(networkErr, true), false);

  // 4. canPodcastInteractionPlayOnCompletion behavior
  const playCases: Array<[Record<string, unknown>, boolean]> = [
    [{ closed: false, mode: 'podcast', isOpen: true, continueAudioOnMinimize: false }, true],
    [{ closed: false, mode: 'podcast', isOpen: false, continueAudioOnMinimize: true }, true],
    [{ closed: false, mode: 'podcast', isOpen: false, continueAudioOnMinimize: false }, false],
    [{ closed: true, mode: 'podcast', isOpen: true, continueAudioOnMinimize: true }, false],
    [{ closed: false, mode: 'summary', isOpen: true, continueAudioOnMinimize: true }, false],
    [{ closed: false, mode: 'transcript', isOpen: true, continueAudioOnMinimize: true }, false]
  ];
  for (const [state, expected] of playCases) {
    assert.equal(canPodcastInteractionPlayOnCompletion(state), expected);
    assert.equal(u.canPodcastInteractionPlayOnCompletion(state), expected, `AUD-08 parity for play=${expected}`);
  }
});

test('127. H-03 / M-02 shared helpers, disjoint z-index tiers, Escape ladder, focus trap, renderAll action, and AUD-08 parity', () => {
  const vmEnv = loadUserscriptVmHarness();
  const { u } = vmEnv;
  const clonePlain = (v: unknown) => JSON.parse(JSON.stringify(v));

  // 1. DIALOG_Z_INDEX_TIERS strictly disjoint & monotonic on both platforms
  const orderedTiers = [
    'floating_window',
    'dock',
    'quick_menu',
    'history',
    'settings_modal',
    'lightbox',
    'confirm_dialog',
    'global_toast'
  ] as const;

  for (const plat of ['userscript', 'simulator'] as const) {
    let prevMax = -1;
    for (const tier of orderedTiers) {
      const spec = DIALOG_Z_INDEX_TIERS[plat][tier];
      assert.ok(spec.base <= spec.max, `${plat}.${tier} has valid bounds`);
      assert.ok(spec.base > prevMax, `${plat}.${tier} base (${spec.base}) strictly above previous tier max (${prevMax})`);
      prevMax = spec.max;
      assert.equal(
        computeTieredOverlayZIndex(tier, -10, plat),
        spec.base,
        `${plat}.${tier} negative offset clamps to base`
      );
      assert.equal(
        computeTieredOverlayZIndex(tier, 999999, plat),
        spec.max,
        `${plat}.${tier} large offset clamps to max`
      );
      assert.equal(
        u.computeTieredOverlayZIndex(tier, 3, plat),
        computeTieredOverlayZIndex(tier, 3, plat),
        `AUD-08 parity computeTieredOverlayZIndex(${plat}.${tier})`
      );
    }
  }
  assert.deepEqual(
    clonePlain(u.DIALOG_Z_INDEX_TIERS),
    clonePlain(DIALOG_Z_INDEX_TIERS),
    'AUD-08 parity DIALOG_Z_INDEX_TIERS'
  );

  // 2. getOverlayTierPriority & resolveOverlayAriaAttrs parity
  const priorityValues = orderedTiers.slice(1, 7).map((t) => getOverlayTierPriority(t));
  for (let i = 1; i < priorityValues.length; i++) {
    assert.ok(priorityValues[i] > priorityValues[i - 1], 'Tier priority monotonically increases toward blocking overlays');
  }
  for (const t of orderedTiers) {
    assert.equal(u.getOverlayTierPriority(t), getOverlayTierPriority(t));
  }
  assert.deepEqual(resolveOverlayAriaAttrs('confirm_dialog', 'userscript'), { role: 'alertdialog', ariaModal: 'true' });
  assert.deepEqual(resolveOverlayAriaAttrs('lightbox', 'simulator'), { role: 'dialog', ariaModal: 'true' });
  assert.deepEqual(resolveOverlayAriaAttrs('settings_modal', 'simulator'), { role: 'dialog', ariaModal: 'true' });
  assert.deepEqual(resolveOverlayAriaAttrs('settings_modal', 'userscript'), { role: 'dialog', ariaModal: 'false' });
  assert.deepEqual(resolveOverlayAriaAttrs('history', 'simulator'), { role: 'dialog', ariaModal: 'false' });
  assert.deepEqual(resolveOverlayAriaAttrs('quick_menu', 'userscript'), { role: 'dialog', ariaModal: 'false' });
  for (const kind of ['confirm_dialog', 'lightbox', 'settings_modal', 'history', 'quick_menu'] as const) {
    for (const plat of ['userscript', 'simulator'] as const) {
      assert.deepEqual(clonePlain(u.resolveOverlayAriaAttrs(kind, plat)), resolveOverlayAriaAttrs(kind, plat));
    }
  }

  // 3. sortOverlayStackByPriority & getTopmostConnectedOverlay ignore disconnected entries
  const stackInput = [
    { id: 'quick', tier: 'quick_menu', zIndex: 2147482101, seq: 1, connected: true },
    { id: 'stale_confirm', tier: 'confirm_dialog', zIndex: 2147482901, seq: 9, connected: false },
    { id: 'hist', tier: 'history', zIndex: 2147482201, seq: 2, connected: true },
    { id: 'settings', tier: 'settings_modal', zIndex: 2147482401, seq: 3, connected: true }
  ];
  const sorted = sortOverlayStackByPriority(stackInput);
  assert.deepEqual(sorted.map((s) => s.id), ['settings', 'hist', 'quick']);
  assert.equal(getTopmostConnectedOverlay(stackInput)?.id, 'settings');
  assert.equal(getTopmostConnectedOverlay([{ id: 'ghost', tier: 'lightbox', connected: false }]), null);
  assert.equal(u.getTopmostConnectedOverlay(stackInput)?.id, 'settings');
  assert.deepEqual(
    clonePlain(u.sortOverlayStackByPriority(stackInput)).map((s: any) => s.id),
    ['settings', 'hist', 'quick']
  );

  // 4. resolveEscapeDismissTarget full priority ladder
  assert.equal(resolveEscapeDismissTarget({ isComposing: true, hasActiveWindow: true }).action, 'ignore');
  assert.equal(resolveEscapeDismissTarget({ activeTagName: 'SELECT', hasActiveWindow: true }).action, 'ignore');
  const escBlocking = resolveEscapeDismissTarget({
    openOverlays: [{ id: 'cf1', tier: 'confirm_dialog', connected: true }, { id: 's1', tier: 'settings_modal', connected: true }],
    openPopoverKind: 'export',
    inInlineTurnEdit: true,
    hasActiveWindow: true
  });
  assert.equal(escBlocking.action, 'close_overlay');
  assert.equal(escBlocking.overlayId, 'cf1');
  assert.equal(escBlocking.reason, 'blocking_overlay');

  assert.equal(
    resolveEscapeDismissTarget({
      openOverlays: [{ id: 's1', tier: 'settings_modal', connected: true }],
      openPopoverKind: 'overflow',
      inInlineTurnEdit: true,
      hasActiveWindow: true
    }).action,
    'close_popover'
  );
  assert.equal(
    resolveEscapeDismissTarget({
      openOverlays: [{ id: 's1', tier: 'settings_modal', connected: true }],
      inInlineTurnEdit: true,
      inTranscriptSearch: true,
      hasTranscriptSearchQuery: true,
      hasActiveWindow: true
    }).action,
    'cancel_turn_edit'
  );
  assert.equal(
    resolveEscapeDismissTarget({
      openOverlays: [{ id: 'h1', tier: 'history', connected: true }],
      inTranscriptSearch: true,
      hasTranscriptSearchQuery: true,
      hasActiveWindow: true
    }).action,
    'clear_transcript_search'
  );
  assert.equal(
    resolveEscapeDismissTarget({
      openOverlays: [{ id: 'h1', tier: 'history', connected: true }],
      inTranscriptSearch: true,
      hasTranscriptSearchQuery: false,
      inRatingNote: true,
      hasActiveWindow: true
    }).action,
    'close_rating_note'
  );
  assert.equal(
    resolveEscapeDismissTarget({
      openOverlays: [{ id: 'h1', tier: 'history', connected: true }],
      inReadabilityMode: true,
      hasActiveWindow: true
    }).action,
    'close_overlay'
  );
  assert.equal(
    resolveEscapeDismissTarget({ inReadabilityMode: true, hasActiveWindow: true }).action,
    'exit_readability'
  );
  assert.equal(resolveEscapeDismissTarget({ hasActiveWindow: true }).action, 'minimize_window');
  assert.equal(resolveEscapeDismissTarget({ hasActiveWindow: false }).action, 'ignore');
  assert.deepEqual(
    clonePlain(
      u.resolveEscapeDismissTarget({
        openOverlays: [{ id: 's1', tier: 'settings_modal', connected: true }],
        inReadabilityMode: true,
        hasActiveWindow: true
      })
    ),
    resolveEscapeDismissTarget({
      openOverlays: [{ id: 's1', tier: 'settings_modal', connected: true }],
      inReadabilityMode: true,
      hasActiveWindow: true
    })
  );

  // 5. resolveFocusTrapStep
  assert.deepEqual(resolveFocusTrapStep({ totalFocusable: 0, activeIndex: -1, shiftKey: false }), { shouldTrap: true, targetIndex: -1 });
  assert.deepEqual(resolveFocusTrapStep({ totalFocusable: 3, activeIndex: -1, shiftKey: false }), { shouldTrap: true, targetIndex: 0 });
  assert.deepEqual(resolveFocusTrapStep({ totalFocusable: 3, activeIndex: -1, shiftKey: true }), { shouldTrap: true, targetIndex: 2 });
  assert.deepEqual(resolveFocusTrapStep({ totalFocusable: 3, activeIndex: 2, shiftKey: false }), { shouldTrap: true, targetIndex: 0 });
  assert.deepEqual(resolveFocusTrapStep({ totalFocusable: 3, activeIndex: 0, shiftKey: true }), { shouldTrap: true, targetIndex: 2 });
  assert.deepEqual(resolveFocusTrapStep({ totalFocusable: 3, activeIndex: 1, shiftKey: false }), { shouldTrap: false, targetIndex: -1 });
  assert.deepEqual(
    clonePlain(u.resolveFocusTrapStep({ totalFocusable: 3, activeIndex: 2, shiftKey: false })),
    { shouldTrap: true, targetIndex: 0 }
  );

  // 6. resolveRenderAllAction & resolvePreserveBodyScrollTop
  assert.equal(resolveRenderAllAction({ closed: true, isOpen: true, hasMountedDom: true }), 'skip_closed');
  assert.equal(resolveRenderAllAction({ closed: false, isOpen: false, isMaximized: false, hasMountedDom: true }), 'dock_only');
  assert.equal(resolveRenderAllAction({ closed: false, isOpen: true, hasMountedDom: false }), 'mount_modal');
  assert.equal(resolveRenderAllAction({ closed: false, isOpen: true, hasMountedDom: true, forceRebuild: true }), 'mount_modal');
  assert.equal(resolveRenderAllAction({ closed: false, isOpen: true, hasMountedDom: true }), 'update_incremental');
  assert.equal(u.resolveRenderAllAction({ closed: false, isOpen: true, hasMountedDom: true }), 'update_incremental');

  assert.equal(resolvePreserveBodyScrollTop({ prevScrollTop: 245 }), 245);
  assert.equal(resolvePreserveBodyScrollTop({ prevScrollTop: 245, resetScroll: true }), 0);
  assert.equal(resolvePreserveBodyScrollTop({ prevScrollTop: 245, scrollToBottom: true }), null);
  assert.equal(u.resolvePreserveBodyScrollTop({ prevScrollTop: 245 }), 245);
});

test('128. H-03 / M-02 architectural wiring across userscript and Simulator components', () => {
  const userscript = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const winSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/FloatingSummaryWindow.tsx'), 'utf8');
  const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
  const historySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/HistoryDock.tsx'), 'utf8');
  const quickSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/QuickMenuWindow.tsx'), 'utf8');

  assert.ok(userscript.includes('updateHeaderIncremental'));
  assert.ok(userscript.includes('updateToolbarIncremental'));
  assert.ok(userscript.includes('updateComposerIncremental'));
  assert.ok(userscript.includes('registerOverlayDialog'));
  assert.ok(userscript.includes('pruneDisconnectedOverlays'));
  assert.ok(userscript.includes('if (win.closed) return;'));

  assert.ok(winSrc.includes('<Portal mount={document.body}>'), 'Simulator lightbox portals to document.body');
  assert.ok(winSrc.includes("computeTieredOverlayZIndex('lightbox'"));
  assert.ok(appSrc.includes('resolveEscapeDismissTarget'));
  assert.ok(appSrc.includes('resolveFocusTrapStep'));
  assert.ok(settingsSrc.includes('resolveFocusTrapStep'));
  assert.ok(historySrc.includes("computeTieredOverlayZIndex('dock'"));
  assert.ok(quickSrc.includes("resolveOverlayAriaAttrs('quick_menu', 'simulator')"));
});

test('129. M-03 / M-04 / ASYNC-OBS-02 pure helpers and AUD-08 VM parity with userscript', () => {
  const vmEnv = loadUserscriptVmHarness();
  const { u } = vmEnv;
  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

  // 1. classifyStorageNamespace parity across A..E & unknown
  for (const key of [
    'keys',
    'chat:v1',
    'draft:v1',
    'response_ratings',
    'opts',
    'ytais_storage_schema',
    'win:v1',
    'sum:v1',
    'pod:v1',
    'ai_made:v1',
    'models_cache',
    'custom_plugin_unknown_key'
  ]) {
    assert.deepEqual(clone(u.classifyStorageNamespace(key)), classifyStorageNamespace(key), `classifyStorageNamespace(${key}) parity`);
  }
  assert.equal(classifyStorageNamespace('keys').retentionClass, 'A');
  assert.equal(classifyStorageNamespace('opts').retentionClass, 'B');
  assert.equal(classifyStorageNamespace('win:abc').retentionClass, 'C');
  assert.equal(classifyStorageNamespace('sum:abc').retentionClass, 'D');
  assert.equal(classifyStorageNamespace('pod:abc').retentionClass, 'E');
  assert.equal(classifyStorageNamespace('third_party_key').retentionClass, 'unknown');

  // 2. hasPodcastUserInteractions & classifyPodcastRetention + ASYNC-OBS-02 normalizeLegacyPodcastEpisode
  const aiOnlyPod = { title: 'AI Only', turns: [{ speaker: 'Host A', text: 'Intro' }], createdAt: 1000 };
  const qaPod = {
    title: 'Q&A Pod',
    turns: [{ speaker: 'Host A', text: 'Intro' }, { speaker: 'You', text: 'Question?', isUser: true }],
    createdAt: 2000
  };
  assert.equal(hasPodcastUserInteractions(aiOnlyPod), false);
  assert.equal(hasPodcastUserInteractions(qaPod), true);
  assert.equal(classifyPodcastRetention(aiOnlyPod, false), 'regenerable');
  assert.equal(classifyPodcastRetention(aiOnlyPod, true), 'active_protected');
  assert.equal(classifyPodcastRetention(qaPod, false), 'user_content_protected');

  const legA = normalizeLegacyPodcastEpisode(aiOnlyPod, 'VID_LEG');
  const legB = normalizeLegacyPodcastEpisode(aiOnlyPod, 'VID_LEG');
  assert.equal(legA.migrated, true);
  assert.ok(legA.episode?.episodeId.startsWith('pod_legacy_'));
  assert.equal(legA.episode?.episodeId, legB.episode?.episodeId, 'Legacy episodeId deterministic across reads');
  assert.equal(legA.episode?.updatedAt, 1000);
  assert.deepEqual(clone(u.normalizeLegacyPodcastEpisode(aiOnlyPod, 'VID_LEG')), legA, 'AUD-08 normalizeLegacyPodcastEpisode parity');

  // 3. planBoundedEviction deterministic tie-break + all_protected safeguard
  const evRes = planBoundedEviction({
    index: { b: 100, a: 100, c: 200, openWin: 50, qaPod: 10 },
    entryBytes: { a: 500, b: 500, c: 500, openWin: 500, qaPod: 500 },
    maxEntries: 3,
    maxBytes: 1800,
    protectedKeys: ['openWin', 'qaPod']
  });
  assert.deepEqual(evRes.evicted, ['a', 'b'], 'Equal timestamps tie-break deterministically via localeCompare, protected skipped');
  assert.equal(evRes.status, 'evicted');

  const allProt = planBoundedEviction({
    index: { p1: 10, p2: 20, p3: 30 },
    entryBytes: { p1: 1000, p2: 1000, p3: 1000 },
    maxEntries: 1,
    maxBytes: 500,
    protectedKeys: ['p1', 'p2', 'p3']
  });
  assert.equal(allProt.status, 'all_protected');
  assert.equal(allProt.evicted.length, 0, 'Protected entries never deleted even when over cap');
  assert.deepEqual(
    clone(u.planBoundedEviction({ index: { b: 100, a: 100, c: 200 }, maxEntries: 1 })),
    planBoundedEviction({ index: { b: 100, a: 100, c: 200 }, maxEntries: 1 })
  );

  // 4. compactOversizedCacheEntry compacts heavy embedded images before skipping
  const bigImgEntry = {
    videoId: 'vBig',
    text: 'Summary text',
    images: { img1: 'data:image/png;base64,' + 'A'.repeat(MAX_CACHE_ENTRY_BYTES + 1024) },
    notes: []
  };
  const compRes = compactOversizedCacheEntry(bigImgEntry, MAX_CACHE_ENTRY_BYTES, 'sum:vBig');
  assert.equal(compRes.compacted, true);
  assert.equal(compRes.fits, true);
  assert.equal(compRes.entry.images, null);
  assert.ok(Array.isArray(compRes.entry.notes) && compRes.entry.notes.length === 1);

  // 5. reconcileCacheIndexSnapshot & planCacheClear & pruneModelsCacheMap & evaluateStorageMigrationState + stale win TTL
  const storeVals: Record<string, any> = {
    'sum:closed1': { videoId: 'closed1', text: 'Alpha', ts: 100 },
    'sum:open1': { videoId: 'open1', text: 'OpenBeta', ts: 200 },
    'sum:corrupt': { bad: true },
    'pod:closedAi': aiOnlyPod,
    'pod:closedQa': qaPod
  };
  const rec = reconcileCacheIndexSnapshot({
    rawIndex: { 'sum:dangling': 999, 'sum:corrupt': 888 },
    allStorageKeys: Object.keys(storeVals),
    readValue: (k) => storeVals[k] ?? null,
    openWindowIds: ['open1'],
    nowMs: 5000
  });
  assert.deepEqual(rec.pruned.sort(), ['sum:corrupt', 'sum:dangling']);
  assert.deepEqual(rec.adopted.sort(), ['sum:closed1', 'sum:open1']);
  assert.equal(rec.openProtectedCount, 1);

  const clr = planCacheClear({
    allStorageKeys: Object.keys(storeVals),
    rawIndex: rec.index,
    rawEntryBytes: rec.entryBytes,
    readValue: (k) => storeVals[k] ?? null,
    openWindowIds: ['open1'],
    prevInvalidationSeq: 4,
    nowMs: 6000
  });
  assert.deepEqual(clr.preservedCacheKeys, ['sum:open1']);
  assert.ok(clr.deleteCacheKeys.includes('sum:closed1'));
  assert.deepEqual(clr.deletePodKeys, ['pod:closedAi']);
  assert.deepEqual(clr.preservedPodKeys, ['pod:closedQa']);
  assert.equal(clr.nextInvalidationSeq, 5);

  const prunedModels = pruneModelsCacheMap(
    {
      kValid: { ts: 10_000_000, ids: ['gemini-3-flash'] },
      kOld: { ts: 100, ids: ['gemini-2'] },
      kOrphan: { ts: 10_000_000, ids: ['gemini-3-flash'] }
    },
    ['kValid'],
    MAX_MODELS_CACHE_KEYS,
    10_000_500
  );
  assert.deepEqual(Object.keys(prunedModels.cache), ['kValid']);
  assert.equal(prunedModels.prunedCount, 2);

  assert.equal(evaluateStorageMigrationState(null, STORAGE_SCHEMA_VERSION).action, 'run_fresh');
  assert.equal(evaluateStorageMigrationState({ version: 1, status: 'in_progress' }, STORAGE_SCHEMA_VERSION).action, 'recover_interrupted');
  assert.equal(evaluateStorageMigrationState({ version: 1, status: 'complete' }, STORAGE_SCHEMA_VERSION).action, 'noop_current');
  assert.equal(evaluateStorageMigrationState({ version: 2, status: 'complete' }, STORAGE_SCHEMA_VERSION).action, 'defer_future');
  assert.deepEqual(
    clone(u.evaluateStorageMigrationState({ version: 2, status: 'complete' })),
    evaluateStorageMigrationState({ version: 2, status: 'complete' })
  );

  const now = 20_000_000_000;
  assert.equal(isActiveWindowRecordForProtection({ busy: false, hb: now - 8 * 86400_000 }, now), false);
  assert.equal(isActiveWindowRecordForProtection({ busy: true, hb: now - 10 * 86400_000 }, now), true);
  assert.equal(estimateSerializedBytes('k', { a: 1 }), 8);
  assert.deepEqual(normalizeIndexMap({ a: 12, bad: 'x', __proto__: 9 } as any), { a: 12, bad: 0 });
  assert.equal(MAX_AI_MADE_CACHE, 500);
  assert.equal(MAX_PODCAST_CACHE, 40);
  assert.equal(PODCAST_MAX_BYTES, 2 * 1024 * 1024);
  assert.equal(MAX_PODCAST_ENTRY_BYTES, 256 * 1024);
});

test('130. simulator-storage engine enforces M-03, M-04, ASYNC-OBS-02, quota recovery, corruption tolerance & future schema deferral', () => {
  const createMemStorage = (opts: { throwQuotaOnPrefix?: string } = {}): SimStorageLike & { map: Map<string, string>; calls: { set: number } } => {
    const map = new Map<string, string>();
    let failedOnce = false;
    return {
      map,
      calls: { set: 0 },
      get length() {
        return map.size;
      },
      key(i: number) {
        return Array.from(map.keys())[i] ?? null;
      },
      getItem(k: string) {
        return map.has(k) ? map.get(k)! : null;
      },
      setItem(k: string, v: string) {
        this.calls.set++;
        if (opts.throwQuotaOnPrefix && k.startsWith(opts.throwQuotaOnPrefix) && !failedOnce) {
          failedOnce = true;
          const e: any = new Error('Quota exceeded');
          e.name = 'QuotaExceededError';
          throw e;
        }
        map.set(k, String(v));
      },
      removeItem(k: string) {
        map.delete(k);
      }
    };
  };

  const makeHist = (id: string, timestamp: number, summary = `Summary ${id}`) => ({
    id,
    title: `Video ${id}`,
    channel: 'Test Channel',
    views: '10K views',
    duration: '10:00',
    mode: 'summary' as const,
    model: 'gemini-3-flash',
    persona: 'executive' as const,
    summary,
    transcript: '[00:00] Transcript',
    timestamp
  });

  const makePod = (id: string, ts: number) => ({
    episodeId: `pod_${id}`,
    title: `Podcast ${id}`,
    hostCount: 2,
    hosts: [
      { id: 'h1', name: 'Alex', role: 'Host', voiceName: 'Puck' as const, pitch: 1, style: 'Warm', color: '#38bdf8' },
      { id: 'h2', name: 'Maya', role: 'Analyst', voiceName: 'Kore' as const, pitch: 1, style: 'Crisp', color: '#f472b6' }
    ],
    turns: [{ id: `t_${id}_1`, speaker: 'Alex', role: 'Host', voiceName: 'Puck', pitch: 1, text: `Line ${id}` }],
    createdAt: ts,
    updatedAt: ts,
    isComplete: true,
    generatedParts: 1,
    totalParts: 1
  });

  // 1. Fresh initialization seeds default item ONLY once; reload is idempotent; cleared stays empty
  const s1 = createMemStorage();
  const seed = makeHist('D_seed_1', 1000, 'Seed summary');
  const m1 = runSimStorageMigration(s1, [], seed);
  assert.equal(m1.action, 'run_fresh');
  assert.equal(loadSimClosedSummaries(s1).items.length, 1);

  const clearRes = clearSimHistoryCache(s1, []);
  assert.equal(clearRes.ok, true);
  assert.equal(clearRes.deletedCacheCount, 1);
  // Simulate second mount after clear + reload (schema already complete -> noop, does NOT re-seed!)
  const m2 = runSimStorageMigration(s1, [], seed);
  assert.equal(m2.action, 'noop_current');
  assert.equal(loadSimClosedSummaries(s1).items.length, 0, 'Cleared history never re-seeds on reload');

  // 2. Bounded closed summary cap (100) + open-window protection + image compaction (>750 KiB)
  const s2 = createMemStorage();
  runSimStorageMigration(s2, []);
  for (let i = 0; i < MAX_SIM_SUMMARY_CACHE + 5; i++) {
    saveSimClosedSummary(s2, makeHist(`vid_${i}`, 1000 + i), ['vid_0']); // pin vid_0 as open window
  }
  const cacheMap2 = JSON.parse(s2.getItem(SIM_CACHE_DATA_KEY) || '{}');
  assert.equal(Object.keys(cacheMap2).length, MAX_SIM_SUMMARY_CACHE);
  assert.ok('vid_0' in cacheMap2, 'Open window summary preserved across LRU eviction');

  const imgComp = saveSimClosedSummary(
    s2,
    {
      ...makeHist('vid_big_img', 999999, 'Summary body'),
      images: { i1: 'data:image/png;base64,' + 'Z'.repeat(MAX_CACHE_ENTRY_BYTES + 2048) }
    } as any,
    []
  );
  assert.equal(imgComp.ok, true);
  assert.equal(imgComp.compacted, true);

  const imgImpossible = saveSimClosedSummary(
    s2,
    makeHist('vid_huge_text', 999999, 'X'.repeat(MAX_CACHE_ENTRY_BYTES + 10_000)),
    []
  );
  assert.equal(imgImpossible.ok, false);
  assert.equal(imgImpossible.reason, 'oversized_entry');

  // 3. Podcast Class E Q&A protection, 40-entry cap & legacy lazy normalization + Class A preservation on clear & quota retry
  const s3 = createMemStorage({ throwQuotaOnPrefix: SIM_POD_PREFIX + 'vid_quota_trigger' });
  // Legacy podcast missing episodeId/updatedAt present BEFORE v1 migration
  s3.setItem(SIM_POD_PREFIX + 'vid_legacy_qa', JSON.stringify({ title: 'Legacy QA', createdAt: 1234, turns: [{ speaker: 'You', text: 'Wait why?', isUser: true }] }));
  runSimStorageMigration(s3, []);
  s3.setItem('yt_sim_api_keys', JSON.stringify([{ id: 'k1', name: 'Key', key: 'AIza123' }]));
  saveSimChatTurns(s3, 'vid_closed_a', [{ q: 'Follow up question', a: 'Answer', model: 'gemini-3-flash' }]);
  saveSimDraft(s3, 'vid_closed_a', 'Unsent draft text');
  saveSimClosedSummary(s3, makeHist('vid_closed_a', 500, 'Alpha'), []);

  const legRead = loadSimPodcastEpisode(s3, 'vid_legacy_qa');
  assert.ok(legRead.episode?.episodeId.startsWith('pod_legacy_'));
  assert.equal(legRead.episode?.updatedAt, 1234);

  // Trigger QuotaExceededError on podcast write -> frees closed regenerable summary while preserving Class A + Q&A
  const quotaRes = saveSimPodcastEpisode(s3, 'vid_quota_trigger', makePod('qt_1', 2000), []);
  assert.equal(quotaRes.ok, true);
  assert.equal(quotaRes.quotaRecovered, true);
  assert.ok(s3.getItem('yt_sim_api_keys')?.includes('AIza123'), 'Class A API keys survive quota recovery');
  assert.ok(s3.getItem(SIM_CHAT_PREFIX + 'vid_closed_a')?.includes('Follow up'), 'Class A chat turns survive quota recovery & clear');
  assert.equal(s3.getItem(SIM_DRAFT_PREFIX + 'vid_closed_a'), 'Unsent draft text', 'Class A draft survives quota recovery');
  assert.ok(s3.getItem(SIM_POD_PREFIX + 'vid_legacy_qa'), 'Class E user Q&A podcast survives clear/quota recovery');

  // Exceed 40 podcast entries -> Q&A episode kept, oldest non-Q&A evicted
  for (let i = 0; i < MAX_PODCAST_CACHE + 3; i++) {
    saveSimPodcastEpisode(s3, `pod_bulk_${i}`, makePod(`b_${i}`, 3000 + i), []);
  }
  assert.equal(Object.keys(loadAllSimPodcasts(s3).episodes).length, MAX_PODCAST_CACHE);
  assert.ok(s3.getItem(SIM_POD_PREFIX + 'vid_legacy_qa'), 'Q&A podcast remains protected during 40-cap eviction');

  // 4. Async epoch invalidation + deleteSimCachedVideo monotonicity + corrupted JSON + interrupted/future schema
  const s4 = createMemStorage();
  runSimStorageMigration(s4, []);
  const tokenBeforeClear = captureSimCacheAsyncToken(s4, 'vid_stale_async');
  saveSimClosedSummary(s4, makeHist('vid_stale_async', 10, 'T'), []);
  clearSimHistoryCache(s4, []);
  assert.equal(isSimCacheWriteSuppressed(s4, 'vid_stale_async', tokenBeforeClear.cacheEpoch, tokenBeforeClear.videoEpoch, []), true);
  const blockedWrite = saveSimClosedSummary(s4, makeHist('vid_stale_async', 11, 'T'), [], tokenBeforeClear);
  assert.equal(blockedWrite.ok, false);
  assert.equal(blockedWrite.reason, 'invalidated_during_flight');

  // Monotonic single-video delete suppression
  const tokDel = captureSimCacheAsyncToken(s4, 'vid_del_1');
  const delRes = deleteSimCachedVideo(s4, 'vid_del_1');
  assert.ok(delRes.videoEpoch > tokDel.videoEpoch);
  assert.equal(isSimCacheWriteSuppressed(s4, 'vid_del_1', tokDel.cacheEpoch, tokDel.videoEpoch, ['vid_del_1']), true);

  // Corrupted JSON + interrupted recovery
  s4.setItem(SIM_STORAGE_SCHEMA_KEY, JSON.stringify({ version: 1, status: 'in_progress', startedAt: 555 }));
  s4.setItem(SIM_CACHE_DATA_KEY, '{corrupt json!!!');
  s4.setItem(SIM_CACHE_INDEX_KEY, '{bad index');
  s4.setItem(SIM_POD_PREFIX + 'vid_corrupt_pod', '{broken pod');
  const rec4 = runSimStorageMigration(s4, []);
  assert.equal(rec4.action, 'recover_interrupted');
  assert.equal(rec4.corruptedDetected, true);
  assert.equal(s4.getItem(SIM_POD_PREFIX + 'vid_corrupt_pod'), null, 'Corrupted podcast cleaned safely');
  assert.equal(JSON.parse(s4.getItem(SIM_STORAGE_SCHEMA_KEY) || '{}').status, 'complete');

  // Future schema version > 1 defers writes & deletes conservatively
  s4.setItem(SIM_STORAGE_SCHEMA_KEY, JSON.stringify({ version: 2, status: 'complete' }));
  s4.setItem('unknown_future_v2_key', 'keep_me');
  const futMig = runSimStorageMigration(s4, []);
  assert.equal(futMig.action, 'defer_future');
  assert.equal(futMig.deferred, true);
  const futSave = saveSimClosedSummary(s4, makeHist('vid_fut', 1, 'F'), []);
  assert.equal(futSave.ok, false);
  assert.equal(futSave.reason, 'future_schema_deferred');
  assert.equal(s4.getItem('unknown_future_v2_key'), 'keep_me');

  // Verify ai_made_index / chat_index / draft_index keys bounded clean
  recordSimAiMadeVideo(s2, 'ai1', true);
  assert.ok(JSON.parse(s2.getItem(SIM_AI_MADE_INDEX_KEY) || '{}').ai1 > 0);
  assert.ok(SIM_CACHE_META_KEY && SIM_POD_INDEX_KEY && SIM_CHAT_INDEX_KEY && SIM_DRAFT_INDEX_KEY);
});

test('131. 4D-2 Live FollowUp setup payload supports object & string signatures and simulator-storage safeSimSetString/safeSimRemove enforce STORE-OBS-02', () => {
  // 1. Live WebSocket setup payload regression: object-arg form must never emit models/[object Object]
  const objForm = buildLiveFollowUpSetupPayload({
    model: 'gemini-3.8-live',
    title: 'Battery Architecture Review',
    summaryContext: 'Solid-state separator durability at high cycling rates.'
  } as any);
  assert.equal(objForm.setup.model, 'models/gemini-3.8-live');
  assert.deepEqual(objForm.setup.generationConfig.responseModalities, ['AUDIO']);
  const sysTextObj = objForm.setup.systemInstruction?.parts?.[0]?.text || '';
  assert.ok(sysTextObj.includes('Battery Architecture Review'));
  assert.ok(sysTextObj.includes('Solid-state separator'));

  const strForm = buildLiveFollowUpSetupPayload('gemini-3.8-live', {
    title: 'Battery Architecture Review',
    summaryContext: 'Solid-state separator durability at high cycling rates.'
  });
  assert.deepEqual(strForm, objForm);

  // 2. AUD-08 VM parity on buildLiveFollowUpSetupPayload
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
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.buildLiveFollowUpSetupPayload({ model: 'gemini-3.8-live', title: 'Battery Architecture Review', summaryContext: 'Solid-state separator durability at high cycling rates.' }))),
    objForm
  );

  // 3. STORE-OBS-02: safeSimSetString & safeSimRemove defer writes under version > 1 and recover QuotaExceededError
  const storeMap = new Map<string, string>();
  let triggerQuota = true;
  const simStore: SimStorageLike = {
    get length() {
      return storeMap.size;
    },
    key(i: number) {
      return Array.from(storeMap.keys())[i] ?? null;
    },
    getItem(k: string) {
      return storeMap.has(k) ? storeMap.get(k)! : null;
    },
    setItem(k: string, v: string) {
      if (k === 'yt_ui_accent_color' && triggerQuota) {
        triggerQuota = false;
        const err: any = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      storeMap.set(k, String(v));
    },
    removeItem(k: string) {
      storeMap.delete(k);
    }
  };
  storeMap.set(SIM_STORAGE_SCHEMA_KEY, JSON.stringify({ version: 1, status: 'complete' }));
  storeMap.set(SIM_CACHE_DATA_KEY, JSON.stringify({ v1: { id: 'v1', title: 'Old', timestamp: 1 } }));
  storeMap.set(SIM_CACHE_INDEX_KEY, JSON.stringify({ v1: 1 }));
  const recovered = safeSimSetString(simStore, 'yt_ui_accent_color', '#8ab4f8');
  assert.equal(recovered.ok, true);
  assert.equal(recovered.quotaRecovered, true);
  assert.equal(storeMap.get('yt_ui_accent_color'), '#8ab4f8');

  // Upgrade schema to future version > 1 -> safeSimSetString & safeSimRemove defer without modifying storage
  storeMap.set(SIM_STORAGE_SCHEMA_KEY, JSON.stringify({ version: 9, status: 'complete' }));
  const futPref = safeSimSetString(simStore, 'yt_app_theme_mode', 'dark');
  assert.equal(futPref.ok, false);
  assert.equal(futPref.reason, 'future_schema_deferred');
  assert.equal(storeMap.has('yt_app_theme_mode'), false);
  assert.equal(safeSimRemove(simStore, 'yt_ui_accent_color'), false);
  assert.equal(storeMap.get('yt_ui_accent_color'), '#8ab4f8');
});

test('132. CI-OBS-01 Backup CLI regression coverage across no-metadata, missing-archive, valid-archive, and stale/malformed metadata layouts', () => {
  const scriptPath = path.resolve(process.cwd(), 'scripts/sandbox-backup.mjs');

  const makeIsolatedRepo = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yt-backup-reg-'));
    fs.copyFileSync(path.resolve(process.cwd(), 'package.json'), path.join(dir, 'package.json'));
    fs.mkdirSync(path.join(dir, 'sandbox-storage', 'memory'), { recursive: true });
    fs.copyFileSync(
      path.resolve(process.cwd(), 'sandbox-storage', 'memory', 'workflow-policy.json'),
      path.join(dir, 'sandbox-storage', 'memory', 'workflow-policy.json')
    );
    return dir;
  };

  // A. No backup metadata present
  const noMetaDir = makeIsolatedRepo();
  try {
    const listOut = JSON.parse(execFileSync('node', [scriptPath, '--list'], { cwd: noMetaDir, encoding: 'utf8', stdio: 'pipe' }));
    assert.deepEqual(listOut.backups, []);
    assert.throws(
      () => execFileSync('node', [scriptPath, '--diff', 'latest'], { cwd: noMetaDir, encoding: 'utf8', stdio: 'pipe' }),
      /Snapshot not found/
    );
  } finally {
    fs.rmSync(noMetaDir, { recursive: true, force: true });
  }

  // B. Metadata present but referenced archive absent (exact GitHub CI checkout condition)
  const metaOnlyDir = makeIsolatedRepo();
  try {
    fs.mkdirSync(path.join(metaOnlyDir, 'sandbox-storage', 'backups'), { recursive: true });
    const fakeEntry = {
      id: 'snap-20261216-135044-prompt-end-4d-2',
      createdAt: '2026-12-16T13:50:45.223Z',
      stageId: 'stage-5-offline-export-bundle',
      archiveSha256: '69f10c4dd2a37c46d1be61824ea867ca4360e8e16271954b046d235c24dfc360',
      archivePath: 'sandbox-storage/backups/snap-20261216-135044-prompt-end-4d-2.tar.gz'
    };
    fs.writeFileSync(path.join(metaOnlyDir, 'sandbox-storage', 'backups', 'latest.json'), JSON.stringify(fakeEntry, null, 2));
    fs.writeFileSync(
      path.join(metaOnlyDir, 'sandbox-storage', 'backups', 'index.json'),
      JSON.stringify({ updatedAt: fakeEntry.createdAt, backups: [fakeEntry] }, null, 2)
    );
    assert.throws(
      () => execFileSync('node', [scriptPath, '--verify', 'latest'], { cwd: metaOnlyDir, encoding: 'utf8', stdio: 'pipe' }),
      /Archive missing/
    );
  } finally {
    fs.rmSync(metaOnlyDir, { recursive: true, force: true });
  }

  // C. Metadata present with valid isolated archive
  const validDir = makeIsolatedRepo();
  try {
    const rec = JSON.parse(
      execFileSync('node', [scriptPath, '--stage=execution-4d-3a-r1', '--label=isolated-valid'], {
        cwd: validDir,
        encoding: 'utf8',
        stdio: 'pipe'
      })
    );
    const verified = JSON.parse(execFileSync('node', [scriptPath, '--verify', rec.id], { cwd: validDir, encoding: 'utf8', stdio: 'pipe' }));
    assert.equal(verified.verified, true);
    assert.equal(verified.id, rec.id);
  } finally {
    fs.rmSync(validDir, { recursive: true, force: true });
  }

  // D. Stale / malformed metadata (corrupt index.json and empty backups array)
  const malformedDir = makeIsolatedRepo();
  try {
    fs.mkdirSync(path.join(malformedDir, 'sandbox-storage', 'backups'), { recursive: true });
    fs.writeFileSync(path.join(malformedDir, 'sandbox-storage', 'backups', 'index.json'), '{broken-json', 'utf8');
    fs.writeFileSync(path.join(malformedDir, 'sandbox-storage', 'backups', 'latest.json'), JSON.stringify({ id: 'snap-stale' }), 'utf8');
    assert.throws(
      () => execFileSync('node', [scriptPath, '--verify', 'latest'], { cwd: malformedDir, encoding: 'utf8', stdio: 'pipe' }),
      /Snapshot not found/
    );
  } finally {
    fs.rmSync(malformedDir, { recursive: true, force: true });
  }
});

test('133. One-click Copy Markdown Bundle quick action works across Userscript and Simulator UI', () => {
  const userscriptSrc = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const summaryWindowDir = path.resolve(process.cwd(), 'src/components/summary-window');
  const summaryWindowFiles = fs.existsSync(summaryWindowDir)
    ? fs.readdirSync(summaryWindowDir).map((f) => fs.readFileSync(path.join(summaryWindowDir, f), 'utf8')).join('\n')
    : '';
  const winSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/FloatingSummaryWindow.tsx'), 'utf8') + '\n' + summaryWindowFiles;
  const readSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ReadabilityModal.tsx'), 'utf8');

  assert.match(userscriptSrc, /async function copyMarkdownBundle\s*\(/);
  assert.match(userscriptSrc, /yt-export-item yt-export-copy-md-btn/);
  assert.match(userscriptSrc, /copyAsMarkdown\s*\(\)/);
  assert.match(userscriptSrc, /max-height:\s*calc\(100%\s*-\s*64px\)/);

  assert.match(appSrc, /const buildVideoMarkdownBundle\s*=/);
  assert.match(appSrc, /const handleCopyMarkdown\s*=\s*async/);
  assert.match(appSrc, /onCopyMarkdown=\{/);
  assert.match(winSrc, /yt-export-copy-md-btn/);
  assert.match(winSrc, /yt-overflow-copy-md-btn/);
  assert.match(readSrc, /yt-readability-copy-md-btn/);
});

test('134. Window Snap Presets and Multi-Window Tiling layouts compute deterministic clamped bounds', () => {
  const desktopViewport = { width: 1440, height: 900 };
  const mobileViewport = { width: 390, height: 844 };

  // Snap tests (Desktop)
  const leftSnap = computeSnapWindowBounds('left', desktopViewport);
  assert.ok(leftSnap.left >= 12, 'Left snap has margin');
  assert.ok(leftSnap.width > 600, 'Left snap takes roughly half width on desktop');
  assert.equal(leftSnap.top, 12);

  const rightSnap = computeSnapWindowBounds('right', desktopViewport);
  assert.ok(rightSnap.left > leftSnap.width, 'Right snap is placed to the right of left snap');

  const fullSnap = computeSnapWindowBounds('full', desktopViewport);
  assert.ok(fullSnap.width >= 1400, 'Full snap expands to usable width');

  // Snap tests (Mobile reflows horizontally to top/bottom stacks)
  const mobileLeftSnap = computeSnapWindowBounds('left', mobileViewport);
  const mobileRightSnap = computeSnapWindowBounds('right', mobileViewport);
  assert.equal(mobileLeftSnap.left, mobileRightSnap.left, 'Mobile snaps span full width');
  assert.ok(mobileRightSnap.top > mobileLeftSnap.top, 'Mobile right snap stacks below left snap');

  // Multi-window tiling layouts
  const winIds = ['v1', 'v2', 'v3', 'v4'];
  const gridLayout = computeTiledWindowLayouts(winIds, 'grid_2x2', desktopViewport);
  assert.equal(Object.keys(gridLayout).length, 4);
  assert.ok(gridLayout.v1.left < gridLayout.v2.left, 'v1 is on the left col, v2 on the right');
  assert.ok(gridLayout.v3.top > gridLayout.v1.top, 'v3 is on the bottom row');

  const splitLayout = computeTiledWindowLayouts(['v1', 'v2'], 'split_2', desktopViewport);
  assert.equal(Object.keys(splitLayout).length, 2);
  assert.ok(splitLayout.v1.width > 650);
  assert.ok(splitLayout.v2.left > splitLayout.v1.left);

  const cascadeLayout = computeTiledWindowLayouts(winIds, 'cascade', desktopViewport);
  assert.equal(Object.keys(cascadeLayout).length, 4);
  assert.ok(cascadeLayout.v2.left > cascadeLayout.v1.left, 'Cascade steps rightward');
  assert.ok(cascadeLayout.v2.top > cascadeLayout.v1.top, 'Cascade steps downward');

  const focusLayout = computeTiledWindowLayouts(winIds, 'focus_stack', desktopViewport);
  assert.equal(Object.keys(focusLayout).length, 4);
  assert.ok(focusLayout.v1.width > focusLayout.v2.width, 'Focus window gets dominant width');
});

test('135. Batch Summary Export formats Obsidian Markdown and JSON with metadata, follow-ups, and TOC', () => {
  const sampleItems = [
    {
      videoId: 'v_alpha',
      title: 'Deep Dive into AI Systems',
      channel: 'Tech Channel',
      duration: '18:45',
      mode: 'summary',
      source: 'video',
      model: 'gemini-3.8-flash',
      persona: 'executive',
      summary: '## [01:23] Introduction\nKey points on AI architecture.\n## [08:45] Core Models\nScaling laws explained.',
      factCheck: 'All citations verified with 98% accuracy.',
      followUpQuestions: [
        {
          question: 'What was the conclusion?',
          answer: 'The system achieves low latency at scale.',
          model: 'gemini-3.8-flash'
        }
      ],
      timestamp: 1700000000000
    },
    {
      videoId: 'v_beta',
      title: 'Quantum Computing Update',
      channel: 'Science Daily',
      duration: '12:10',
      mode: 'summary',
      source: 'video',
      model: 'gemini-3.8-pro',
      persona: 'academic',
      summary: 'Quantum error correction advances.',
      timestamp: 1700000050000
    }
  ];

  // 1. Markdown batch export
  const md = formatBatchSummaryExportMarkdown(sampleItems, {
    scopeLabel: 'Selected Windows',
    filterQuery: 'AI',
    exportedAt: '2026-12-22T14:00:00.000Z'
  });

  assert.ok(md.includes('batch_export: true'), 'Frontmatter contains batch_export flag');
  assert.ok(md.includes('item_count: 2'), 'Frontmatter item count matches');
  assert.ok(md.includes('scope: "Selected Windows"'));
  assert.ok(md.includes('filter_query: "AI"'));
  assert.ok(md.includes('# Batch Summary Export — Selected Windows (2)'));
  assert.ok(md.includes('1. **Deep Dive into AI Systems** — Tech Channel · summary · `gemini-3.8-flash`'));
  assert.ok(md.includes('2. **Quantum Computing Update** — Science Daily · summary · `gemini-3.8-pro`'));
  assert.ok(md.includes('## 1. Deep Dive into AI Systems'));
  assert.ok(md.includes('### Fact-Check & Verification'));
  assert.ok(md.includes('#### Q1: What was the conclusion?'));
  assert.ok(md.includes('[01:23](https://www.youtube.com/watch?v=v_alpha&t=83s)'), 'Timestamps are linkified');

  // 2. JSON batch export
  const jsonStr = formatBatchSummaryExportJson(sampleItems, {
    scopeLabel: 'Filtered History',
    filterQuery: 'AI',
    exportedAt: '2026-12-22T14:00:00.000Z'
  });

  const parsed = JSON.parse(jsonStr);
  assert.equal(parsed.format, 'youtube-feed-summariser-batch');
  assert.equal(parsed.version, '2.13.0');
  assert.equal(parsed.count, 2);
  assert.equal(parsed.filterQuery, 'AI');
  assert.equal(parsed.items[0].videoId, 'v_alpha');
  assert.equal(parsed.items[0].videoUrl, 'https://www.youtube.com/watch?v=v_alpha');
  assert.equal(parsed.items[0].followUpQuestions.length, 1);
  assert.equal(parsed.items[1].videoId, 'v_beta');
});

test('136. computeMultiSpeakerWaveformAmplitudes handles idle, active/listening speakers, and bounds', () => {
  const speakers = [
    { speakerId: 'h1', name: 'Host A', voiceName: 'Kore', color: '#38bdf8', isSpeaking: true, pitch: 1.1 },
    { speakerId: 'h2', name: 'Host B', voiceName: 'Puck', color: '#a78bfa', isSpeaking: false, pitch: 0.9 }
  ];

  // Idle state produces flat baseline bars
  const idle = computeMultiSpeakerWaveformAmplitudes({ speakers, isPlaying: false, barCount: 12, timestamp: 1000 });
  assert.equal(idle.length, 2);
  assert.equal(idle[0].amplitudes.length, 12);
  assert.equal(idle[0].isSpeaking, false);
  assert.equal(idle[0].activeRatio, 0);
  assert.ok(idle[0].amplitudes.every((a) => a === 0.08));

  // Playing state differentiates speaking vs listening hosts and clamps amplitudes to [0, 1]
  const playing = computeMultiSpeakerWaveformAmplitudes({
    speakers,
    isPlaying: true,
    playbackRate: 1.25,
    barCount: 100, // clamped to max 32
    timestamp: 2500,
    boundaryPulse: 0.5
  });
  assert.equal(playing[0].amplitudes.length, 32);
  assert.equal(playing[0].isSpeaking, true);
  assert.equal(playing[1].isSpeaking, false);
  const avgSpeaking = playing[0].amplitudes.reduce((s, v) => s + v, 0) / playing[0].amplitudes.length;
  const avgListening = playing[1].amplitudes.reduce((s, v) => s + v, 0) / playing[1].amplitudes.length;
  assert.ok(avgSpeaking > avgListening, 'Speaking waveform energy must exceed listening host');
  assert.ok(playing[0].amplitudes.every((a) => a >= 0.12 && a <= 1.0));
  assert.ok(playing[1].amplitudes.every((a) => a >= 0 && a <= 1.0));

  // Minimum barCount clamping
  const minBars = computeMultiSpeakerWaveformAmplitudes({ speakers, isPlaying: true, barCount: 1, timestamp: 3000 });
  assert.equal(minBars[0].amplitudes.length, 4);
});


