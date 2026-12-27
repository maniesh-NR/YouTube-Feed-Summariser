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
import { loadUserscriptVmHarness, wrapAuthorizedUserscriptSource } from './vm-harness';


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
