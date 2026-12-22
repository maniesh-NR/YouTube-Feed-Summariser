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
      this.lastFollowUpError = null;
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

    createDockTab() {
      const tab = h('div', {
        className: 'yt-dock-tab',
        'data-dock-video-id': this.videoId,
        onclick: () => this.maximize()
      });

      const iconBox = h('div', { className: 'yt-dock-status-icon' });
      const titleBox = h('div', { className: 'yt-dock-title' });
      const audioCtrls = h('div', { className: 'yt-dock-audio-controls', style: 'display:none;' });
      const audioBadge = h('span', { className: 'yt-dock-audio-badge' });
      const audioToggleBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-dock-btn yt-dock-audio-toggle-btn',
          title: 'Pause or resume audio',
          'aria-label': 'Pause or resume audio',
          onclick: (e) => {
            e.stopPropagation();
            if (this.podcastStatus === 'playing' || this.podcastStatus === 'paused') {
              this.togglePodcastPlayback();
            } else {
              this.toggleTts();
            }
          }
        },
        iconPause(12)
      );
      const audioStopBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-dock-btn yt-dock-audio-stop-btn',
          title: 'Stop audio',
          'aria-label': 'Stop audio',
          onclick: (e) => {
            e.stopPropagation();
            this.stopTts();
            this.stopPodcastPlayback();
          }
        },
        iconStop(12)
      );
      audioCtrls.appendChild(audioBadge);
      audioCtrls.appendChild(audioToggleBtn);
      audioCtrls.appendChild(audioStopBtn);

      const maxBtn = h(
        'button',
        {
          className: 'yt-dock-btn yt-dock-max-btn',
          title: 'Maximize window',
          onclick: (e) => {
            e.stopPropagation();
            this.maximize();
          }
        },
        iconMaximize()
      );
      const closeBtn = h(
        'button',
        {
          className: 'yt-dock-btn yt-dock-close-btn',
          title: 'Close window',
          onclick: (e) => {
            e.stopPropagation();
            this.close();
          }
        },
        iconClose()
      );

      tab.appendChild(iconBox);
      tab.appendChild(titleBox);
      tab.appendChild(audioCtrls);
      tab.appendChild(maxBtn);
      tab.appendChild(closeBtn);

      this.dockTab = tab;
      dockContainer.appendChild(tab);
      this.renderDockTab();
      updateDockHistoryTab();
      if (typeof syncFullscreenDockVisibility === 'function') syncFullscreenDockVisibility();
    }

    renderDockTab() {
      if (!this.dockTab) return;
      const tab = this.dockTab;
      const isFs = isPageInFullscreen();
      const podActive = this.podcastStatus === 'playing' || this.podcastStatus === 'paused';
      const ttsActive = this.ttsState === 'playing' || this.ttsState === 'paused';
      const audioActive = podActive || ttsActive;
      const isPlayingNow = (podActive && this.podcastStatus === 'playing') || (ttsActive && this.ttsState === 'playing');
      const prefix = this.mode === 'transcript' ? 'Transcript · ' : this.mode === 'podcast' ? 'Podcast · ' : '';
      const dockSig = `${isFs ? 1 : 0}|${this.status}|${this.errMsg || ''}|${this.unread ? 1 : 0}|${this.isOpen && maximizedWindow === this ? 1 : 0}|${podActive ? 1 : 0}|${ttsActive ? 1 : 0}|${isPlayingNow ? 1 : 0}|${this.owner === TAB_ID ? 1 : 0}|${prefix}${this.title}`;
      if (this._lastDockTabSig === dockSig) return;
      this._lastDockTabSig = dockSig;

      tab.className = 'yt-dock-tab';
      tab.hidden = isFs;
      tab.style.display = isFs ? 'none' : '';

      if (this.status === 'error') tab.classList.add('error');
      else if (this.unread) tab.classList.add('unread');
      if (this.isOpen && maximizedWindow === this) tab.classList.add('active-focus');

      if (audioActive) {
        tab.classList.add(isPlayingNow ? 'audio-playing' : 'audio-paused');
      }

      const iconBox = tab.querySelector('.yt-dock-status-icon');
      const titleBox = tab.querySelector('.yt-dock-title');
      const audioCtrls = tab.querySelector('.yt-dock-audio-controls');
      const audioBadge = tab.querySelector('.yt-dock-audio-badge');
      const audioToggleBtn = tab.querySelector('.yt-dock-audio-toggle-btn');

      if (iconBox) {
        clearEl(iconBox);
        if (this.status === 'loading') {
          iconBox.appendChild(h('div', { className: 'yt-spinner' }));
        } else if (isPlayingNow) {
          iconBox.appendChild(iconSpeaker(14));
        } else if (this.status === 'done') {
          iconBox.appendChild(iconCheck());
        } else if (this.status === 'error') {
          iconBox.appendChild(iconAlert());
        } else {
          iconBox.appendChild(h('span', { className: 'yt-dock-bullet' }, '•'));
        }
      }

      let statusDesc = 'Idle';
      if (this.status === 'loading') {
        statusDesc = this.owner === TAB_ID ? 'Working…' : 'Working in another tab…';
      } else if (audioActive) {
        statusDesc = `${podActive ? 'Podcast' : 'TTS'} ${isPlayingNow ? 'playing' : 'paused'}`;
      } else if (this.status === 'done') {
        statusDesc = 'Done';
      } else if (this.status === 'error') {
        statusDesc = `Error: ${this.errMsg}`;
      }

      if (audioCtrls && audioBadge && audioToggleBtn) {
        audioCtrls.style.display = audioActive ? 'inline-flex' : 'none';
        if (audioActive) {
          const badgeTxt = podActive
            ? (isPlayingNow ? 'Podcast Playing' : 'Podcast Paused')
            : (isPlayingNow ? 'TTS Playing' : 'TTS Paused');
          if (audioBadge.textContent !== badgeTxt) audioBadge.textContent = badgeTxt;
          clearEl(audioToggleBtn);
          audioToggleBtn.appendChild(isPlayingNow ? iconPause(12) : iconPlay(12));
          audioToggleBtn.title = isPlayingNow ? 'Pause playback' : 'Resume playback';
          audioToggleBtn.setAttribute('aria-label', isPlayingNow ? 'Pause playback' : 'Resume playback');
        }
      }

      const fullDockTitle = prefix + this.title;
      if (titleBox && titleBox.textContent !== fullDockTitle) titleBox.textContent = fullDockTitle;
      tab.title = `${this.title} — ${statusDesc}`;
    }

    focus() {
      if (!this.isOpen || this.closed) return;
      topWindowZIndex += 1;
      this.zIndex = topWindowZIndex;
      maximizedWindow = this;
      if (topWindowZIndex > 900) {
        const sorted = getOpenWindows().sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
        sorted.forEach((w, idx) => { w.zIndex = idx + 1; });
        topWindowZIndex = sorted.length + 1;
        this.zIndex = topWindowZIndex;
      }
      for (const win of activeWindows.values()) {
        const zVal = String(computeTieredOverlayZIndex('floating_window', win.zIndex || 1, 'userscript'));
        if (win.windowBox) {
          win.windowBox.classList.toggle('focused', win === this);
          win.windowBox.style.zIndex = zVal;
        }
        if (win.modalScrim) {
          win.modalScrim.style.zIndex = zVal;
        }
        win.renderDockTab();
      }
    }

    maximize() {
      if (this.closed) return;
      this.unread = false;
      this.isOpen = true;
      topWindowZIndex += 1;
      this.zIndex = topWindowZIndex;
      maximizedWindow = this;
      if (!this.modalScrim || !this.windowBox || !this.modalScrim.isConnected) {
        this.showModal();
      } else {
        this.focus();
      }
      this.commit(true);
      this.renderDockTab();
      announceLive(`Restored summary window: ${this.title}`);
    }

    closeWindowPopovers({ restoreFocus = false } = {}) {
      let focusTarget = null;
      if (this._overflowMenuTimer) {
        clearTimeout(this._overflowMenuTimer);
        this._overflowMenuTimer = null;
      }
      if (this._exportMenuTimer) {
        clearTimeout(this._exportMenuTimer);
        this._exportMenuTimer = null;
      }
      if (this._overflowCloseHandler) {
        try {
          document.removeEventListener('click', this._overflowCloseHandler, true);
        } catch (_) {}
        this._overflowCloseHandler = null;
      }
      if (this._exportCloseHandler) {
        try {
          document.removeEventListener('click', this._exportCloseHandler, true);
        } catch (_) {}
        this._exportCloseHandler = null;
      }
      if (this.winOverflowMenuEl) {
        if (restoreFocus && !focusTarget) focusTarget = this._overflowTriggerEl;
        try { this.winOverflowMenuEl.remove(); } catch (_) {}
        this.winOverflowMenuEl = null;
      }
      if (this.exportMenuEl) {
        if (restoreFocus && !focusTarget) focusTarget = this._exportTriggerEl;
        try { this.exportMenuEl.remove(); } catch (_) {}
        this.exportMenuEl = null;
      }
      this._overflowTriggerEl = null;
      this._exportTriggerEl = null;
      if (restoreFocus && focusTarget && focusTarget.isConnected && typeof focusTarget.focus === 'function') {
        try { focusTarget.focus(); } catch (_) {}
      }
    }

    cleanupWindowInteractions() {
      if (this._resizeObserver) {
        try { this._resizeObserver.disconnect(); } catch (_) {}
        this._resizeObserver = null;
      }
      if (Array.isArray(this._interactionCleanup) && this._interactionCleanup.length) {
        for (const fn of this._interactionCleanup) {
          try { fn(); } catch (_) {}
        }
        this._interactionCleanup = [];
      }
      this.closeWindowPopovers({ restoreFocus: false });
    }

    minimize(skipCommit = false) {
      if (shouldStopPlaybackOnMinimize(getContinueAudioOnMinimize(), skipCommit)) {
        this.stopTts();
        this.stopPodcastPlayback();
      } else if (this.waveformAnimId) {
        cancelAnimationFrame(this.waveformAnimId);
        this.waveformAnimId = null;
      }
      this.cleanupWindowInteractions();
      this.isOpen = false;
      if (this.modalScrim) {
        this.modalScrim.remove();
        this.modalScrim = null;
      }
      this.windowBox = null;
      this.ttsPlayBtn = null;
      this.ttsStopBtn = null;
      this.headerTtsProgressWrap = null;
      this.headerTtsProgressBarEl = null;
      this.headerTtsProgressFillEl = null;
      this.headerTtsProgressLabelEl = null;
      this.stopPlayer();

      if (maximizedWindow === this) {
        const remaining = getOpenWindows().sort((a, b) => (b.zIndex || 0) - (a.zIndex || 0));
        maximizedWindow = remaining[0] || null;
        if (maximizedWindow) {
          maximizedWindow.focus();
        }
      }
      if (!skipCommit && !this.closed) {
        this.commit(true);
        announceLive(`Minimized summary window: ${this.title}`);
      }
      this.renderDockTab();
      if (typeof syncFullscreenDockVisibility === 'function') syncFullscreenDockVisibility();
    }

    close(fromSync = false) {
      this.closed = true;
      this._headerTitleOpSeq = (this._headerTitleOpSeq || 0) + 1;
      this.titleSwitching = false;
      this.cancelInFlightFollowUps('Window closed');
      this.cancelAllSecondaryAsyncWorkflows('Window closed', {
        includePodcast: true,
        keepPodcastAutoGenerate: false
      });
      this.stopLiveFollowUpSession();
      if (this.ytThemeObserver) {
        this.ytThemeObserver.disconnect();
        this.ytThemeObserver = null;
      }
      this.cleanupWindowInteractions();
      this.stopTts();
      this.stopPodcastPlayback();
      this.abortPendingPodcastAudioRequests();
      this.stopVoiceRecognition();
      this.stopPodcastVoiceRecognition();
      if (this.currentJob) {
        this.currentJob.abort();
      }
      this.minimize(true);
      if (this.dockTab) {
        this.dockTab.remove();
        this.dockTab = null;
      }
      activeWindows.delete(this.videoId);
      if (activeWindows.size === 0 && windowMonitorTimer) {
        clearInterval(windowMonitorTimer);
        windowMonitorTimer = null;
      }
      if (!fromSync) {
        safeGmDelete('win:' + this.videoId);
        safeGmSet('sync_ping', { id: this.videoId, tab: TAB_ID, t: Date.now(), n: Math.random() }, { retryWithEviction: false });
      }
      updateDockHistoryTab();
    }

    applyWindowBounds(nextBounds, persist = false) {
      const clamped = clampWindowBounds(nextBounds, {
        width: window.innerWidth || 1280,
        height: window.innerHeight || 800
      });
      this.bounds = clamped;
      if (this.windowBox) {
        this.windowBox.style.left = `${clamped.left}px`;
        this.windowBox.style.top = `${clamped.top}px`;
        this.windowBox.style.width = `${clamped.width}px`;
        this.windowBox.style.height = `${clamped.height}px`;
      }
      this.updateAdaptiveLayout(clamped.width, clamped.height);
      if (persist) {
        setLastWindowBounds(clamped);
        this.commit(true);
      }
      return clamped;
    }

    resizeWindow(width, height) {
      const cur = this.bounds || computeDefaultWindowBounds({ width: window.innerWidth || 1280, height: window.innerHeight || 800 });
      return this.applyWindowBounds({ ...cur, width, height }, true);
    }

    updateAdaptiveLayout(widthOverride, heightOverride) {
      if (!this.windowBox) return;
      const width = Math.round(widthOverride || this.windowBox.clientWidth || this.bounds?.width || 900);
      const height = Math.round(heightOverride || this.windowBox.clientHeight || this.bounds?.height || 680);
      const flags = getAdaptiveWindowFlags(width, height);
      this.sizeTier = flags.tier;
      this.windowBox.classList.toggle('yt-win-compact', flags.isCompact);
      this.windowBox.classList.toggle('yt-win-medium', flags.isMedium);
      this.windowBox.classList.toggle('yt-win-wide', flags.isWide);
      this.windowBox.classList.toggle('yt-win-short', flags.isShort);
      this.windowBox.classList.toggle('yt-tts-compact', flags.compactTtsBar);
      this.windowBox.classList.toggle('yt-tts-narrow', width < 430);
      this.windowBox.setAttribute('data-size-tier', flags.tier);
      this.windowBox.setAttribute('data-short', flags.isShort ? 'true' : 'false');
      this.windowBox.setAttribute('data-compact-tts', flags.compactTtsBar ? 'true' : 'false');

      const optRow = this.windowBox.querySelector('.yt-options-row');
      const compactToggle = this.windowBox.querySelector('.yt-compact-options-btn');
      if (optRow) {
        if (flags.collapseOptionsRow) {
          optRow.classList.toggle('yt-options-collapsed', !this.compactOptionsOpen);
        } else {
          optRow.classList.remove('yt-options-collapsed');
        }
      }
      if (compactToggle) {
        compactToggle.style.display = flags.collapseOptionsRow ? 'inline-flex' : 'none';
        compactToggle.textContent = this.compactOptionsOpen ? 'Options ▴' : 'Options ▾';
      }
    }

    setupWindowInteractions(headerEl, winBox) {
      const cleanupBase = attachFloatingWindowInteractions({
        box: winBox,
        headerEl,
        initialBounds: this.bounds,
        minWidth: 340,
        minHeight: 300,
        ignoreSelector: 'button, a, input, select, .yt-win-header-btns, .yt-win-overflow-menu',
        getBounds: () => this.bounds,
        onFocus: () => this.focus(),
        onApplyBounds: (b) => {
          if (!this.windowBox || !this.isOpen) return;
          this.applyWindowBounds(b, false);
        },
        onSaveBounds: (b) => {
          this.bounds = b;
          setLastWindowBounds(b);
          this.commit(true);
        }
      });
      this._interactionCleanup.push(cleanupBase);

      if (typeof ResizeObserver !== 'undefined') {
        this._resizeObserver = new ResizeObserver((entries) => {
          for (const entry of entries) {
            const cw = Math.round(entry.contentRect.width);
            const ch = Math.round(entry.contentRect.height);
            if (cw > 0 && ch > 0) {
              this.updateAdaptiveLayout(cw, ch);
            }
          }
        });
        this._resizeObserver.observe(winBox);
      }
    }

    seekPlayer(seconds) {
      const clampedSec = Math.max(0, Math.floor(Number(seconds) || 0));
      this.lastSeekSeconds = clampedSec;
      const tsLabel = formatSecondsToTimestamp(clampedSec);

      // Seek active watch page video element when inspecting the same video
      try {
        const isWatchMatch =
          typeof window !== 'undefined' &&
          window.location?.pathname?.includes('/watch') &&
          window.location?.search?.includes(this.videoId);
        const videoEl = document.querySelector('video.html5-main-video, #movie_player video, video');
        if (videoEl && (isWatchMatch || videoEl.dataset?.videoId === this.videoId)) {
          videoEl.currentTime = clampedSec;
        }
      } catch (_) {}

      if (this.transcriptCues && this.transcriptCues.length > 0) {
        const cueIdx = findTranscriptCueIndexForSeconds(this.transcriptCues, clampedSec);
        if (cueIdx >= 0 && this.transcriptCues[cueIdx]) {
          this.highlightActiveTranscriptLine(this.transcriptCues[cueIdx]);
        }
      }

      if (this.playerSlot) {
        this.playerSlot.style.display = 'block';
        clearEl(this.playerSlot);

        const seekBadge = h(
          'div',
          {
            className: 'yt-player-seek-badge',
            'data-seek-sec': String(clampedSec)
          },
          `Jumped to ${tsLabel}`
        );

        const closePlayer = h(
          'button',
          {
            className: 'yt-player-close-btn',
            title: 'Close player',
            onclick: () => this.stopPlayer()
          },
          iconClose(16)
        );

        const iframe = h('iframe', {
          src: `https://www.youtube.com/embed/${encodeURIComponent(this.videoId)}?start=${clampedSec}&autoplay=1&rel=0`,
          className: 'yt-player-iframe',
          referrerpolicy: 'strict-origin-when-cross-origin',
          allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share',
          allowfullscreen: true
        });

        this.playerIframe = iframe;
        this.playerSlot.appendChild(seekBadge);
        this.playerSlot.appendChild(closePlayer);
        this.playerSlot.appendChild(iframe);
      }

      if (this.bodyEl) {
        const chBtns = Array.from(this.bodyEl.querySelectorAll('.yt-chapter-btn'));
        let activeChBtn = null;
        for (const btn of chBtns) {
          const chSec = Number(btn.getAttribute('data-chapter-sec') || '0');
          if (chSec <= clampedSec) activeChBtn = btn;
        }
        chBtns.forEach((btn) => {
          btn.classList.toggle('active', btn === activeChBtn);
        });
      }

      this.showTtsFeedback(`⏱ Jumped to ${tsLabel}`);
      announceLive(`Jumped to ${tsLabel}`);
    }

    stopPlayer() {
      if (this.playerSlot) {
        clearEl(this.playerSlot);
        this.playerSlot.style.display = 'none';
      }
      this.playerIframe = null;
    }

    showModal() {
      if (this.closed) return;
      this.cleanupWindowInteractions();
      if (this.modalScrim) this.modalScrim.remove();

      this.isOpen = true;
      const clamped = clampWindowBounds(
        this.bounds || computeDefaultWindowBounds({ width: window.innerWidth || 1280, height: window.innerHeight || 800 }),
        { width: window.innerWidth || 1280, height: window.innerHeight || 800 }
      );
      this.bounds = clamped;

      const scrim = h('div', {
        className: 'yt-modal-scrim yt-floating-scrim',
        style: `z-index: ${computeTieredOverlayZIndex('floating_window', this.zIndex || 1, 'userscript')};`
      });

      const winBox = h('div', {
        className: `yt-window-box yt-floating-window ${maximizedWindow === this ? 'focused' : ''} ${this.readabilityMode ? 'yt-readability-active yt-theme-' + this.readabilityTheme : ''}`,
        'data-video-id': this.videoId,
        style: `left:${clamped.left}px;top:${clamped.top}px;width:${clamped.width}px;height:${clamped.height}px;`,
        onwheel: (e) => e.stopPropagation()
      });
      this.windowBox = winBox;
      this.el = winBox;

      // 1. Header
      const header = this.buildHeader();
      this.headerEl = header;
      winBox.appendChild(header);

      // 2. Toolbar
      const toolbar = this.buildToolbar();
      this.toolbarEl = toolbar;
      winBox.appendChild(toolbar);

      // 3. Advanced panel
      const advPanel = this.buildAdvancedPanel();
      this.advPanelEl = advPanel;
      winBox.appendChild(advPanel);

      // 4. In-window player slot
      const playerSlot = h('div', { className: 'yt-player-slot', style: 'display:none;' });
      this.playerSlot = playerSlot;
      winBox.appendChild(playerSlot);

      // 5. Body
      const body = h('div', { className: 'yt-window-body' });
      this.bodyEl = body;
      winBox.appendChild(body);

      // 6. Composer pinned below body
      const composer = this.buildComposer();
      this.composerWrapEl = composer;
      winBox.appendChild(composer);

      this.setupWindowInteractions(header, winBox);
      scrim.appendChild(winBox);
      modalsContainer.appendChild(scrim);
      this.modalScrim = scrim;

      this.updateAdaptiveLayout(clamped.width, clamped.height);
      this.focus();
      this._lastBodyRenderSig = '';
      this.renderBody();
      if (this.ttsState !== 'idle') {
        if (this.mode === 'transcript' && this.currentSpeakingCue) {
          this.highlightActiveTranscriptLine(this.currentSpeakingCue);
        }
        this.updateTtsUI();
      }
    }

    openHeaderOverflowMenu(anchorEl) {
      if (this.winOverflowMenuEl) {
        this.closeWindowPopovers({ restoreFocus: false });
        return;
      }
      this.closeWindowPopovers({ restoreFocus: false });
      this._overflowTriggerEl = anchorEl || null;

      const menu = h('div', {
        className: 'yt-win-overflow-menu',
        onclick: (e) => e.stopPropagation()
      });

      const addItem = (iconNode, label, onClick) => {
        const item = h(
          'button',
          {
            className: 'yt-export-item',
            onclick: () => {
              this.closeWindowPopovers({ restoreFocus: false });
              onClick();
            }
          },
          iconNode,
          h('span', { className: 'yt-export-item-title' }, label)
        );
        menu.appendChild(item);
      };

      addItem(iconGear(15), 'Settings & Appearance', () => openSettingsDialog(() => this.renderAll()));
      addItem(iconExport(15), 'Export (.txt / .pdf / .json / .md)', () => this.openExportMenu(anchorEl));
      addItem(iconHistory(15), 'Previous summaries (History)', () => openHistoryDialog());
      addItem(iconCopy(15), 'Copy video URL', () => {
        const videoUrl = safeWatchUrl(this.videoId);
        if (videoUrl) copyTextSafely(videoUrl);
      });
      addItem(iconExternal(15), 'Open video in new tab', () => {
        openSafeExternalWindow(window, safeWatchUrl(this.videoId));
      });

      const rect = anchorEl.getBoundingClientRect();
      const parentRect = (this.windowBox || document.body).getBoundingClientRect();
      menu.style.top = `${rect.bottom - parentRect.top + 6}px`;
      menu.style.right = `${Math.max(8, parentRect.right - rect.right)}px`;

      const closeHandler = (e) => {
        if (!menu.contains(e.target) && e.target !== anchorEl) {
          this.closeWindowPopovers({ restoreFocus: false });
        }
      };
      this._overflowCloseHandler = closeHandler;
      this._overflowMenuTimer = setTimeout(() => {
        this._overflowMenuTimer = null;
        if (this.winOverflowMenuEl === menu) {
          document.addEventListener('click', closeHandler, true);
        }
      }, 30);

      (this.windowBox || modalsContainer).appendChild(menu);
      this.winOverflowMenuEl = menu;
    }

    syncHeaderTitleDom() {
      if (this.title && this.title !== this._lastHeaderDisplayTitle) {
        if (this.titleDisplayMode === 'ai' && this.aiTitle && this.title !== this.aiTitle) {
          this.aiTitle = this.title;
        } else if (this.title !== this.aiTitle) {
          this.originalTitle = this.title;
        }
      }
      const rawAi = this.aiTitle || getCachedAltTitle(this.videoId) || '';
      const resolvedAi = rawAi ? applyAiMadePrefix(rawAi, false) : rawAi;
      if (resolvedAi && resolvedAi !== this.aiTitle) this.aiTitle = resolvedAi;
      const state = resolveSummaryWindowDisplayTitle({
        mode: this.titleDisplayMode,
        aiTitle: resolvedAi,
        originalTitle: this.originalTitle,
        fallbackTitle: this.title
      });
      this._lastHeaderDisplayTitle = state.displayTitle;
      this.title = state.displayTitle;
      const linkEl = this.windowBox?.querySelector('.yt-win-title-link, .yt-win-title');
      if (linkEl) {
        linkEl.textContent = state.displayTitle;
        linkEl.title = safeWatchUrl(this.videoId)
          ? `${state.displayTitle} (Open video in new tab)`
          : state.displayTitle;
      }
      const switchBtn = this.windowBox?.querySelector('.yt-win-title-switch-btn');
      if (switchBtn) {
        clearEl(switchBtn);
        switchBtn.appendChild(iconSync(13));
        const label = this.titleSwitching ? '…' : state.mode === 'ai' ? 'Orig' : 'AI';
        switchBtn.appendChild(h('span', {}, label));
        switchBtn.classList.toggle('active-ai', state.mode === 'ai');
        switchBtn.disabled = Boolean(this.titleSwitching);
        switchBtn.title = state.mode === 'ai'
          ? `Showing AI descriptive title — click to switch to original: "${this.originalTitle}"`
          : state.hasAiTitle
            ? `Showing original title — click to switch to AI title: "${this.aiTitle}"`
            : 'Showing original title — click to generate and switch to AI descriptive title';
      }
      const regenBtn = this.windowBox?.querySelector('.yt-win-title-regen-btn');
      if (regenBtn) {
        regenBtn.disabled = Boolean(this.titleSwitching);
        regenBtn.classList.toggle('loading', Boolean(this.titleSwitching));
      }
      this.renderDockTab();
    }

    async regenerateHeaderTitle() {
      if (this.closed || !this.videoId) return null;
      const targetVideoId = this.videoId;
      const opSeq = (this._headerTitleOpSeq = (this._headerTitleOpSeq || 0) + 1);
      const isHeaderOpCurrent = () =>
        Boolean(!this.closed && this.videoId === targetVideoId && this._headerTitleOpSeq === opSeq);

      deleteCachedAltTitle(targetVideoId);
      invalidateFrameSelectionCacheForVideo(targetVideoId);
      this._regenTitleSeq = (this._regenTitleSeq || 0) + 1;
      this.aiTitle = '';
      this.titleSwitching = true;
      this.syncHeaderTitleDom();
      try {
        const gen = await generateAlternativeTitle(targetVideoId, this.originalTitle, {
          bypassCache: true,
          variantIndex: this._regenTitleSeq
        });
        if (!isHeaderOpCurrent()) return null;
        if (gen) {
          this.aiTitle = gen;
          this.titleDisplayMode = 'ai';
          this.commit(true);
          if (typeof document !== 'undefined') {
            document.querySelectorAll(`[data-ytais-video-id="${targetVideoId}"]`).forEach((card) => {
              if (card.dataset?.ytaisVideoId !== targetVideoId) return;
              card._aiTitle = gen;
              const titleEl = typeof getCardTitleElement === 'function' ? getCardTitleElement(card) : null;
              if (titleEl && card._currentTitleMode === 'ai' && typeof setCardTitleText === 'function') {
                setCardTitleText(card, titleEl, gen);
              }
            });
          }
          announceLive('Regenerated AI video title');
          return gen;
        } else {
          showGlobalToast('AI title unavailable — summarize video or add an API key first');
        }
      } catch (err) {
        if (!isHeaderOpCurrent()) return null;
        if (!isAbortError(err)) {
          showGlobalToast('Could not regenerate AI title right now');
        }
      } finally {
        if (this._headerTitleOpSeq === opSeq) {
          this.titleSwitching = false;
          if (!this.closed) this.syncHeaderTitleDom();
        }
      }
      return null;
    }

    async toggleHeaderTitleMode() {
      if (this.closed || !this.videoId) return;
      const targetVideoId = this.videoId;
      const cachedAi = this.aiTitle || getCachedAltTitle(targetVideoId) || '';
      if (cachedAi && !this.aiTitle) this.aiTitle = cachedAi;

      const cur = resolveSummaryWindowDisplayTitle({
        mode: this.titleDisplayMode,
        aiTitle: this.aiTitle,
        originalTitle: this.originalTitle,
        fallbackTitle: this.title
      });

      if (cur.mode === 'ai') {
        this._headerTitleOpSeq = (this._headerTitleOpSeq || 0) + 1;
        this.titleSwitching = false;
        this.titleDisplayMode = 'original';
        this.syncHeaderTitleDom();
        this.commit(true);
        return;
      }

      if (this.aiTitle) {
        this._headerTitleOpSeq = (this._headerTitleOpSeq || 0) + 1;
        this.titleSwitching = false;
        this.titleDisplayMode = 'ai';
        this.syncHeaderTitleDom();
        this.commit(true);
        return;
      }

      const opSeq = (this._headerTitleOpSeq = (this._headerTitleOpSeq || 0) + 1);
      const isHeaderOpCurrent = () =>
        Boolean(!this.closed && this.videoId === targetVideoId && this._headerTitleOpSeq === opSeq);

      this.titleSwitching = true;
      this.syncHeaderTitleDom();
      try {
        const gen = await generateAlternativeTitle(targetVideoId, this.originalTitle);
        if (!isHeaderOpCurrent()) return;
        if (gen) {
          this.aiTitle = gen;
          this.titleDisplayMode = 'ai';
          this.commit(true);
        } else {
          showGlobalToast('AI title unavailable — summarize video or add an API key first');
        }
      } catch (err) {
        if (!isHeaderOpCurrent()) return;
        if (!isAbortError(err)) {
          showGlobalToast('Could not generate AI title right now');
        }
      } finally {
        if (this._headerTitleOpSeq === opSeq) {
          this.titleSwitching = false;
          if (!this.closed) this.syncHeaderTitleDom();
        }
      }
    }

    buildHeader() {
      const header = h('div', { className: 'yt-win-header', title: 'Drag header to move window' });
      const titleCol = h('div', { className: 'yt-win-title-col' });
      const titleRow = h('div', { className: 'yt-win-title-row' });
      if (this.title && this.title !== this._lastHeaderDisplayTitle) {
        if (this.titleDisplayMode === 'ai' && this.aiTitle && this.title !== this.aiTitle) {
          this.aiTitle = this.title;
        } else if (this.title !== this.aiTitle) {
          this.originalTitle = this.title;
        }
      }
      const rawAi = this.aiTitle || getCachedAltTitle(this.videoId) || '';
      const resolvedAi = rawAi ? applyAiMadePrefix(rawAi, false) : rawAi;
      if (resolvedAi && resolvedAi !== this.aiTitle) this.aiTitle = resolvedAi;
      const titleState = resolveSummaryWindowDisplayTitle({
        mode: this.titleDisplayMode,
        aiTitle: resolvedAi,
        originalTitle: this.originalTitle,
        fallbackTitle: this.title
      });
      this._lastHeaderDisplayTitle = titleState.displayTitle;
      this.title = titleState.displayTitle;
      const safeTitleWatchUrl = safeWatchUrl(this.videoId);
      const titleEl = safeTitleWatchUrl
        ? h(
            'a',
            {
              className: 'yt-win-title yt-win-title-link',
              href: safeTitleWatchUrl,
              target: '_blank',
              rel: 'noopener noreferrer',
              title: `${titleState.displayTitle} (Open video in new tab)`
            },
            titleState.displayTitle
          )
        : h(
            'span',
            {
              className: 'yt-win-title',
              title: titleState.displayTitle
            },
            titleState.displayTitle
          );
      const titleSwitchBtn = h(
        'button',
        {
          type: 'button',
          className: `yt-win-title-switch-btn ${titleState.mode === 'ai' ? 'active-ai' : ''}`,
          'aria-label': titleState.mode === 'ai' ? 'Switch to original video title' : 'Switch to AI-generated title',
          title:
            titleState.mode === 'ai'
              ? `Showing AI title — click for original: "${this.originalTitle}"`
              : titleState.hasAiTitle
                ? `Showing original title — click for AI: "${this.aiTitle}"`
                : 'Generate & switch to AI descriptive title',
          onclick: (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.toggleHeaderTitleMode();
          }
        },
        iconSync(13),
        h('span', {}, this.titleSwitching ? '…' : titleState.mode === 'ai' ? 'Orig' : 'AI')
      );
      const titleRegenBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-win-title-regen-btn',
          'aria-label': 'Regenerate AI video title',
          title: 'Regenerate AI video title',
          onclick: (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.regenerateHeaderTitle();
          }
        },
        iconRefresh(13)
      );
      const statusLine = h('div', { className: 'yt-win-status-line' });
      this.statusLineEl = statusLine;
      const headerTtsProgressFill = h('div', { className: 'yt-header-tts-progress-fill', style: 'width:0%;' });
      const headerTtsProgressBar = h(
        'div',
        {
          className: 'yt-header-tts-progress-track',
          role: 'progressbar',
          'aria-label': 'Translated transcript TTS progress',
          'aria-valuemin': '0',
          'aria-valuemax': '0',
          'aria-valuenow': '0'
        },
        headerTtsProgressFill
      );
      const headerTtsProgressLabel = h('span', { className: 'yt-header-tts-progress-label' }, '0/0');
      const headerTtsProgressWrap = h(
        'div',
        {
          className: 'yt-header-tts-progress',
          style: 'display:none;',
          'data-testid': 'header-translated-tts-progress'
        },
        headerTtsProgressBar,
        headerTtsProgressLabel
      );
      this.headerTtsProgressWrap = headerTtsProgressWrap;
      this.headerTtsProgressBarEl = headerTtsProgressBar;
      this.headerTtsProgressFillEl = headerTtsProgressFill;
      this.headerTtsProgressLabelEl = headerTtsProgressLabel;
      titleRow.appendChild(titleEl);
      titleRow.appendChild(titleSwitchBtn);
      titleRow.appendChild(titleRegenBtn);
      titleCol.appendChild(titleRow);
      titleCol.appendChild(statusLine);
      titleCol.appendChild(headerTtsProgressWrap);

      const btnGroup = h('div', { className: 'yt-win-header-btns' });

      const readabilityBtn = h(
        'button',
        {
          className: `yt-win-btn yt-win-readability-btn ${this.readabilityMode ? 'active' : ''}`,
          title: this.readabilityMode
            ? 'Exit Readability Mode (Return to standard interactive view)'
            : 'Readability Mode (Clean, centered distraction-free reader)',
          onclick: () => this.toggleReadability()
        },
        iconBook(18)
      );
      this.headerReadabilityBtn = readabilityBtn;

      const settingsBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-settings-btn',
          title: 'Settings, Theme & Typography Formatting',
          'aria-label': 'Settings',
          onclick: (e) => {
            e.stopPropagation();
            openSettingsDialog(() => this.renderAll());
          }
        },
        iconGear(18)
      );

      const exportBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-export-btn yt-win-secondary-btn',
          title: 'Export summary / transcript (.txt, .pdf, or .json)',
          onclick: (e) => {
            e.stopPropagation();
            this.openExportMenu(exportBtn);
          }
        },
        iconExport(18)
      );

      const historyBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-history-btn yt-win-secondary-btn',
          title: 'Browse previous summaries (History)',
          onclick: () => openHistoryDialog()
        },
        iconHistory(18)
      );

      const copyUrlBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-copy-btn yt-win-secondary-btn',
          title: 'Copy video URL',
          onclick: () => {
            const videoUrl = safeWatchUrl(this.videoId);
            if (!videoUrl) return;
            copyTextSafely(videoUrl);
            copyUrlBtn.classList.add('copied');
            clearEl(copyUrlBtn);
            copyUrlBtn.appendChild(iconCheck(18));
            copyUrlBtn.title = 'Copied video URL!';
            setTimeout(() => {
              copyUrlBtn.classList.remove('copied');
              clearEl(copyUrlBtn);
              copyUrlBtn.appendChild(iconCopy(18));
              copyUrlBtn.title = 'Copy video URL';
            }, 1800);
          }
        },
        iconCopy(18)
      );

      const openUrlBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-open-btn yt-win-secondary-btn',
          title: 'Open video in new tab',
          onclick: () => {
            openSafeExternalWindow(window, safeWatchUrl(this.videoId));
          }
        },
        iconExternal(18)
      );

      const overflowBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-overflow-btn',
          title: 'More actions',
          'aria-label': 'More window actions',
          onclick: (e) => {
            e.stopPropagation();
            this.openHeaderOverflowMenu(overflowBtn);
          }
        },
        iconMoreVert(18)
      );

      const minBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-min-btn',
          title: 'Minimize (Esc)',
          onclick: () => this.minimize()
        },
        iconMinimize(20)
      );
      const closeBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-close-btn',
          title: 'Close window',
          onclick: () => this.close()
        },
        iconClose(20)
      );

      btnGroup.appendChild(readabilityBtn);
      btnGroup.appendChild(settingsBtn);
      btnGroup.appendChild(exportBtn);
      btnGroup.appendChild(historyBtn);
      btnGroup.appendChild(copyUrlBtn);
      btnGroup.appendChild(openUrlBtn);
      btnGroup.appendChild(overflowBtn);
      btnGroup.appendChild(minBtn);
      btnGroup.appendChild(closeBtn);

      const dragGrip = h(
        'button',
        {
          className: 'yt-win-drag-grip',
          type: 'button',
          tabindex: '0',
          'aria-label': 'Move summary window with arrow keys',
          title: 'Drag or press Arrow keys (Shift for larger steps) to move window'
        },
        iconDragGrip(16)
      );

      header.appendChild(dragGrip);
      header.appendChild(titleCol);
      header.appendChild(btnGroup);
      this.renderStatus();
      return header;
    }

    renderStatus() {
      if (!this.statusLineEl) return;

      let text = 'Idle';
      if (this.status === 'loading') {
        text = this.owner === TAB_ID ? (this.phase || 'Working…') : 'Working in another tab…';
      } else if (this.status === 'done') {
        text = this.cacheDate ? `Cached from ${new Date(this.cacheDate).toLocaleDateString()}` : 'Completed';
      } else if (this.status === 'error') {
        text = `Error: ${this.errMsg}`;
      }
      if (this.statusLineEl.textContent !== text) {
        this.statusLineEl.textContent = text;
      }
      this.updateHeaderTranslatedTtsProgress();
      this.renderDockTab();
    }

    updateHeaderTranslatedTtsProgress() {
      if (!this.headerTtsProgressWrap || !this.headerTtsProgressBarEl || !this.headerTtsProgressFillEl || !this.headerTtsProgressLabelEl) {
        return;
      }
      const prog = computeTranslatedTranscriptTtsProgress({
        mode: this.mode,
        translationActive: this.translationActive,
        translatedText: this.translatedText,
        ttsStatus: this.ttsState,
        activeLineIndex: typeof this.currentSpeakingCue?.lineIndex === 'number' ? this.currentSpeakingCue.lineIndex : null,
        activeTimestamp: this.currentSpeakingCue?.tsStr || null,
        cues: this.mode === 'transcript' && this.translationActive && Array.isArray(this.transcriptCues) && this.transcriptCues.length > 0 ? this.transcriptCues : null,
        targetLanguage: this.translatedLang || this.translateTargetLang,
        skipSilence: this.skipSilence !== false
      });
      if (!prog.visible) {
        this.headerTtsProgressWrap.style.display = 'none';
        return;
      }
      this.headerTtsProgressWrap.style.display = 'flex';
      this.headerTtsProgressWrap.setAttribute('data-tts-status', String(this.ttsState || 'idle'));
      this.headerTtsProgressWrap.setAttribute('data-current-segment', String(prog.currentSegment));
      this.headerTtsProgressWrap.setAttribute('data-total-segments', String(prog.totalSegments));
      this.headerTtsProgressWrap.setAttribute('data-progress-percent', String(prog.percent));
      this.headerTtsProgressWrap.classList.toggle('playing', prog.isPlaying);
      this.headerTtsProgressWrap.classList.toggle('paused', prog.isPaused);
      this.headerTtsProgressBarEl.setAttribute('aria-label', prog.ariaLabel);
      this.headerTtsProgressBarEl.setAttribute('aria-valuemax', String(prog.totalSegments));
      this.headerTtsProgressBarEl.setAttribute('aria-valuenow', String(prog.currentSegment));
      this.headerTtsProgressBarEl.setAttribute(
        'aria-valuetext',
        `${prog.currentSegment} of ${prog.totalSegments} segments (${prog.percent}%)`
      );
      this.headerTtsProgressFillEl.style.width = `${prog.percent}%`;
      this.headerTtsProgressLabelEl.textContent = `${prog.summaryText} · ${prog.percent}%`;
    }
