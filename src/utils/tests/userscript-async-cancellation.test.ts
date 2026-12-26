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
  let abortScheduled = false;
  let jobRef: any = null;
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
          if (!abortScheduled && jobRef) {
            abortScheduled = true;
            // Abort deterministically once runPolicy enters the 2500ms retry backoff after the 503
            setTimeout(() => jobRef.abort(), 25);
          }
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
  jobRef = job;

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

  // 4) Simulator src/App.tsx + src/hooks/useSimExports.ts handleExportPdf parity check
  const appPath = path.resolve(process.cwd(), 'src/App.tsx');
  const exportHookPath = path.resolve(process.cwd(), 'src/hooks/useSimExports.ts');
  const appSrc = fs.readFileSync(appPath, 'utf8');
  const exportHookSrc = fs.readFileSync(exportHookPath, 'utf8');
  assert.match(appSrc, /useSimExports\(/);
  assert.match(exportHookSrc, /const handleExportPdf =/);
  assert.match(exportHookSrc, /contentWin\.addEventListener\('afterprint', cleanupIframe, \{ once: true \}\)/);
  assert.match(exportHookSrc, /setTimeout\(cleanupIframe, 60000\)/);
  assert.equal(/\bdoc\.(?:open|write|writeln|close)\s*\(/.test(appSrc + '\n' + exportHookSrc), false);
});
