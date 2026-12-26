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
