  function getVoiceInputEngine() {
    return normalizeVoiceInputEngine(GM_getValue('voice_input_engine', 'browser'));
  }

  function setVoiceInputEngine(engine) {
    const norm = normalizeVoiceInputEngine(engine);
    safeGmSet('voice_input_engine', norm, { retryWithEviction: false });
    if (typeof activeWindows !== 'undefined' && activeWindows) {
      for (const win of activeWindows.values()) {
        if (!win || win.closed) continue;
        if (norm === 'gemini') {
          try { win.stopVoiceRecognition?.(); } catch (_) {}
          try { win.stopPodcastVoiceRecognition?.(); } catch (_) {}
        }
        try { win.syncVoiceInputControls?.(); } catch (_) {}
      }
    }
    return norm;
  }

  function getFollowAlongLock() {
    return GM_getValue('yt_follow_along', true) !== false;
  }

  function setFollowAlongLock(val) {
    const enabled = Boolean(val);
    safeGmSet('yt_follow_along', enabled, { retryWithEviction: false });
    for (const win of getOpenWindows()) {
      win.followAlong = enabled;
      if (win.transcriptFollowBtn) {
        win.transcriptFollowBtn.classList.toggle('active', enabled);
        win.transcriptFollowBtn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
      }
    }
    return enabled;
  }

  function getContinueAudioOnMinimize() {
    return normalizeContinueAudioOnMinimize(GM_getValue('continue_audio_on_minimize', true));
  }

  function setContinueAudioOnMinimize(val) {
    const enabled = normalizeContinueAudioOnMinimize(val);
    safeGmSet('continue_audio_on_minimize', enabled, { retryWithEviction: false });
    if (!enabled && typeof activeWindows !== 'undefined' && activeWindows) {
      for (const win of activeWindows.values()) {
        if (win && !win.closed && !win.isOpen) {
          if (win.ttsState && win.ttsState !== 'idle') win.stopTts();
          if (win.podcastStatus && win.podcastStatus !== 'idle') win.stopPodcastPlayback();
        }
      }
    }
    if (shadowRoot) {
      shadowRoot.querySelectorAll('.yt-continue-audio-minimize-checkbox').forEach((cb) => {
        cb.checked = enabled;
      });
    }
    return enabled;
  }

  function clearAltTitlesCache() {
    const all = safeGmList();
    let cleared = 0;
    for (const k of all) {
      if (k.startsWith('alt_title:')) {
        if (safeGmDelete(k)) cleared++;
      }
    }
    safeGmSet('alt_title_index', {}, { retryWithEviction: false });
    altTitlesMemoryCache.clear();
    aiMadeMemoryCache.clear();
    for (const card of document.querySelectorAll('[data-ytais-processed="true"]')) {
      delete card._aiTitle;
    }
    if (typeof refreshAllFeedCardTitles === 'function') {
      refreshAllFeedCardTitles();
    }
    return cleared;
  }

  function resetAllSettings() {
    saveGlobalOpts({ ...DEFAULT_OPTS });
    setAutoStart(false);
    setLastModel(CONFIG.defaultModel);
    setLastSource('video');
    setAppThemeMode('dark');
    setUiAccentColor('');
    resetFormattingPrefs();
    setLastReadabilityTheme(CONFIG.defaultReadabilityTheme || 'system');
    setLastSyncYouTubeTheme(true);
    setAltTitleMode('on');
    safeGmSet('channel_title_rules', {}, { retryWithEviction: false });
    setDefaultSummaryPersona('executive');
    setDefaultPodcastHostCount(CONFIG.podcastDefaultHostCount || 2);
    setPodcastDefaultRate(1.0);
    setPodcastSynthesisMode('gemini_tts');
    setContinueAudioOnMinimize(true);
    safeGmDelete('podcast_default_hosts');
    setVoiceInputEngine('browser');
    setTranscribeModel(CONFIG.transcribeModel);
    setTranslatedTranscriptEnabled(false);
    setTranslateTargetLang('Spanish');
    setTranslateModel(CONFIG.translateModel);
    setSelectedTtsModel(CONFIG.ttsModel);
    safeGmDelete('custom_voice_profiles');
    setLiveFollowUpModel(CONFIG.liveModel);
    setDecisionCoordinatorEnabled(true);
    resetDecisionCoordinatorSession();
    setFollowAlongLock(true);
    setLastTtsVoice(CONFIG.defaultTtsVoice || 'ai:Kore');
    setLastTtsRate(1.0);
    setLastTtsPitch(CONFIG.defaultTtsPitch || 1.0);
    setLastTtsVolume(1.0);
    setShowHistoryBottomTab(true);
    setHistoryPageScope('all_pages');
    setHistoryTabVisibility('always');
    setOutputLanguage('English');
    if (typeof refreshAllFeedCardTitles === 'function') {
      refreshAllFeedCardTitles();
    }
    updateDockHistoryTab();
  }

  function buildUserscriptSettingsSnapshot() {
    const opts = getGlobalOpts();
    return {
      appThemeMode: getAppThemeMode(),
      uiAccentColor: getUiAccentColor(),
      uiFormatting: getUiFormattingPrefs(),
      genFormatting: getGeneratedTextPrefs(),
      defaultReadabilityTheme: getLastReadabilityTheme(),
      syncYouTubeTheme: getLastSyncYouTubeTheme(),
      defaultSummaryModel: getLastModel(),
      defaultSummarySource: getLastSource(),
      summaryPersona: getDefaultSummaryPersona(),
      outputLanguage: getOutputLanguage(),
      autoStartSummary: getAutoStart(),
      decisionCoordinatorEnabled: getDecisionCoordinatorEnabled(),
      translateModel: getTranslateModel(),
      translateTargetLang: getTranslateTargetLang(),
      liveFollowUpModel: getLiveFollowUpModel(),
      summaryDefaults: {
        transcriptMode: opts.transcriptMode === 'deep' ? 'deep' : 'fast',
        fc: opts.fc !== false,
        autoFactCheck: opts.autoFactCheck !== false,
        src: opts.src !== false,
        img: opts.img !== false,
        gen: Boolean(opts.gen),
        gsearch: Boolean(opts.gsearch),
        gmaps: Boolean(opts.gmaps),
        code: Boolean(opts.code),
        fallback: opts.fallback !== false,
        txFallback: opts.txFallback !== false,
        think: opts.think || '',
        mres: opts.mres || '',
        retries: typeof opts.retries === 'number' ? opts.retries : 2,
        factModel: opts.factModel || '',
        imgModel: opts.imgModel || FREE_IMAGE_MODELS[0],
        imgAspect: opts.imgAspect || ''
      },
      altTitleMode: getAltTitleMode(),
      channelTitleRules: getChannelTitleRules(),
      defaultPodcastHostCount: getDefaultPodcastHostCount(),
      defaultPodcastHosts: getDefaultPodcastHostsConfig(),
      podcastSynthesisMode: getPodcastSynthesisMode(),
      defaultPodcastRate: getPodcastDefaultRate(),
      continueAudioOnMinimize: getContinueAudioOnMinimize(),
      followAlong: getFollowAlongLock(),
      defaultSkipSilence: opts.skipSilence !== false,
      voiceInputEngine: getVoiceInputEngine(),
      transcribeModel: getTranscribeModel(),
      translatedTranscriptEnabled: getTranslatedTranscriptEnabled(),
      selectedTtsModel: getSelectedTtsModel(),
      defaultTtsVoice: getLastTtsVoice(),
      defaultTtsRate: getLastTtsRate(),
      defaultTtsPitch: getLastTtsPitch(),
      defaultTtsVolume: getLastTtsVolume(),
      customVoiceProfiles: getCustomVoiceProfiles(),
      showHistoryBottomTab: getShowHistoryBottomTab(),
      historyPageScope: getHistoryPageScope(),
      historyTabVisibility: getHistoryTabVisibility(),
      customModels: getCustomModels(),
      apiKeys: getStoredKeys(),
      lastKeyId: getLastKeyId()
    };
  }

  function exportUserscriptSettings(options = {}) {
    const includeApiKeys = Boolean(options.includeApiKeys);
    return buildSettingsExportPayload(buildUserscriptSettingsSnapshot(), {
      includeApiKeys,
      appVersion: '2.13.0'
    });
  }

  function importUserscriptSettings(rawInput) {
    const parsed = parseSettingsImportPayload(rawInput);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    const s = parsed.settings;

    if (s.customModels !== undefined) {
      safeGmSet('customModels', s.customModels, { retryWithEviction: false });
    }
    if (s.appThemeMode !== undefined) setAppThemeMode(s.appThemeMode);
    if (s.uiAccentColor !== undefined) setUiAccentColor(s.uiAccentColor);
    if (s.uiFormatting !== undefined) setUiFormattingPrefs(s.uiFormatting);
    if (s.genFormatting !== undefined) setGeneratedTextPrefs(s.genFormatting);
    if (s.defaultReadabilityTheme !== undefined) setLastReadabilityTheme(s.defaultReadabilityTheme);
    if (s.syncYouTubeTheme !== undefined) setLastSyncYouTubeTheme(s.syncYouTubeTheme);

    if (s.defaultSummaryModel !== undefined) setLastModel(s.defaultSummaryModel);
    if (s.defaultSummarySource !== undefined) setLastSource(s.defaultSummarySource);
    if (s.summaryPersona !== undefined) setDefaultSummaryPersona(s.summaryPersona);
    if (s.outputLanguage !== undefined) setOutputLanguage(s.outputLanguage);
    if (s.autoStartSummary !== undefined) setAutoStart(s.autoStartSummary);
    if (s.decisionCoordinatorEnabled !== undefined) {
      setDecisionCoordinatorEnabled(s.decisionCoordinatorEnabled);
      if (s.decisionCoordinatorEnabled) resetDecisionCoordinatorSession();
    }
    if (s.translateModel !== undefined) setTranslateModel(s.translateModel);
    if (s.translateTargetLang !== undefined) setTranslateTargetLang(s.translateTargetLang);
    if (s.liveFollowUpModel !== undefined) setLiveFollowUpModel(s.liveFollowUpModel);

    if (s.summaryDefaults !== undefined || s.defaultSkipSilence !== undefined) {
      const nextOpts = Object.assign({}, getGlobalOpts(), s.summaryDefaults || {});
      if (s.defaultSkipSilence !== undefined) {
        nextOpts.skipSilence = s.defaultSkipSilence;
      }
      saveGlobalOpts(nextOpts);
    }

    if (s.altTitleMode !== undefined) setAltTitleMode(s.altTitleMode);
    if (s.channelTitleRules !== undefined) {
      safeGmSet('channel_title_rules', s.channelTitleRules, { retryWithEviction: false });
    }

    if (s.defaultPodcastHostCount !== undefined) {
      setDefaultPodcastHostCount(s.defaultPodcastHostCount);
    }
    if (s.defaultPodcastHosts !== undefined) {
      setDefaultPodcastHostsConfig(s.defaultPodcastHosts);
    }
    if (s.podcastSynthesisMode !== undefined) setPodcastSynthesisMode(s.podcastSynthesisMode);
    if (s.defaultPodcastRate !== undefined) setPodcastDefaultRate(s.defaultPodcastRate);
    if (s.continueAudioOnMinimize !== undefined) setContinueAudioOnMinimize(s.continueAudioOnMinimize);

    if (s.followAlong !== undefined) setFollowAlongLock(s.followAlong);
    if (s.voiceInputEngine !== undefined) setVoiceInputEngine(s.voiceInputEngine);
    if (s.transcribeModel !== undefined) setTranscribeModel(s.transcribeModel);
    if (s.translatedTranscriptEnabled !== undefined) {
      setTranslatedTranscriptEnabled(s.translatedTranscriptEnabled);
    }
    if (s.selectedTtsModel !== undefined) setSelectedTtsModel(s.selectedTtsModel);
    if (s.defaultTtsVoice !== undefined) setLastTtsVoice(s.defaultTtsVoice);
    if (s.defaultTtsRate !== undefined) setLastTtsRate(s.defaultTtsRate);
    if (s.defaultTtsPitch !== undefined) setLastTtsPitch(s.defaultTtsPitch);
    if (s.defaultTtsVolume !== undefined) setLastTtsVolume(s.defaultTtsVolume);
    if (s.customVoiceProfiles !== undefined) setCustomVoiceProfiles(s.customVoiceProfiles);

    if (s.showHistoryBottomTab !== undefined) setShowHistoryBottomTab(s.showHistoryBottomTab);
    if (s.historyPageScope !== undefined) setHistoryPageScope(s.historyPageScope);
    if (s.historyTabVisibility !== undefined) setHistoryTabVisibility(s.historyTabVisibility);

    let importedKeysCount = 0;
    if (parsed.hasApiKeys) {
      const mergedKeys = mergeImportedApiKeys(getStoredKeys(), parsed.apiKeys);
      saveStoredKeys(mergedKeys);
      if (parsed.lastKeyId && mergedKeys.some((k) => k.id === parsed.lastKeyId)) {
        setLastKeyId(parsed.lastKeyId);
      }
      importedKeysCount = parsed.apiKeys.length;
    }

    if (typeof refreshAllFeedCardTitles === 'function') {
      refreshAllFeedCardTitles();
    }
    updateDockHistoryTab();
    if (typeof applyShadowAppTheme === 'function') {
      applyShadowAppTheme();
    }

    return {
      ok: true,
      importedCount: parsed.appliedKeys.length,
      importedKeysCount
    };
  }
