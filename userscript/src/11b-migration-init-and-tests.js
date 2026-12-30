  let lastMigrationResult = { status: 'not_run', currentVersion: 0, targetVersion: STORAGE_SCHEMA_VERSION };

  function getStorageMigrationState() {
    const raw = safeGmGet('ytais_storage_schema', null);
    return {
      schema: raw,
      lastResult: Object.assign({}, lastMigrationResult)
    };
  }

  function runStorageMigrationIfNeeded(options = {}) {
    const rawSchema = safeGmGet('ytais_storage_schema', null);
    const evalRes = evaluateStorageMigrationState(rawSchema, STORAGE_SCHEMA_VERSION);
    if (evalRes.action === 'defer_future') {
      lastMigrationResult = {
        status: 'future_version_deferred',
        currentVersion: evalRes.currentVersion,
        targetVersion: evalRes.targetVersion,
        skippedFutureVersion: true,
        deferredAt: Date.now()
      };
      return Object.assign({}, lastMigrationResult);
    }
    if (evalRes.action === 'noop_current' && !options.force) {
      lastMigrationResult = {
        status: 'noop_current',
        currentVersion: STORAGE_SCHEMA_VERSION,
        targetVersion: STORAGE_SCHEMA_VERSION,
        skippedFutureVersion: false
      };
      return Object.assign({}, lastMigrationResult);
    }

    const now = Date.now();
    const startedAt = normalizeTimestampValue(rawSchema?.startedAt, now);
    safeGmSet('ytais_storage_schema', {
      version: evalRes.currentVersion,
      status: 'in_progress',
      stage: evalRes.action === 'recover_interrupted' ? 'recovering' : 'migrating',
      startedAt,
      targetVersion: STORAGE_SCHEMA_VERSION,
      migratedNamespaces: [],
      skippedFutureVersion: false,
      lastError: ''
    }, { retryWithEviction: false });

    try {
      const allKeys = Array.isArray(options.allStorageKeys) ? options.allStorageKeys : safeGmList();

      // 1. Reconcile summary/transcript cache_index & cache_meta
      const cacheRec = reconcileCacheIndex({ allStorageKeys: allKeys });

      // 2. Reconcile podcast pod_index & pod_meta conservatively without rewriting user turns
      const podRec = reconcilePodcastIndex({ allStorageKeys: allKeys });

      // 3. Reconcile ai_made_index (bounded at MAX_AI_MADE_CACHE = 500)
      const prevAiIdx = normalizeIndexMap(safeGmGet('ai_made_index', {}));
      const nextAiIdx = {};
      for (const [vid, ts] of Object.entries(prevAiIdx)) {
        if (safeGmGet('ai_made:' + vid, null) === true) {
          nextAiIdx[vid] = ts > 0 ? ts : now;
        }
      }
      for (const k of allKeys) {
        if (!k.startsWith('ai_made:')) continue;
        const vid = k.slice(8);
        if (vid && !(vid in nextAiIdx) && safeGmGet(k, null) === true) {
          nextAiIdx[vid] = now;
        }
      }
      const aiEv = planBoundedEviction({ index: nextAiIdx, maxEntries: MAX_AI_MADE_CACHE });
      for (const oldId of aiEv.evicted) {
        aiMadeMemoryCache.delete(oldId);
        safeGmDelete('ai_made:' + oldId);
      }
      safeGmSet('ai_made_index', aiEv.kept, { retryWithEviction: false });

      // 4. Prune models_cache
      modelsCache = normalizeAndPruneModelsCache();

      // 5. Reconcile chat_index cleanly without dropping Class A chat:* payloads
      const prevChatIdx = getChatIndex();
      const nextChatIdx = {};
      for (const [vid, ts] of Object.entries(prevChatIdx)) {
        const rawChat = safeGmGet('chat:' + vid, null);
        if (Array.isArray(rawChat) && rawChat.length > 0) {
          nextChatIdx[vid] = ts > 0 ? ts : now;
        }
      }
      for (const k of allKeys) {
        if (!k.startsWith('chat:')) continue;
        const vid = k.slice(5);
        if (vid && !(vid in nextChatIdx)) {
          const rawChat = safeGmGet(k, null);
          if (Array.isArray(rawChat) && rawChat.length > 0) {
            nextChatIdx[vid] = now;
          }
        }
      }
      safeGmSet('chat_index', nextChatIdx, { retryWithEviction: false });

      // 6. Clean stale orphaned non-busy win:<id> entries (> 7 days idle)
      let staleWindowsCleaned = 0;
      for (const k of allKeys) {
        if (!k.startsWith('win:')) continue;
        const vid = k.slice(4);
        if (!vid || activeWindows.has(vid)) continue;
        const meta = safeGmGet(k, null);
        if (!isActiveWindowRecordForProtection(meta, now, STALE_WINDOW_TTL_MS)) {
          safeGmDelete(k);
          staleWindowsCleaned++;
        }
      }

      const migratedNamespaces = ['cache_index', 'cache_meta', 'pod_index', 'pod_meta', 'ai_made_index', 'models_cache', 'chat_index'];
      const repairedCount =
        (cacheRec.adopted?.length || 0) +
        (cacheRec.pruned?.length || 0) +
        (cacheRec.evicted?.length || 0) +
        (podRec.evicted?.length || 0) +
        (aiEv.evicted?.length || 0) +
        staleWindowsCleaned;

      const finalSchema = {
        version: STORAGE_SCHEMA_VERSION,
        status: 'complete',
        startedAt,
        completedAt: Date.now(),
        migratedNamespaces,
        repairedCount,
        staleWindowsCleaned,
        recoveredFromInterruption: evalRes.action === 'recover_interrupted',
        skippedFutureVersion: false,
        lastError: ''
      };
      safeGmSet('ytais_storage_schema', finalSchema, { retryWithEviction: false });
      lastMigrationResult = Object.assign({}, finalSchema);
      return Object.assign({}, lastMigrationResult);
    } catch (err) {
      const safeErr = redactSensitiveLogText(err?.message || err || 'Migration failed');
      safeGmSet('ytais_storage_schema', {
        version: evalRes.currentVersion,
        status: 'in_progress',
        startedAt,
        migratedNamespaces: [],
        skippedFutureVersion: false,
        lastError: safeErr
      }, { retryWithEviction: false });
      debugWarn('[YTAIS] Storage migration failed safely:', safeErr);
      lastMigrationResult = {
        status: 'failed',
        currentVersion: evalRes.currentVersion,
        targetVersion: STORAGE_SCHEMA_VERSION,
        lastError: safeErr
      };
      return Object.assign({}, lastMigrationResult);
    }
  }

  // --- INITIALIZATION ---
  setupKeyboardListeners();
  setupCrossTabSync();
  registerMenuCommands();

  function onDomReady() {
    ensureFeedStylesInjected();
    ensureHostAndShadow();
    setupFullscreenListeners();
    ensureTopbarLauncher();
    initMenuIntegration();
    observeFeedCards();

    const initialKeys = safeGmList();
    runStorageMigrationIfNeeded({ allStorageKeys: initialKeys });

    // Restore existing active windows from storage (skip cache_index touch writes during page load)
    const nowInit = Date.now();
    const winKeys = initialKeys.filter((k) => k.startsWith('win:'));
    if (winKeys.length > 0) {
      const metas = [];
      for (const k of winKeys) {
        const meta = safeGmGet(k, null);
        if (meta && isActiveWindowRecordForProtection(meta, nowInit, STALE_WINDOW_TTL_MS)) {
          metas.push(meta);
        }
      }
      metas.sort((a, b) => (a.created || 0) - (b.created || 0));

      for (const meta of metas) {
        if (meta.videoId && !activeWindows.has(meta.videoId)) {
          const win = new SummaryWindow(meta.videoId, meta.title, Object.assign({}, meta, { isOpen: false }));
          const cached = readCache(meta.videoId, win.mode, win.source, true, win.getSummaryPersona());
          if (cached) win.loadFromCache(cached);
          win.renderDockTab();
        }
      }
    }

    // Defer background model availability check until page load settles & browser is idle
    const runDeferredModelCheck = () => {
      scheduleIdleWork(() => {
        const keys = getStoredKeys();
        for (const k of keys) {
          checkModelsForKey(k, false);
        }
      }, 2000);
    };
    if (document.readyState === 'complete') {
      setTimeout(runDeferredModelCheck, 600);
    } else {
      window.addEventListener('load', () => setTimeout(runDeferredModelCheck, 600), { once: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onDomReady, { once: true });
  } else {
    onDomReady();
  }

  window.addEventListener('pagehide', () => {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  });

  // Expose internal test harness strictly when bound via isolated test harness capability.
  if (hasGenuineHarnessBinding) {
    window.__yt_summariser_test = {
      openForVideo,
      activeWindows,
      getActiveWindows: () => activeWindows,
    getOpenWindows,
    getTopZIndex: () => topWindowZIndex,
    CONFIG,
    SummaryWindow,
    readCache,
    writeCache,
    extractVideoIdFromCacheKey,
    cleanTextForSpeech,
    formatMathSymbolsInText,
    parseTranscriptCues,
    findActiveCueByCharIndex,
    findActiveCueByTime,
    findTranscriptCueIndexForSeconds,
    formatSecondsToTimestamp,
    openHistoryDialog,
    getAllCachedSummaries,
    deleteCachedVideo,
    updateDockHistoryTab,
    isPageInFullscreen,
    syncFullscreenDockVisibility,
    attachFullscreenDomObservers,
    getHistoryTabVisibility,
    setHistoryTabVisibility,
    shouldShowHistoryTab,
    getResponseRating,
    setResponseRating,
    getResponseRatings,
    clampWindowBounds,
    computeDefaultWindowBounds,
    classifyWindowSizeTier,
    getAdaptiveWindowFlags,
    formatAsExportText,
    downloadAsTxt,
    formatSummaryExportMarkdown,
    formatAsExportMarkdown,
    downloadAsMarkdown,
    parseVideoChaptersFromDescription,
    extractSummaryChapters,
    buildLongVideoTranscriptChunks,
    buildChunkMapPrompt,
    buildChunkReducePrompt,
    exportAsPdf,
    formatAsExportJson,
    downloadAsJson,
    parseCleanEditorialBlocks,
    stripInlineMarkdown,
    getLastTtsRate,
    setLastTtsRate,
    clampPitch,
    createBoundedMap,
    computeWaveformAmplitudes,
    getLastTtsPitch,
    setLastTtsPitch,
    getLastReadabilityTheme,
    setLastReadabilityTheme,
    detectYouTubeTheme,
    getLastSyncYouTubeTheme,
    setLastSyncYouTubeTheme,
    getAltTitlesEnabled,
    setAltTitlesEnabled,
    normalizeChannelRuleKey,
    normalizeChannelTitleRules,
    getChannelTitleRules,
    setChannelTitleRule,
    resolveAutoTitleDecision,
    SUMMARY_PERSONA_PRESETS,
    normalizeSummaryPersona,
    getDefaultSummaryPersona,
    setDefaultSummaryPersona,
    resolveSummaryPersonaInstruction,
    resolveSummaryPersonaPromptSuffix,
    BUILTIN_PROMPT_TEMPLATES,
    MAX_CUSTOM_PROMPT_TEMPLATES,
    normalizePromptTemplateId,
    normalizePromptTemplate,
    normalizeCustomPromptTemplates,
    getAllPromptTemplates,
    upsertCustomPromptTemplate,
    deleteCustomPromptTemplate,
    resolveActivePromptTemplate,
    resolvePromptTemplateSuffix,
    getCustomPromptTemplates,
    setCustomPromptTemplates,
    getActivePromptTemplateId,
    setActivePromptTemplateId,
    isMusicVideo,
    generateAlternativeTitle,
    getTranscriptText,
    fetchTranscriptRouteB,
    silenceWatchDocumentMedia,
    getDeArrowTitleContainer,
    getDeArrowDomElements,
    inspectCardDeArrowDom,
    inspectScopeDeArrowDom,
    isDeArrowPresent,
    syncDeArrowState,
    syncWatchPageTitle,
    toggleWatchPageTitle,
    regenerateWatchPageTitle,
    cleanDeArrowEmojis,
    cleanDeArrowUnformattedTitle,
    cleanDeArrowPunctuation,
    formatDeArrowTitle,
    classifyDeArrowDomState,
    isRelevantMutationSignal,
    processFeedCard,
    toggleCardTitle,
    regenerateCardTitle,
    getCachedAltTitle,
    setCachedAltTitle,
    deleteCachedAltTitle,
    getDraftFollowUp,
    setDraftFollowUp,
    clearDraftFollowUp,
    refreshAllFeedCardTitles,
    revertCardToNonAiTitle,
    observeFeedCards,
    getCardVideoId,
    getCardTitleElement,
    getAltTitleIndex,
    touchCacheIndex,
    isFeedMutationRelevant,
    getFeedScanCount: () => feedScanCount,
    resetFeedScanCount: () => {
      feedScanCount = 0;
    },
    getModelCooldowns: () => Object.fromEntries(modelCooldowns.entries()),
    clearModelCooldowns: () => modelCooldowns.clear(),
    computeDecorrelatedJitterDelay,
    applyKeyboardWindowAdjustment,
    showGlobalToast,
    announceLive,
    getMaximizedWindow: () => maximizedWindow,
    normalizePodcastHostCount,
    buildDefaultPodcastHosts,
    buildPodcastScriptPrompt,
    buildPodcastInteractionPrompt,
    parsePodcastScriptResponse,
    buildDeterministicPodcastEpisode,
    buildDeterministicPodcastInteractionResponse,
    splicePodcastInteractionTurns,
    buildGeminiMultiSpeakerTtsBody,
    readPodcastEpisode,
    writePodcastEpisode,
    countUniqueCachedVideoIds,
    shouldDeferBackgroundAltTitleFetch,
    isPageLoadSettled: () => pageLoadSettled,
    decodeBasicEntities,
    extractCaptionTracksFromHtml,
    parseJson3TranscriptEvents,
    parseXmlTranscriptEvents,
    extractDescriptiveTitleFromTranscript,
    dedupeAdjacentTitleDuplicate,
    shouldTriggerFeedCardMenuPoll,
    buildAltTitleModelCandidates,
    isMeaningfulDescriptionForTitle,
    extractWatchMetadataFromPlayerData,
    extractWatchMetadataFromHtml,
    extractGeminiNonThoughtText,
    getCardChannelName,
    normalizeAppThemeMode,
    resolveEffectiveAppTheme,
    getAppThemeMode,
    setAppThemeMode,
    getEffectiveAppTheme,
    applyShadowAppTheme,
    openKeyManagerDialog,
    openSettingsDialog,
    openQuickMenuWindow,
    ensureTopbarLauncher,
    SPONSOR_OR_PROMO_REGEX,
    isSponsorOrPromoLine,
    stripSponsorAndPromoFromText,
    DEFAULT_UI_FORMATTING_PREFS,
    DEFAULT_GENERATED_TEXT_PREFS,
    normalizeUiFormattingPrefs,
    normalizeGeneratedTextPrefs,
    resolveFormattingCssVars,
    getUiFormattingPrefs,
    setUiFormattingPrefs,
    getGeneratedTextPrefs,
    setGeneratedTextPrefs,
    resetFormattingPrefs,
    buildFollowUpModelCandidates,
    MAX_FOLLOWUP_DRAFT_CHARS,
    resolveFollowUpModelBudgetTokens,
    estimateFollowUpPromptTokens,
    computeFollowUpUsageMetrics,
    findFollowUpThreadMatches,
    stepFollowUpMatchIndex,
    resolveFollowUpSearchSummary,
    normalizeAltTitleMode,
    getAltTitleMode,
    setAltTitleMode,
    normalizeHistoryPageScope,
    extractYouTubePathAndSearch,
    isYouTubeVideoPage,
    isYouTubeHomeFeedPage,
    getShowHistoryBottomTab,
    setShowHistoryBottomTab,
    getHistoryPageScope,
    setHistoryPageScope,
    getLastSettingsBounds,
    setLastSettingsBounds,
    getOutputLanguage,
    setOutputLanguage,
    getAutoStart,
    setAutoStart,
    getLastModel,
    setLastModel,
    getLastSource,
    setLastSource,
    getGlobalOpts,
    saveGlobalOpts,
    getCustomModels,
    addCustomModel,
    removeCustomModel,
    getDefaultPodcastHostCount,
    setDefaultPodcastHostCount,
    getPodcastDefaultRate,
    setPodcastDefaultRate,
    normalizePodcastSynthesisMode,
    getPodcastSynthesisMode,
    setPodcastSynthesisMode,
    getDefaultPodcastHostsConfig,
    setDefaultPodcastHostsConfig,
    normalizeVoiceInputEngine,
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
    stopOtherWindowsTts,
    stopOtherWindowsPodcasts,
    enforceExclusiveWindowMediaStart,
    podcastTurnAudioInFlight,
    getVoiceInputEngine,
    setVoiceInputEngine,
    getFollowAlongLock,
    setFollowAlongLock,
    clearAltTitlesCache,
    resetAllSettings,
    getLastTtsVolume,
    setLastTtsVolume,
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
    PASTEL_ACCENT_PRESETS,
    ACCENT_CSS_VAR_KEYS,
    normalizeContinueAudioOnMinimize,
    shouldStopPlaybackOnMinimize,
    getContinueAudioOnMinimize,
    setContinueAudioOnMinimize,
    normalizeAccentColorHex,
    colorWheelPointToHex,
    hexToColorWheelPoint,
    resolveMaterialAccentPalette,
    resolveAccentCssVars,
    getUiAccentColor,
    setUiAccentColor,
    applyAiMadePrefix,
    sanitizeGeneratedAltTitle,
    sampleTranscriptForOverview,
    isWatchHtmlTaggedAiGenerated,
    hasAiMadeBadgeInRoot,
    isVideoTaggedAiGenerated,
    setVideoAiMadeTag,
    syncWatchPageAiMadeBadge,
    getCardThumbnailContainer,
    syncCardAiSyntheticThumbLabel,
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
    formatStarredFollowUpImportSummary,
    readFollowUpBranches,
    saveFollowUpBranches,
    buildTranslatePrompt,
    buildTranslatedTranscriptPrompt,
    buildLiveTranslateSetupPayload,
    buildLiveFollowUpSetupPayload,
    buildDecisionRequestBody,
    parseDecisionChoice,
    readFollowUpChatHistory,
    saveFollowUpChatHistory,
    getTranscribeModel,
    setTranscribeModel,
    getTranslatedTranscriptEnabled,
    setTranslatedTranscriptEnabled,
    getTranslateTargetLang,
    setTranslateTargetLang,
    getTranslateModel,
    setTranslateModel,
    getSelectedTtsModel,
    setSelectedTtsModel,
    getCustomVoiceProfiles,
    setCustomVoiceProfiles,
    getLiveFollowUpModel,
    setLiveFollowUpModel,
    getDecisionCoordinatorEnabled,
    setDecisionCoordinatorEnabled,
    isDecisionCoordinatorAvailable,
    classifyDecisionCoordinatorError,
    invalidateFallbackDecisionCaches,
    resetDecisionCoordinatorSession,
    getDecisionCoordinatorSessionStatus,
    coordinateWithDecisionModel,
    translateTextWithGemini,
    generateAiSpeech,
    generatePodcastTurnAudio,
    SETTINGS_EXPORT_FORMAT,
    SETTINGS_EXPORT_VERSION,
    normalizeExportedApiKeys,
    buildSettingsExportPayload,
    parseSettingsImportPayload,
    mergeImportedApiKeys,
    buildUserscriptSettingsSnapshot,
    exportUserscriptSettings,
    importUserscriptSettings,
    FOLLOWUP_BACKUP_FORMAT,
    FOLLOWUP_BACKUP_VERSION,
    buildFollowUpHistoryBackupPayload,
    parseFollowUpHistoryBackupJson,
    exportAllFollowUpChatHistoryBackup,
    importFollowUpChatHistoryBackup,
    DEARROW_COMPARISON_CHOICES,
    normalizeTitleForComparison,
    isDeArrowTitleSameAsOriginal,
    buildDeArrowComparisonDecisionBody,
    parseDeArrowComparisonChoice,
    compareDeArrowWithDecisionModel,
    dearrowDecisionCache,
    dearrowDecisionInflight,
    NO_BEST_FRAME_CHOICE,
    parseYouTubeHeatmapFromHtmlOrData,
    findMostReplayedHeatmapTimestamp,
    extractCandidateVideoFrames,
    buildBestFrameDecisionBody,
    parseBestFrameDecisionChoice,
    resolveRepresentativeVideoFrame,
    fetchVideoStoryboardAndHeatmap,
    fetchVideoHeatmapMarkers,
    invalidateFrameSelectionCacheForVideo,
    selectBestThumbnailFrame,
    applyAiThumbnailToCard,
    restoreOriginalThumbnailOnCard,
    applyPairedAiThumbnailForCard,
    applyAiThumbnailToWatchPage,
    restoreOriginalThumbnailOnWatchPage,
    applyPairedAiThumbnailForWatchPage,
    watchMetadataCache,
    heatmapCache,
    frameSelectionCache,
    frameSelectionInflight,
    altTitleInFlight,
    altTitleFailureReasons,
    AskSemaphore,
    askLimiter,
    altTitleLimiter,
    produce,
    runPolicy,
    generateAiImages,
    generateAlternativeTitle,
    setCachedAltTitle,
    getCachedAltTitle,
    deleteCachedAltTitle,
    callGeminiRaw,
    callGeminiWithDrops,
    callDecisionsRaw,
    callInteractionsRaw,
    checkModelsForKey,
    fetchWithTimeout,
    fetchTranscriptRouteA,
    fetchTranscriptRouteB,
    getTranscriptText,
    delayWithAbort,
    runYouTubeAsk,
    coordinateVisualsForSummary,
    SummaryWindow,
    applyAiTitleToWatchPage,
    revertWatchPageToNonAiTitle,
    regenerateWatchPageTitle,
    syncWatchPageTitle,
    applyAiTitleToCard,
    revertCardToNonAiTitle,
    regenerateCardTitle,
    resetRecycledFeedCardState,
    exportAsPdf,
    copyMarkdownBundle,
    downloadStarredTurnsMarkdown,
    downloadStarredTurnsJson,
    activeWindows,
    isAbortError,
    createAbortError,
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
    openImageLightbox,
    closeImageLightbox,
    showShadowConfirmDialog,
    closeActiveConfirmDialog,
    renderMarkdownToDom,
    domToMarkdown,
      TEST_BOOTSTRAP_CONFIG_ALLOWLIST,
      resolveTestBootstrapConfig,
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
      getConnectedOverlayStackEntries,
      isDebugLoggingEnabled,
      debugWarn,
      STORAGE_SCHEMA_VERSION,
      CACHE_MAX_BYTES,
      MAX_CACHE_ENTRY_BYTES,
      MAX_PODCAST_CACHE,
      PODCAST_MAX_BYTES,
      MAX_PODCAST_ENTRY_BYTES,
      MAX_AI_MADE_CACHE,
      MAX_MODELS_CACHE_KEYS,
      STALE_WINDOW_TTL_MS,
      MODELS_CACHE_PRUNE_TTL_MS,
      MANAGED_SUMMARY_CACHE_PREFIXES,
      classifyStorageNamespace,
      estimateSerializedBytes,
      normalizeTimestampValue,
      normalizeIndexMap,
      hasPodcastUserInteractions,
      classifyPodcastRetention,
      normalizeLegacyPodcastEpisode,
      isActiveWindowRecordForProtection,
      compactOversizedCacheEntry,
      planBoundedEviction,
      extractVideoIdFromManagedCacheKey,
      isValidManagedCachePayload,
      reconcileCacheIndexSnapshot,
      planCacheClear,
      pruneModelsCacheMap,
      evaluateStorageMigrationState,
      clearAllCache,
      reconcileCacheIndex,
      reconcilePodcastIndex,
      getCacheIndex,
      getCacheMeta,
      getCacheInvalidationEpoch,
      getVideoInvalidatedEpoch,
      captureCacheAsyncToken,
      isCacheWriteSuppressed,
      getPodcastIndex,
      getPodMeta,
      getAiMadeIndex,
      getChatIndex,
      getCachedSummariesCount,
      runStorageMigrationIfNeeded,
      getStorageMigrationState,
      isStorageQuotaError,
      safeGmGet,
      safeGmSet,
      safeGmDelete,
      saveStoredKeys,
      saveGlobalOpts,
      setLastModel,
      setChannelTitleRule,
      HISTORY_FILTER_TAGS,
      HISTORY_SORT_OPTIONS,
      normalizeHistorySortOrder,
      normalizeHistoryModeValue,
      normalizeHistoryFilterTags,
      extractHistoryItemTags,
      computeHistoryFacetCounts,
      hasActiveHistoryFilters,
      filterHistoryItems,
      stepHistorySelectionIndex,
      resolveHistoryKeyboardNavAction,
      MAX_PINNED_HISTORY_IDS,
      normalizePinnedHistoryIds,
      togglePinnedHistoryId,
      sortHistoryEntriesWithPins,
      resolveHistoryBulkTargets,
      getPinnedHistoryIds,
      setPinnedHistoryIds,
      togglePinnedHistoryVideoId,
      formatBatchSummaryExportMarkdown,
      formatBatchSummaryExportJson,
      historyItemsToBatchInputs,
      exportHistoryBatch,
      resolveActiveChapterIndex,
      stepChapterIndex,
      computeChapterScrubberSegments,
      normalizeChapterJumpLabel,
      normalizePodcastWaveformPreset,
      getPodcastWaveformPreset,
      setPodcastWaveformPreset,
      computeMultiSpeakerWaveformAmplitudes,
      renderMultiSpeakerWaveformPresetCanvas,
      PODCAST_WAVEFORM_PRESETS,
      PODCAST_WAVEFORM_PRESET_LIST,
      PODCAST_HOST_ROLE_PRESETS,
      PODCAST_VOICE_PITCH_PRESETS,
      nearestPodcastVoicePitchPreset,
      filterPodcastEpisodeTurns,
      buildPodcastExportFilename,
      formatPodcastEpisodeMarkdown,
      formatPodcastEpisodeJson,
      COMMAND_PALETTE_CATEGORY_LABELS,
      COMMAND_PALETTE_MAX_RECENT,
      COMMAND_PALETTE_MAX_PINNED,
      DEFAULT_KEYBOARD_SHORTCUTS,
      DEFAULT_COMMAND_PALETTE_ITEMS,
      filterCommandPaletteItems,
      resolveCommandPaletteShortcut,
      groupKeyboardShortcutsByScope,
      normalizeCommandPalettePrefs,
      recordRecentCommandAction,
      togglePinnedCommandAction,
      buildCommandPaletteSections,
      PROMPT_TEMPLATE_COMMAND_PREFIX,
      PROMPT_TEMPLATES_BACKUP_SCHEMA,
      exportCustomPromptTemplatesBackup,
      parseCustomPromptTemplatesImport,
      buildPromptTemplateCommandItems,
      parsePromptTemplateCommandId,
      buildCommandPaletteItemsWithTemplates,
      SETTINGS_CATEGORY_SEARCH_KEYWORDS,
      tokenizeSettingsSearch,
      matchesSettingsSearch,
      evaluateSettingsSectionSearch,
      formatSettingsSearchSummary,
      openCommandPaletteDialog,
      openKeyboardShortcutsDialog,
      hasGenuineHarnessBinding: () => hasGenuineHarnessBinding,
      appliedTestConfig: Object.freeze({
        appliedKeys: Object.freeze([...appliedTestBootstrap.appliedKeys]),
        rejectedKeys: Object.freeze([...appliedTestBootstrap.rejectedKeys]),
        overrides: Object.freeze({ ...appliedTestBootstrap.overrides })
      })
    };
  }
})();
