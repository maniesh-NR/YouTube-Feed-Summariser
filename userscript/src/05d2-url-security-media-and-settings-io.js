  // --- H-01: External URL Validation, Watch ID Sanitization & Safe Image Preview Helpers ---

  function sanitizeYouTubeVideoId(rawId) {
    if (typeof rawId !== 'string') return null;
    const trimmed = rawId.trim();
    if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return null;
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(trimmed)) return null;
    return trimmed;
  }

  function safeWatchUrl(rawId, options = {}) {
    const validId = sanitizeYouTubeVideoId(rawId);
    if (!validId) return null;
    const base = `https://www.youtube.com/watch?v=${encodeURIComponent(validId)}`;
    if (typeof options?.tSec === 'number' && Number.isFinite(options.tSec) && options.tSec > 0) {
      return `${base}&t=${Math.floor(options.tSec)}s`;
    }
    return base;
  }

  function safeExternalUrl(rawUrl, options = {}) {
    if (typeof rawUrl !== 'string') return null;
    const trimmed = rawUrl.trim();
    if (!trimmed) return null;
    if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;
    if (trimmed.startsWith('//') || trimmed.startsWith('\\')) return null;

    if (options?.allowRelativeWatchPath === true && trimmed.startsWith('/watch?')) {
      try {
        const rel = new URL(trimmed, 'https://www.youtube.com');
        if (rel.pathname !== '/watch') return null;
        const vid = rel.searchParams.get('v');
        if (vid !== null && !sanitizeYouTubeVideoId(vid)) return null;
        return `/watch${rel.search}${rel.hash}`;
      } catch (_) {
        return null;
      }
    }

    if (!/^https?:\/\//i.test(trimmed)) return null;

    if (!options?.allowEmbeddedCredentials) {
      const afterScheme = trimmed.replace(/^https?:\/\//i, '');
      const authority = afterScheme.split(/[/?#\\]/)[0] || '';
      if (!authority || authority.includes('@')) return null;
    }

    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
      if (!options?.allowEmbeddedCredentials && (parsed.username || parsed.password)) return null;
      if (!parsed.hostname) return null;
      return parsed.href;
    } catch (_) {
      return null;
    }
  }

  function isSafeHttpUrl(rawUrl, options = {}) {
    return safeExternalUrl(rawUrl, options) !== null;
  }

  function isSafeLocalSchematicDataUri(rawUrl) {
    if (typeof rawUrl !== 'string') return false;
    const trimmed = rawUrl.trim();
    if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return false;
    if (!/^data:image\/svg\+xml;charset=utf-8,/i.test(trimmed)) return false;
    const payloadRaw = trimmed.slice('data:image/svg+xml;charset=utf-8,'.length);
    if (!payloadRaw) return false;
    try {
      const decoded = decodeURIComponent(payloadRaw).trim();
      if (!decoded.startsWith('<svg') || !decoded.endsWith('</svg>')) return false;
      if (/<\s*(?:script|foreignObject|iframe|object|embed)\b/i.test(decoded)) return false;
      if (/\bon[a-z]+\s*=/i.test(decoded)) return false;
      if (/(?:javascript:|vbscript:|data:text\/html)/i.test(decoded)) return false;
      if (/\b(?:xlink:)?href\s*=/i.test(decoded)) return false;
      return true;
    } catch (_) {
      return false;
    }
  }

  function isSafeGeneratedImageUrl(rawUrl, options = {}) {
    if (typeof rawUrl !== 'string') return false;
    const trimmed = rawUrl.trim();
    if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return false;
    if (/^data:/i.test(trimmed)) {
      if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(trimmed)) {
        return true;
      }
      if (options?.allowSafeSvgDiagram === true && isSafeLocalSchematicDataUri(trimmed)) {
        return true;
      }
      return false;
    }
    return safeExternalUrl(trimmed) !== null;
  }

  function buildCommonsSearchUrl(terms) {
    const clean = typeof terms === 'string' && terms.trim() ? terms.trim() : 'diagram';
    return `https://commons.wikimedia.org/w/index.php?search=${encodeURIComponent(clean)}&title=Special:MediaSearch&type=image`;
  }

  function resolveCommonsVisualAsset(rawAsset, terms) {
    const searchPageUrl = buildCommonsSearchUrl(terms);
    const safeThumb = safeExternalUrl(rawAsset?.thumbUrl);
    if (!safeThumb) {
      return {
        ok: false,
        useFallback: true,
        thumbUrl: null,
        fileUrl: searchPageUrl,
        searchPageUrl,
        artist: '',
        license: ''
      };
    }
    const safeFile = safeExternalUrl(rawAsset?.fileUrl) || searchPageUrl;
    const artist =
      typeof rawAsset?.artist === 'string' && rawAsset.artist.trim()
        ? rawAsset.artist.trim()
        : 'Wikimedia Commons';
    const license =
      typeof rawAsset?.license === 'string' && rawAsset.license.trim()
        ? rawAsset.license.trim()
        : 'CC';
    return {
      ok: true,
      useFallback: false,
      thumbUrl: safeThumb,
      fileUrl: safeFile,
      searchPageUrl,
      artist,
      license
    };
  }

  function resolveImagePreviewState(rawUrl, options = {}) {
    const caption =
      typeof options?.caption === 'string' && options.caption.trim()
        ? options.caption.trim()
        : 'Generated illustration';
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
      return {
        valid: false,
        src: null,
        canOpenLightbox: false,
        isDataUri: false,
        reason: 'empty',
        caption
      };
    }
    const trimmed = rawUrl.trim();
    if (!isSafeGeneratedImageUrl(trimmed, { allowSafeSvgDiagram: Boolean(options?.allowSafeSvgDiagram) })) {
      return {
        valid: false,
        src: null,
        canOpenLightbox: false,
        isDataUri: false,
        reason: 'unsafe-url',
        caption
      };
    }
    return {
      valid: true,
      src: trimmed,
      canOpenLightbox: true,
      isDataUri: /^data:/i.test(trimmed),
      reason: 'ok',
      caption
    };
  }

  function openSafeExternalWindow(winObj, rawUrl, options = {}) {
    const safeUrl = safeExternalUrl(rawUrl, options);
    if (!safeUrl) {
      return { opened: false, url: null, popup: null, reason: 'invalid-url' };
    }
    if (!winObj || typeof winObj.open !== 'function') {
      return { opened: false, url: safeUrl, popup: null, reason: 'no-opener' };
    }
    const popup = winObj.open(safeUrl, '_blank', 'noopener,noreferrer');
    if (popup && typeof popup === 'object') {
      try {
        popup.opener = null;
      } catch (_) {}
    }
    return { opened: true, url: safeUrl, popup: popup || null, reason: 'ok' };
  }

  function collectWindowMediaSnapshots() {
    if (typeof activeWindows === 'undefined' || !activeWindows) return [];
    const list = [];
    for (const win of activeWindows.values()) {
      if (!win) continue;
      list.push({
        id: String(win.videoId || ''),
        hasActiveTts: Boolean(win.ttsState !== 'idle' || win.ttsAudioEl || win.ttsUtterance || win._ttsAbortCtrl),
        hasActivePodcast: hasActiveWindowPodcastMedia({
          podcastStatus: win.podcastStatus,
          podcastAudioEl: win.podcastAudioEl,
          podcastUtterance: win.podcastUtterance,
          podcastFallbackTimer: win.podcastFallbackTimer,
          _podcastPlaybackAbortCtrl: win._podcastPlaybackAbortCtrl,
          audioWaitersCount: win._podcastAudioWaiters ? win._podcastAudioWaiters.size : 0,
          podcastAudioPrefetch: win.podcastAudioPrefetch
        })
      });
    }
    return list;
  }

  function enforceExclusiveWindowMediaStart(exceptWin, kind = 'tts', options = {}) {
    if (typeof activeWindows === 'undefined' || !activeWindows) return;
    const starterId = exceptWin ? String(exceptWin.videoId || '') : '';
    const plan = resolveExclusiveMediaStopTargets({
      starterId,
      kind,
      windows: collectWindowMediaSnapshots()
    });
    const stopOpts = { skipGlobalSpeechCancel: Boolean(options?.skipGlobalSpeechCancel) };

    if (exceptWin) {
      if (kind === 'tts' && plan.stopSelfPodcast) {
        try {
          exceptWin.stopPodcastPlayback(stopOpts);
        } catch (_) {}
      }
      if (kind === 'podcast' && plan.stopSelfTts) {
        try {
          exceptWin.stopTts(stopOpts);
        } catch (_) {}
      }
    }

    for (const id of plan.stopOtherTtsIds) {
      const win = activeWindows.get(id);
      if (win && win !== exceptWin) {
        try {
          win.stopTts({ skipGlobalSpeechCancel: true });
        } catch (_) {}
      }
    }
    for (const id of plan.stopOtherPodcastIds) {
      const win = activeWindows.get(id);
      if (win && win !== exceptWin) {
        try {
          win.stopPodcastPlayback({ skipGlobalSpeechCancel: true });
        } catch (_) {}
      }
    }
  }

  function stopOtherWindowsTts(exceptWin) {
    if (typeof activeWindows === 'undefined' || !activeWindows) return;
    for (const win of activeWindows.values()) {
      if (!win || win === exceptWin) continue;
      if (win.ttsState !== 'idle' || win.ttsAudioEl || win.ttsUtterance || win._ttsAbortCtrl) {
        try {
          win.stopTts({ skipGlobalSpeechCancel: true });
        } catch (_) {}
      }
    }
  }

  function stopOtherWindowsPodcasts(exceptWin) {
    if (typeof activeWindows === 'undefined' || !activeWindows) return;
    for (const win of activeWindows.values()) {
      if (!win || win === exceptWin) continue;
      if (
        hasActiveWindowPodcastMedia({
          podcastStatus: win.podcastStatus,
          podcastAudioEl: win.podcastAudioEl,
          podcastUtterance: win.podcastUtterance,
          podcastFallbackTimer: win.podcastFallbackTimer,
          _podcastPlaybackAbortCtrl: win._podcastPlaybackAbortCtrl,
          audioWaitersCount: win._podcastAudioWaiters ? win._podcastAudioWaiters.size : 0,
          podcastAudioPrefetch: win.podcastAudioPrefetch
        })
      ) {
        try {
          win.stopPodcastPlayback({ skipGlobalSpeechCancel: true });
        } catch (_) {}
      }
    }
  }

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
