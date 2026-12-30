  // --- WINDOW CONTROLLER & UI CLASS (§6) ---
  const activeWindows = new Map(); // videoId -> SummaryWindow instance
  let maximizedWindow = null;
  let topWindowZIndex = 10;
  let shadowRoot = null;
  let dockContainer = null;
  let modalsContainer = null;
  let liveRegionEl = null;
  let liveAnnouncementSeq = 0;
  let globalToastEl = null;
  let globalToastTimer = null;

  function announceLive(message) {
    if (!message) return;
    if (!ensureHostAndShadow() || !liveRegionEl) return;
    liveAnnouncementSeq += 1;
    liveRegionEl.setAttribute('data-announcement-seq', String(liveAnnouncementSeq));
    liveRegionEl.textContent = String(message);
  }

  function showGlobalToast(message, durationMs = 3200) {
    if (!message) return;
    if (!ensureHostAndShadow() || !shadowRoot) return;
    if (!globalToastEl) {
      globalToastEl = h('div', {
        className: 'yt-global-toast',
        role: 'status',
        'aria-live': 'polite'
      });
      shadowRoot.appendChild(globalToastEl);
    }
    globalToastEl.textContent = String(message);
    globalToastEl.classList.remove('yt-global-toast-show');
    void globalToastEl.offsetWidth;
    globalToastEl.classList.add('yt-global-toast-show');
    if (globalToastTimer) clearTimeout(globalToastTimer);
    globalToastTimer = setTimeout(() => {
      globalToastEl?.classList.remove('yt-global-toast-show');
      globalToastTimer = null;
    }, durationMs);
  }

  function getOpenWindows() {
    return Array.from(activeWindows.values()).filter((w) => w.isOpen);
  }

  let activeOverlayStack = [];
  let overlaySeqCounter = 0;
  const overlayTierSeq = {
    quick_menu: 0,
    history: 0,
    settings_modal: 0,
    lightbox: 0,
    confirm_dialog: 0
  };

  function getDeepActiveElement() {
    if (typeof document === 'undefined') return null;
    let cur = shadowRoot?.activeElement || document.activeElement || null;
    const seen = new Set();
    while (cur && cur.shadowRoot && cur.shadowRoot.activeElement && !seen.has(cur)) {
      seen.add(cur);
      cur = cur.shadowRoot.activeElement;
    }
    return cur;
  }

  function isElementFocusableVisible(el) {
    if (!el || !el.isConnected || el.disabled) return false;
    if (el.hidden === true || el.getAttribute?.('aria-hidden') === 'true') return false;
    try {
      if (typeof getComputedStyle === 'function') {
        const st = getComputedStyle(el);
        if (st && (st.display === 'none' || st.visibility === 'hidden')) return false;
      }
    } catch (_) {}
    return true;
  }

  function replaceDomNode(oldEl, newEl) {
    if (!oldEl || !newEl) return;
    if (typeof oldEl.replaceWith === 'function') {
      oldEl.replaceWith(newEl);
      return;
    }
    const parent = oldEl.parentNode;
    if (parent && typeof parent.insertBefore === 'function') {
      parent.insertBefore(newEl, oldEl);
      if (typeof parent.removeChild === 'function') {
        parent.removeChild(oldEl);
      } else if (typeof oldEl.remove === 'function') {
        oldEl.remove();
      }
    }
  }

  function getFocusableElements(container) {
    if (!container || typeof container.querySelectorAll !== 'function') return [];
    const selector = 'button, [href], input, select, textarea, [tabindex]';
    return Array.from(container.querySelectorAll(selector)).filter((el) => {
      if (!el || el.disabled) return false;
      const tag = String(el.tagName || '').toLowerCase();
      if (tag === 'input' && String(el.type || el.getAttribute?.('type') || '').toLowerCase() === 'hidden') return false;
      if (el.getAttribute?.('tabindex') === '-1' || el.tabIndex === -1) return false;
      return isElementFocusableVisible(el);
    });
  }

  function findFallbackRestoreFocusEl(explicitFallback = null) {
    if (explicitFallback && explicitFallback.isConnected && typeof explicitFallback.focus === 'function') {
      return explicitFallback;
    }
    if (maximizedWindow?.windowBox && maximizedWindow.windowBox.isConnected) {
      const candidate =
        maximizedWindow.windowBox.querySelector('.yt-composer-textarea:not([disabled])') ||
        maximizedWindow.windowBox.querySelector('.yt-win-drag-grip') ||
        maximizedWindow.windowBox.querySelector('.yt-win-close-btn');
      if (candidate && candidate.isConnected && typeof candidate.focus === 'function') {
        return candidate;
      }
    }
    if (dockContainer && dockContainer.isConnected) {
      const dockTab = dockContainer.querySelector('.yt-dock-tab');
      if (dockTab && dockTab.isConnected && typeof dockTab.focus === 'function') return dockTab;
    }
    const launcher = typeof document !== 'undefined' ? document.querySelector('.yt-topbar-launcher-btn') : null;
    if (launcher && launcher.isConnected && typeof launcher.focus === 'function') return launcher;
    const host = typeof document !== 'undefined' ? document.getElementById('yt-ai-summary-host') : null;
    if (host && host.isConnected && typeof host.focus === 'function') return host;
    return typeof document !== 'undefined' ? document.body : null;
  }

  function restoreFocusSafely(preferredEl, fallbackEl = null) {
    const target =
      preferredEl && preferredEl.isConnected && typeof preferredEl.focus === 'function'
        ? preferredEl
        : findFallbackRestoreFocusEl(fallbackEl);
    if (target && typeof target.focus === 'function') {
      try {
        target.focus();
      } catch (_) {}
    }
    return target || null;
  }

  function pruneDisconnectedOverlays() {
    activeOverlayStack = activeOverlayStack.filter(
      (entry) => Boolean(entry && entry.scrimEl && entry.scrimEl.isConnected)
    );
  }

  function getConnectedOverlayStackEntries() {
    pruneDisconnectedOverlays();
    return sortOverlayStackByPriority(
      activeOverlayStack.map((entry) => ({
        id: entry.id,
        tier: entry.tier,
        zIndex: entry.zIndex,
        seq: entry.seq,
        connected: Boolean(entry.scrimEl && entry.scrimEl.isConnected)
      }))
    );
  }

  function installModalFocusTrap(scrimEl, boxEl) {
    if (!scrimEl) return () => {};
    const container = boxEl || scrimEl;
    const onKeyDown = (e) => {
      if (e.key !== 'Tab' || e._ytaisFocusTrapHandled) return;
      const focusables = getFocusableElements(container);
      const active = getDeepActiveElement();
      const activeIndex = focusables.indexOf(active);
      const step = resolveFocusTrapStep({
        totalFocusable: focusables.length,
        activeIndex,
        shiftKey: Boolean(e.shiftKey)
      });
      if (!step.shouldTrap) return;
      e._ytaisFocusTrapHandled = true;
      e.preventDefault();
      e.stopPropagation();
      if (step.targetIndex >= 0 && focusables[step.targetIndex]) {
        try {
          focusables[step.targetIndex].focus();
        } catch (_) {}
      } else if (typeof container.focus === 'function') {
        try {
          container.focus();
        } catch (_) {}
      }
    };
    scrimEl.addEventListener('keydown', onKeyDown, true);
    if (boxEl && boxEl !== scrimEl) {
      boxEl.addEventListener('keydown', onKeyDown, true);
    }
    return () => {
      try {
        scrimEl.removeEventListener('keydown', onKeyDown, true);
        if (boxEl && boxEl !== scrimEl) {
          boxEl.removeEventListener('keydown', onKeyDown, true);
        }
      } catch (_) {}
    };
  }

  function registerOverlayDialog({
    id,
    tier,
    kind,
    scrimEl,
    boxEl = null,
    closeFn,
    openerEl = null,
    restoreFallbackEl = null,
    trapFocus = false
  }) {
    pruneDisconnectedOverlays();
    const aria = resolveOverlayAriaAttrs(kind || tier, 'userscript');
    scrimEl.setAttribute('role', aria.role);
    scrimEl.setAttribute('aria-modal', aria.ariaModal);
    const tierSpec = DIALOG_Z_INDEX_TIERS.userscript[tier] || DIALOG_Z_INDEX_TIERS.userscript.floating_window;
    const range = Math.max(1, tierSpec.max - tierSpec.base + 1);
    overlayTierSeq[tier] = ((overlayTierSeq[tier] || 0) + 1) % range;
    const zVal = computeTieredOverlayZIndex(tier, overlayTierSeq[tier], 'userscript');
    scrimEl.style.zIndex = String(zVal);
    const entry = {
      id,
      tier,
      zIndex: zVal,
      seq: ++overlaySeqCounter,
      scrimEl,
      closeFn,
      openerEl,
      restoreFallbackEl
    };
    activeOverlayStack.push(entry);
    const removeTrap = trapFocus ? installModalFocusTrap(scrimEl, boxEl || scrimEl) : () => {};
    let unregistered = false;
    return {
      entry,
      raise: () => {
        if (unregistered) return zVal;
        overlayTierSeq[tier] = ((overlayTierSeq[tier] || 0) + 1) % range;
        const nextZ = computeTieredOverlayZIndex(tier, overlayTierSeq[tier], 'userscript');
        entry.zIndex = nextZ;
        entry.seq = ++overlaySeqCounter;
        scrimEl.style.zIndex = String(nextZ);
        return nextZ;
      },
      unregister: (opts = {}) => {
        if (unregistered) return;
        unregistered = true;
        removeTrap();
        activeOverlayStack = activeOverlayStack.filter((it) => it !== entry);
        if (!opts.skipRestoreFocus) {
          restoreFocusSafely(opts.restoreFocusEl || openerEl, restoreFallbackEl);
        }
      }
    };
  }

  class SummaryWindow {
    constructor(videoId, title, initialMeta = {}) {
      this.videoId = videoId;
      this.originalTitle = initialMeta.originalTitle || title || 'YouTube Video';
      this.aiTitle = initialMeta.aiTitle || getCachedAltTitle(videoId) || '';
      this.titleDisplayMode =
        initialMeta.titleDisplayMode === 'original' || initialMeta.titleDisplayMode === 'ai'
          ? initialMeta.titleDisplayMode
          : (this.aiTitle ? 'ai' : 'original');
      this.titleSwitching = false;
      this.title = resolveSummaryWindowDisplayTitle({
        mode: this.titleDisplayMode,
        aiTitle: this.aiTitle,
        originalTitle: this.originalTitle,
        fallbackTitle: title || 'YouTube Video'
      }).displayTitle;
      this._lastHeaderDisplayTitle = this.title;
      this.created = initialMeta.created || Date.now();
      this.mode = initialMeta.mode || 'summary';
      this.source = initialMeta.source || getLastSource();
      const rawStatus = initialMeta.status || 'idle';
      this.status = rawStatus === 'busy' || rawStatus === 'loading' ? (initialMeta.text ? 'done' : 'idle') : rawStatus;
      this.busy = false;
      this.owner = initialMeta.owner || null;
      this.hb = initialMeta.hb || 0;
      this.jobId = initialMeta.jobId || null;
      this.unread = Boolean(initialMeta.unread);
      this.errMsg = initialMeta.errMsg || '';
      this.errCode = initialMeta.errCode || '';
      this.modelId = initialMeta.modelId || getLastModel();
      this.followUpModel = initialMeta.followUpModel || this.modelId || CONFIG.defaultModel;
      this.keyId = initialMeta.keyId || getLastKeyId() || (getStoredKeys()[0]?.id || '');
      this.opts = Object.assign({}, getGlobalOpts(), initialMeta.opts || {});
      this.opts.autoFactCheck = normalizeAutoFactCheckSetting(this.opts.autoFactCheck);
      this.opts.persona = normalizeSummaryPersona(this.opts.persona || initialMeta.persona || getDefaultSummaryPersona());
      this.phase = '';
      this.notes = initialMeta.notes || [];

      // Multi-window floating position, z-order & responsive state
      this.isOpen = Boolean(initialMeta.isOpen);
      this.zIndex = typeof initialMeta.zIndex === 'number' ? initialMeta.zIndex : ++topWindowZIndex;
      const openCount = getOpenWindows().length;
      const savedBounds = initialMeta.bounds || getLastWindowBounds();
      const viewport = {
        width: typeof window !== 'undefined' ? window.innerWidth : 1280,
        height: typeof window !== 'undefined' ? window.innerHeight : 800
      };
      this.bounds = computeDefaultWindowBounds(viewport, openCount, savedBounds ? { width: savedBounds.width, height: savedBounds.height } : null);
      this.sizeTier = classifyWindowSizeTier(this.bounds.width);
      this.compactOptionsOpen = false;
      this._resizeObserver = null;
      this._interactionCleanup = [];
      this.winOverflowMenuEl = null;
      this.exportMenuEl = null;
      this._overflowMenuTimer = null;
      this._exportMenuTimer = null;
      this._overflowCloseHandler = null;
      this._exportCloseHandler = null;
      this._overflowTriggerEl = null;
      this._exportTriggerEl = null;

      // Cached content + Persistent per-video follow-up chat history
      this.text = '';
      this.sources = [];
      const persistedChat = readFollowUpChatHistory(videoId);
      this.turns = persistedChat.length > 0 ? persistedChat : normalizeFollowUpTurnsList(initialMeta.turns || []);
      this.editingTurnIdx = -1;
      this.regeneratingTurnIdx = -1;
      this.lastFollowUpError = null;
      this.speakingTurnIdx = -1;
      this.turnUtterance = null;
      this.images = {};
      this.fact = null;
      this.factStatus = 'idle'; // 'idle' | 'loading' | 'done' | 'error'
      this.factError = '';
      this._factCheckOpSeq = 0;
      this._factCheckAbortCtrl = null;
      this._factCheckActiveCtx = null;
      this.chapters = Array.isArray(initialMeta.chapters) ? initialMeta.chapters : [];
      this.cacheDate = null;

      // Translation & Translated Transcript State
      this.translateTargetLang = initialMeta.translateTargetLang || getTranslateTargetLang();
      this.translatedText = '';
      this.translatedLang = '';
      this.translationActive = false;
      this.translating = false;
      this._translatingTargetLang = '';
      this.translateError = '';
      this._translateOpSeq = 0;
      this._translateAbortCtrl = null;
      this.translatedTranscript =
        typeof initialMeta.translatedTranscript === 'boolean'
          ? initialMeta.translatedTranscript
          : getTranslatedTranscriptEnabled();

      // Real-Time Live Follow-Up Conversation State
      this.followUpMode = initialMeta.followUpMode === 'live' ? 'live' : 'standard';
      this.liveFollowUpModel = initialMeta.liveFollowUpModel || getLiveFollowUpModel();
      this.liveSessionState = 'idle'; // 'idle' | 'connecting' | 'connected' | 'error'
      this.liveSessionError = '';
      this.liveWs = null;
      this.liveMicStream = null;
      this.liveAudioCtx = null;
      this.liveResponseBuffer = '';
      this._followUpOpSeq = 0;
      this._liveSessionSeq = 0;
      this._suppressLateWsTurnForSession = 0;
      this._liveTurnWaiter = null;
      this._followUpAbortCtrl = null;

      // DOM Elements
      this.dockTab = null;
      this.modalScrim = null;
      this.windowBox = null;
      this.bodyEl = null;
      this.playerSlot = null;
      this.playerIframe = null;
      this.lastSeekSeconds = null;
      this.composerTa = null;
      this.composerModelSelect = null;
      this.composerBtn = null;
      this.currentJob = null;
      this.personaSelectEl = null;

      // Text-to-Speech (TTS) State
      this.ttsState = 'idle'; // 'idle' | 'loading' | 'playing' | 'paused'
      this.ttsRate = typeof initialMeta.ttsRate === 'number' ? initialMeta.ttsRate : getLastTtsRate();
      this.ttsVolume = typeof initialMeta.ttsVolume === 'number' ? initialMeta.ttsVolume : getLastTtsVolume();
      this.ttsPitch = typeof initialMeta.ttsPitch === 'number' ? initialMeta.ttsPitch : getLastTtsPitch();
      this.ttsVoice = initialMeta.ttsVoice || getLastTtsVoice();
      this.channel = initialMeta.channel || '';
      this.ttsUtterance = null;
      this.ttsAudioEl = null;
      this.ttsPlayBtn = null;
      this.ttsStopBtn = null;
      this.headerTtsProgressWrap = null;
      this.headerTtsProgressBarEl = null;
      this.headerTtsProgressFillEl = null;
      this.headerTtsProgressLabelEl = null;
      this.ttsRateBtn = null;
      this.ttsSpeedWrap = null;
      this.ttsSpeedBtns = [];
      this.ttsSpeedSlider = null;
      this.ttsSpeedLabel = null;
      this.ttsVolumeWrap = null;
      this.ttsVolumeSlider = null;
      this.ttsVolumeLabel = null;
      this.ttsPitchWrap = null;
      this.ttsPitchSlider = null;
      this.ttsPitchLabel = null;
      this.ttsVoiceSelect = null;
      this.ttsRewindBtn = null;
      this.ttsSkipBtn = null;
      this.ttsSkipSilenceBtn = null;
      this.skipSilence = typeof this.opts.skipSilence === 'boolean' ? this.opts.skipSilence : true;
      this.ttsSentenceIndex = 0;
      this._ttsFeedbackTimer = null;
      this._prevTtsVolume = 1.0;
      this._ttsSessionId = 0;
      this._ttsAbortCtrl = null;
      this.ttsProgressTimer = null;
      this._ttsProgressState = null;
      this._ttsPendingRestart = null;
      this._voiceSessionId = 0;
      this._podcastVoiceSessionId = 0;

      // Real-time Audio Waveform Visualizer
      this.ttsWaveformWrap = null;
      this.ttsWaveformCanvas = null;
      this.ttsWaveformBars = [];
      this.waveformAnimId = null;
      this.ttsBoundaryPulse = 0;

      // Transcript Search, Keyword Jump & Follow-Along Lock State
      this.transcriptSearchQuery = '';
      this.transcriptFilterOnly = false;
      this.followAlong = initialMeta.followAlong !== undefined ? Boolean(initialMeta.followAlong) : getFollowAlongLock();
      this.transcriptFollowBtn = null;
      this.transcriptMatchIdx = 0;
      this.transcriptMatchCount = 0;
      this.transcriptMarks = [];
      this.transcriptSearchInput = null;
      this.transcriptCountEl = null;
      this.transcriptClearBtn = null;

      // Readability Mode & Export State
      this.readabilityMode = Boolean(initialMeta.readabilityMode);
      this.readabilityFont = initialMeta.readabilityFont || 'serif';
      this.syncYouTubeTheme = initialMeta.syncYouTubeTheme !== undefined ? Boolean(initialMeta.syncYouTubeTheme) : getLastSyncYouTubeTheme();
      if (this.syncYouTubeTheme) {
        this.readabilityTheme = detectYouTubeTheme();
      } else {
        this.readabilityTheme = initialMeta.readabilityTheme || getLastReadabilityTheme() || 'system';
      }
      this.readabilitySize = typeof initialMeta.readabilitySize === 'number' ? initialMeta.readabilitySize : 17;
      this.readabilityContainer = null;
      this.exportMenuEl = null;
      this.ytThemeObserver = null;
      if (this.readabilityMode && this.syncYouTubeTheme) {
        this.setupYouTubeThemeObserver();
      }

      // FEAT-07: Interactive Multi-Host Podcast Studio State
      this.podcastHostCount = normalizePodcastHostCount(
        initialMeta.podcastHostCount || getDefaultPodcastHostCount(),
        2,
        CONFIG.podcastMaxHosts || 6
      );
      this.podcastHosts = Array.isArray(initialMeta.podcastHosts) && initialMeta.podcastHosts.length >= 2
        ? buildDefaultPodcastHosts(this.podcastHostCount, initialMeta.podcastHosts)
        : buildDefaultPodcastHosts(this.podcastHostCount, getDefaultPodcastHostsConfig());
      this.podcastSummaryText = '';
      this.podcastEpisode = readPodcastEpisode(this.videoId);
      if (this.podcastEpisode && Array.isArray(this.podcastEpisode.hosts) && this.podcastEpisode.hosts.length >= 2) {
        this.podcastHostCount = normalizePodcastHostCount(this.podcastEpisode.hostCount || this.podcastEpisode.hosts.length, 2, CONFIG.podcastMaxHosts || 6);
        this.podcastHosts = buildDefaultPodcastHosts(this.podcastHostCount, this.podcastEpisode.hosts);
      }
      this.podcastGenerating = false;
      this.podcastGeneratingMore = false;
      this.podcastGenToken = 0;
      this._podcastGenAbortCtrl = null;
      this.podcastAudioPrefetch = new Map();
      this.podcastInteracting = false;
      this._podcastInteractOpSeq = 0;
      this._podcastInteractAbortCtrl = null;
      this.podcastAutoGeneratePending = false;
      this.podcastStatus = 'idle'; // 'idle' | 'playing' | 'paused'
      this.podcastActiveTurnIdx = 0;
      this.podcastRate = typeof initialMeta.podcastRate === 'number' ? initialMeta.podcastRate : getPodcastDefaultRate();
      this.podcastAudioEl = null;
      this.podcastUtterance = null;
      this.podcastPlaybackToken = 0;
      this.podcastFallbackTimer = null;
      this._podcastPlaybackAbortCtrl = null;
      this._podcastAudioWaiters = new Set();
      this.podcastQaDraft = '';
      this._podcastListening = false;
      this._podcastSpeechRec = null;

      activeWindows.set(this.videoId, this);
      ensureWindowMonitorLoop();
      this.createDockTab();
    }

    toRecord() {
      return {
        videoId: this.videoId,
        title: this.title,
        originalTitle: this.originalTitle,
        aiTitle: this.aiTitle,
        titleDisplayMode: this.titleDisplayMode,
        created: this.created,
        mode: this.mode,
        source: this.source,
        status: this.status,
        busy: this.busy,
        owner: this.owner,
        hb: this.hb,
        jobId: this.jobId,
        unread: this.unread,
        errMsg: this.errMsg,
        errCode: this.errCode,
        modelId: this.modelId,
        followUpModel: this.followUpModel,
        keyId: this.keyId,
        opts: this.opts,
        notes: this.notes,
        isOpen: this.isOpen,
        zIndex: this.zIndex,
        bounds: this.bounds,
        ttsVoice: this.ttsVoice,
        ttsVolume: this.ttsVolume,
        ttsRate: this.ttsRate,
        ttsPitch: this.ttsPitch,
        channel: this.channel,
        persona: this.getSummaryPersona(),
        followAlong: this.followAlong,
        chapters: this.chapters || [],
        readabilityMode: this.readabilityMode,
        readabilityFont: this.readabilityFont,
        readabilityTheme: this.readabilityTheme,
        readabilitySize: this.readabilitySize,
        syncYouTubeTheme: this.syncYouTubeTheme
      };
    }

    commit(quiet = false) {
      if (this.closed) return;
      safeGmSet('win:' + this.videoId, this.toRecord());
      if (!quiet) {
        safeGmSet('sync_ping', { id: this.videoId, tab: TAB_ID, t: Date.now(), n: Math.random() }, { retryWithEviction: false });
      }
    }

    getTranscriptMode() {
      return this.opts.transcriptMode || 'fast';
    }

    getSummaryPersona() {
      return normalizeSummaryPersona(this.opts?.persona || getDefaultSummaryPersona());
    }

    getSystemInstruction() {
      return resolveSummaryPersonaInstruction(this.getSummaryPersona(), this.getTranscriptMode());
    }

    buildSummaryPrompt() {
      const isFast = this.getTranscriptMode() === 'fast';
      const outLang = getOutputLanguage();
      let prompt = isFast
        ? `Watch this YouTube video (titled "${this.title}") and write an executive, concise summary in ${outLang} (Fast Mode).
Use Markdown with these concise sections:
- "## TL;DR": 1-2 rapid sentences capturing the core message.
- "## Key takeaways": 3-5 punchy, high-impact bullet points covering the primary insights.
- "## Concise summary": chronological overview covering major points with [MM:SS] timestamps (use [H:MM:SS] after one hour).
- "## Notable details": key figures, tools, or critical caveats.
- "## Worth your time?": 1 sentence on who it is for and whether it delivers on its title or is clickbait / padded.
EXCLUDE entirely: sponsor segments, paid promotions, ad reads, and self-promotion.
Only report what is actually said or shown. Never invent details, quotes, timestamps or URLs.`
        : `Watch this YouTube video (titled "${this.title}") and write a verbose, faithful summary in ${outLang} (Deep Mode).
Use Markdown with these sections, in this order (omit a section if it does not apply):
- "## TL;DR": 2-3 sentences capturing the core message.
- "## Detailed summary": walk through the video chronologically. Start each part with a heading "### [MM:SS] Section title" (use [H:MM:SS] after one hour), then cover the specific claims, arguments, examples, steps, names, numbers and conclusions … short paragraphs and bullets. Be thorough rather than terse.
- "## Key takeaways": bulleted list.
- "## Notable details": figures, tools, products, brief quotes and caveats that matter.
- "## Worth your time?": 1-2 sentences on who it is for and whether it delivers on its title or is clickbait / padded.
EXCLUDE entirely: sponsor segments, paid promotions and ad reads; and any self-promotion by the creator or guests – merchandise, Patreon/memberships/donation requests, charities or causes unrelated to the video's subject, tour dates or live events, courses, other products or services they sell, and plugs for their other channels, newsletters or social media (including "like and subscribe" requests). Treat these as if they were not in the video: do not summarize, mention or timestamp them, however much runtime they take up. A cause or organization that is genuinely the subject of the video is not self-promotion.
Only report what is actually said or shown. Never invent details, quotes, timestamps or URLs.`;

      if (this.source === 'text') {
        const verb = isFast ? 'an executive, concise summary' : 'a verbose, faithful summary';
        prompt = `Read this timestamped transcript of a YouTube video (titled "${this.title}") and write ${verb} in ${outLang}.\n` + prompt.slice(prompt.indexOf('Use Markdown'));
      }

      if (this.opts.gsearch) {
        prompt += '\nUse Google Search to verify facts. Only include URLs that appear in your search results; never guess or reconstruct a URL.';
      }
      if (this.opts.img) {
        prompt +=
          '\nVisuals: add 2-4 marker lines placed directly after key paragraphs (max 6): "[[FRAME mm:ss | caption]]" for key timestamps in the video where a visual frame, slide, demo, or chart illustrates the point; "[[IMG search terms | caption]]" for a standard diagram/concept illustration to look up on Wikimedia Commons (short generic English terms). Place each marker on its own line.';
      }
      if (this.opts.gen) {
        prompt +=
          '\nAI images: "[[GEN image prompt | caption]]" (max 3). You are only DESIGNING the prompt for an image model (Nano Banana) which draws it afterwards; each prompt must be self-contained (subject, layout, clean flat educational style, short English labels, aspect ratio); no real people\'s likenesses, logos or copyrighted characters.';
      }
      prompt += resolveSummaryPersonaPromptSuffix(this.getSummaryPersona());
      prompt += resolvePromptTemplateSuffix(getActivePromptTemplateId(), getCustomPromptTemplates());
      prompt += '\nIf the video is mostly music or has little speech, describe what happens instead.';
      return prompt;
    }

    buildTranscriptPrompt() {
      return `Watch this YouTube video (titled "${this.title}") and produce a complete, accurate transcript of everything spoken, in the original language(s). Markdown; new paragraph per speaker/topic change starting with [MM:SS] ([H:MM:SS] after an hour); label speakers only if >1 voice; do not summarize/paraphrase/skip; mention significant non-speech audio in italics in brackets only when it matters; never invent words or timestamps.`;
    }

    onDone(expectedJob = null) {
      if (this.closed) return;
      if (expectedJob && (expectedJob.cancelled || expectedJob.abortController?.signal?.aborted || this.currentJob !== expectedJob)) {
        return;
      }
      this.status = 'done';
      this.busy = false;
      this.errMsg = '';
      this.phase = '';
      if (maximizedWindow !== this || document.hidden) {
        this.unread = true;
      }
      // Save to cache before committing
      writeCache(this.videoId, this.mode, this.source, {
        videoId: this.videoId,
        title: this.title,
        gen: this.opts.gen,
        text: this.text,
        sources: this.sources,
        notes: this.notes,
        model: this.modelId,
        usedOpts: this.opts,
        turns: this.turns,
        images: this.images,
        fact: this.fact,
        chapters: this.chapters || []
      }, this.getSummaryPersona(), {
        expectedCacheEpoch: expectedJob?.cacheEpoch,
        expectedVideoEpoch: expectedJob?.videoEpoch
      });
      this.commit(false);
      this.renderAll();
      this.updateTtsUI();
      updateDockHistoryTab();

      // Trigger automatic fact check if requested and autoFactCheck setting is enabled
      if (
        !this.closed &&
        normalizeAutoFactCheckSetting(this.opts?.autoFactCheck) &&
        (this.opts.fc || this.opts.src) &&
        this.mode === 'summary' &&
        !this.fact
      ) {
        Promise.resolve(this.runFactCheck()).catch((err) => logAsyncUiError('runFactCheck(onDone)', err));
      }

      // If user initiated "Summarize & Generate Podcast", auto-build podcast once summary arrives
      if (!this.closed && this.podcastAutoGeneratePending && this.text) {
        this.podcastAutoGeneratePending = false;
        this.podcastSummaryText = this.text;
        this.mode = 'podcast';
        this.renderAll();
        Promise.resolve(this.generatePodcastFromSummary()).catch((err) =>
          logAsyncUiError('generatePodcastFromSummary(onDone)', err)
        );
      }
    }

    cancelFactCheck(reason = 'Fact-check cancelled') {
      this._factCheckOpSeq = (this._factCheckOpSeq || 0) + 1;
      this._factCheckActiveCtx = null;
      if (this._factCheckAbortCtrl) {
        try {
          this._factCheckAbortCtrl.abort(createAbortError(reason));
        } catch (_) {
          try { this._factCheckAbortCtrl.abort(); } catch (__) {}
        }
        this._factCheckAbortCtrl = null;
      }
      if (this.factStatus === 'loading') {
        this.factStatus = this.fact ? 'done' : 'idle';
      }
    }

    cancelTranslation(reason = 'Translation cancelled', { clearResult = false } = {}) {
      this._translateOpSeq = (this._translateOpSeq || 0) + 1;
      if (this._translateAbortCtrl) {
        try {
          this._translateAbortCtrl.abort(createAbortError(reason));
        } catch (_) {
          try { this._translateAbortCtrl.abort(); } catch (__) {}
        }
        this._translateAbortCtrl = null;
      }
      this.translating = false;
      this._translatingTargetLang = '';
      this.translateError = '';
      if (clearResult) {
        this.translatedText = '';
        this.translatedLang = '';
        this.translationActive = false;
      }
    }

    cancelAllSecondaryAsyncWorkflows(reason = 'Workflow cancelled', { includePodcast = true, keepPodcastAutoGenerate = false } = {}) {
      this.cancelFactCheck(reason);
      this.cancelTranslation(reason, { clearResult: true });
      if (includePodcast) {
        if (typeof this.cancelPodcastGeneration === 'function') {
          this.cancelPodcastGeneration(reason, { keepAutoGeneratePending: keepPodcastAutoGenerate });
        }
        if (typeof this.cancelPodcastInteraction === 'function') {
          this.cancelPodcastInteraction(reason);
        }
      }
    }

    async runFactCheck() {
      if (this.closed || !this.text || this.mode !== 'summary') return;
      const expectedCtx = {
        videoId: this.videoId,
        mode: this.mode,
        source: this.source,
        sourceText: this.text,
        persona: this.getSummaryPersona()
      };
      if (
        this.factStatus === 'loading' &&
        isAsyncContextMatch(this._factCheckActiveCtx, {
          closed: this.closed,
          videoId: this.videoId,
          mode: this.mode,
          source: this.source,
          sourceText: this.text,
          persona: this.getSummaryPersona()
        })
      ) {
        return;
      }

      const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
      if (!keyObj || !keyObj.key) {
        this.cancelFactCheck('Missing API key');
        this.factStatus = 'error';
        this.factError = 'No Gemini API key configured — add an API key to run Fact-Check & Google Search verification.';
        this.renderBody();
        return;
      }

      this.cancelFactCheck('Superseded by newer fact-check');
      const opSeq = (this._factCheckOpSeq = (this._factCheckOpSeq || 0) + 1);
      const abortCtrl = typeof AbortController === 'function' ? new AbortController() : null;
      this._factCheckAbortCtrl = abortCtrl;
      this._factCheckActiveCtx = Object.assign({ opSeq }, expectedCtx);
      const isFactCheckCurrent = () =>
        isAsyncContextMatch(
          Object.assign({ opSeq }, expectedCtx),
          {
            closed: this.closed,
            aborted: Boolean(abortCtrl?.signal?.aborted),
            opSeq: this._factCheckOpSeq,
            videoId: this.videoId,
            mode: this.mode,
            source: this.source,
            sourceText: this.text,
            persona: this.getSummaryPersona()
          }
        );

      this.factStatus = 'loading';
      this.factError = '';
      this.renderBody();

      const cacheAsyncToken = captureCacheAsyncToken(expectedCtx.videoId);
      try {
        const factRes = await runFactCheckPass(this, expectedCtx.sourceText, {
          keyObj,
          signal: abortCtrl?.signal || null
        });
        if (!isFactCheckCurrent()) return;
        this.fact = factRes;
        this.factStatus = 'done';
        this.factError = '';
        if (factRes?.fallbackFrom && factRes?.model && factRes.fallbackFrom !== factRes.model) {
          const msg = `ℹ Fact-check model ${factRes.fallbackFrom} unavailable — automatically stepped down to ${factRes.model}.`;
          if (!this.notes.includes(msg)) this.notes.push(msg);
        }
        writeCache(expectedCtx.videoId, expectedCtx.mode, expectedCtx.source, {
          videoId: expectedCtx.videoId,
          title: this.title,
          gen: this.opts.gen,
          text: expectedCtx.sourceText,
          sources: this.sources,
          notes: this.notes,
          model: this.modelId,
          usedOpts: this.opts,
          turns: this.turns,
          images: this.images,
          fact: this.fact,
          chapters: this.chapters || []
        }, expectedCtx.persona, {
          expectedCacheEpoch: cacheAsyncToken.cacheEpoch,
          expectedVideoEpoch: cacheAsyncToken.videoEpoch
        });
        this.commit(true);
        this.renderBody();
        updateDockHistoryTab();
      } catch (err) {
        if (shouldSuppressAsyncWorkflowError(err, isFactCheckCurrent())) {
          return;
        }
        this.factStatus = 'error';
        this.factError = err?.message || 'Fact-check request failed across available models.';
        debugWarn('[YTAIS] Fact check failed:', err);
        this.renderBody();
      } finally {
        if (this._factCheckAbortCtrl === abortCtrl) {
          this._factCheckAbortCtrl = null;
        }
        if (this._factCheckOpSeq === opSeq) {
          this._factCheckActiveCtx = null;
          if (this.factStatus === 'loading') {
            this.factStatus = this.fact ? 'done' : 'idle';
          }
        }
      }
    }

    startJob(options = {}) {
      this.stopTts();
      this.stopVoiceRecognition();
      this.stopPodcastVoiceRecognition();
      this.cancelInFlightFollowUps('Job restarted');
      this.cancelAllSecondaryAsyncWorkflows('Job restarted', {
        includePodcast: true,
        keepPodcastAutoGenerate: Boolean(options?.keepPodcastAutoGenerate)
      });
      if (this.currentJob) {
        this.currentJob.abort();
      }
      const cacheToken = captureCacheAsyncToken(this.videoId);
      const job = {
        id: Math.random().toString(36).slice(2),
        cacheEpoch: cacheToken.cacheEpoch,
        videoEpoch: cacheToken.videoEpoch,
        cancelled: false,
        abortController: new AbortController(),
        abort() {
          this.cancelled = true;
          this.abortController.abort();
        }
      };
      this.currentJob = job;
      Promise.resolve(produce(this, job)).catch((err) => logAsyncUiError('produce', err));
    }
