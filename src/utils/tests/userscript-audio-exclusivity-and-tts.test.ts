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
