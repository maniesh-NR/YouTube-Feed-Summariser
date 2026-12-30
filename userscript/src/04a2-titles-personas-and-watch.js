  function normalizeAltTitleMode(val) {
    if (val === false) return 'off';
    if (val === true) return 'on';
    const s = String(val ?? '').trim().toLowerCase();
    if (s === 'off' || s === 'false' || s === 'disabled') return 'off';
    if (s === 'manual' || s === 'click' || s === 'on_demand') return 'manual';
    return 'on';
  }

  function getAltTitlesEnabled() {
    return Boolean(GM_getValue('alt_titles_enabled', true));
  }

  function getAltTitleMode() {
    const stored = GM_getValue('alt_title_mode', null);
    if (stored === null || stored === undefined || stored === '') {
      return getAltTitlesEnabled() ? 'on' : 'off';
    }
    return normalizeAltTitleMode(stored);
  }

  function setAltTitleMode(mode) {
    const normalized = normalizeAltTitleMode(mode);
    safeGmSet('alt_title_mode', normalized, { retryWithEviction: false });
    safeGmSet('alt_titles_enabled', normalized !== 'off', { retryWithEviction: false });
    if (shadowRoot) {
      const altCheckboxes = shadowRoot.querySelectorAll('.yt-alt-titles-setting-checkbox');
      for (const cb of altCheckboxes) {
        cb.checked = normalized === 'on';
      }
      const modeBtns = shadowRoot.querySelectorAll('.yt-alt-title-mode-btn');
      for (const btn of modeBtns) {
        const isAct = btn.getAttribute('data-alt-title-mode') === normalized;
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
      }
    }
    if (typeof refreshAllFeedCardTitles === 'function') {
      refreshAllFeedCardTitles();
    }
    return normalized;
  }

  function setAltTitlesEnabled(val) {
    const enabled = Boolean(val);
    safeGmSet('alt_titles_enabled', enabled, { retryWithEviction: false });
    safeGmSet('alt_title_mode', enabled ? 'on' : 'off', { retryWithEviction: false });
    if (shadowRoot) {
      const altCheckboxes = shadowRoot.querySelectorAll('.yt-alt-titles-setting-checkbox');
      for (const cb of altCheckboxes) {
        cb.checked = enabled;
      }
      const modeBtns = shadowRoot.querySelectorAll('.yt-alt-title-mode-btn');
      for (const btn of modeBtns) {
        const isAct = btn.getAttribute('data-alt-title-mode') === (enabled ? 'on' : 'off');
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
      }
    }
    if (typeof refreshAllFeedCardTitles === 'function') {
      refreshAllFeedCardTitles();
    }
  }

  // --- FEAT-01: Interactive Timestamp Helpers ---
  function parseTimestampToSeconds(tsStr) {
    const parts = String(tsStr || '').replace(/[\[\]]/g, '').trim().split(':').map(Number);
    if (parts.some((n) => !Number.isFinite(n))) return 0;
    if (parts.length === 3) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    if (parts.length === 2) {
      return parts[0] * 60 + parts[1];
    }
    return 0;
  }

  function formatSecondsToTimestamp(seconds) {
    const clamped = Math.max(0, Math.floor(Number(seconds) || 0));
    const h = Math.floor(clamped / 3600);
    const m = Math.floor((clamped % 3600) / 60);
    const s = clamped % 60;
    const sStr = s < 10 ? `0${s}` : `${s}`;
    if (h > 0) {
      const mStr = m < 10 ? `0${m}` : `${m}`;
      return `${h}:${mStr}:${sStr}`;
    }
    const mStr = m < 10 ? `0${m}` : `${m}`;
    return `${mStr}:${sStr}`;
  }

  function findTranscriptCueIndexForSeconds(cues, targetSec) {
    if (!Array.isArray(cues) || cues.length === 0 || !Number.isFinite(targetSec)) return -1;
    const clamped = Math.max(0, Math.floor(targetSec));
    let bestIdx = 0;
    for (let i = 0; i < cues.length; i++) {
      if (cues[i].startSec <= clamped) {
        bestIdx = i;
      } else {
        break;
      }
    }
    return bestIdx;
  }

  // --- FEAT-02: Per-Channel Auto-Title Allow/Exempt Rules ---
  function normalizeChannelRuleKey(channelName) {
    const cleaned = String(channelName || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
    if (!cleaned || cleaned === '__proto__' || cleaned === 'constructor' || cleaned === 'prototype') {
      return '';
    }
    return cleaned;
  }

  function normalizeChannelTitleRules(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
      const key = normalizeChannelRuleKey(k);
      if (!key) continue;
      if (v === 'exempt' || v === 'force_ai') {
        out[key] = v;
      }
    }
    return out;
  }

  function getChannelTitleRules() {
    return normalizeChannelTitleRules(GM_getValue('channel_title_rules', {}));
  }

  function setChannelTitleRule(channelName, rule) {
    const next = getChannelTitleRules();
    const key = normalizeChannelRuleKey(channelName);
    if (!key) return next;
    if (rule === 'exempt' || rule === 'force_ai') {
      next[key] = rule;
    } else {
      delete next[key];
    }
    safeGmSet('channel_title_rules', next, { retryWithEviction: false });
    if (typeof refreshAllFeedCardTitles === 'function') {
      refreshAllFeedCardTitles();
    }
    return next;
  }

  function resolveAutoTitleDecision(options) {
    const opts = options || {};
    const key = normalizeChannelRuleKey(opts.channelName || '');
    const rule = (key && opts.channelRules && opts.channelRules[key]) || 'default';
    const globalMode =
      opts.altTitleMode !== undefined
        ? normalizeAltTitleMode(opts.altTitleMode)
        : opts.altTitlesEnabled === false
        ? 'off'
        : 'on';
    const effectiveHasDeArrow = Boolean(opts.hasDeArrowTitle && !opts.dearrowSameAsOriginal);

    if (opts.manualOverride === 'ai') {
      return { mode: 'ai', rule, shouldAutoFetchAi: true };
    }
    if (opts.manualOverride === 'dearrow') {
      return { mode: opts.hasDeArrowTitle ? 'dearrow' : 'original', rule, shouldAutoFetchAi: false };
    }
    if (opts.manualOverride === 'original') {
      return { mode: 'original', rule, shouldAutoFetchAi: false };
    }

    if (rule === 'exempt') {
      if (opts.isMusic) return { mode: 'music', rule, shouldAutoFetchAi: false };
      return { mode: opts.hasDeArrowTitle ? 'dearrow' : 'original', rule, shouldAutoFetchAi: false };
    }

    if (rule === 'force_ai' && globalMode === 'on') {
      return { mode: 'ai', rule, shouldAutoFetchAi: true };
    }

    if (opts.isMusic) {
      return { mode: 'music', rule, shouldAutoFetchAi: false };
    }
    if (effectiveHasDeArrow) {
      return { mode: 'dearrow', rule, shouldAutoFetchAi: false };
    }
    if (globalMode !== 'on') {
      return { mode: opts.hasDeArrowTitle ? 'dearrow' : 'original', rule, shouldAutoFetchAi: false };
    }
    return { mode: 'ai', rule, shouldAutoFetchAi: true };
  }

  // --- FEAT-03: Summary Persona & Output Format Presets ---
  const SUMMARY_PERSONA_PRESETS = {
    executive: {
      id: 'executive',
      label: 'Executive Brief',
      shortLabel: 'Executive',
      description: 'High-signal thesis, core takeaways, and concise bottom-line verdict.',
      systemDirective:
        'Adopt an Executive Brief persona: lead with the bottom-line thesis, eliminate filler, and isolate the top 3-5 high-leverage insights.',
      promptAppendix: ''
    },
    technical: {
      id: 'technical',
      label: 'Deep Technical / Code',
      shortLabel: 'Technical',
      description: 'Architecture mechanics, APIs/commands, equations, benchmarks, and edge cases.',
      systemDirective:
        'Adopt a Principal Systems Engineer persona: preserve exact formulas, metrics, code/CLI patterns, architecture trade-offs, and quantitative bounds without oversimplification.',
      promptAppendix:
        '\nFormat emphasis (Deep Technical / Code): Include "## Technical architecture & mechanics" with concrete formulas, parameters, code or protocol specifics, and trade-offs.'
    },
    quiz: {
      id: 'quiz',
      label: 'Study Quiz & Flashcards',
      shortLabel: 'Study Quiz',
      description: 'Concept recap plus active-recall self-test questions with concise answers.',
      systemDirective:
        'Adopt an Interactive Tutor persona: explain core mental models clearly and finish with active-recall flashcards and conceptual check questions.',
      promptAppendix:
        '\nFormat emphasis (Study Quiz & Flashcards): Include a "## Study Flashcards & Self-Test" section with 4 focused Q&A pairs covering the hardest concepts in the video.'
    },
    chronological: {
      id: 'chronological',
      label: 'Chronological Timeline',
      shortLabel: 'Timeline',
      description: 'Strict time-indexed walkthrough with [MM:SS] markers for rapid chapter navigation.',
      systemDirective:
        'Adopt a Chronological Indexer persona: trace the video sequentially from opening premise to conclusion with explicit [MM:SS] markers on every topic shift.',
      promptAppendix:
        '\nFormat emphasis (Chronological Timeline): Structure the walkthrough strictly in chronological [MM:SS] order so every transition has an accurate clickable timestamp.'
    }
  };

  function normalizeSummaryPersona(raw) {
    if (raw === 'technical' || raw === 'quiz' || raw === 'chronological' || raw === 'executive') {
      return raw;
    }
    return 'executive';
  }

  function getDefaultSummaryPersona() {
    return normalizeSummaryPersona(GM_getValue('summary_persona', 'executive'));
  }

  function setDefaultSummaryPersona(persona) {
    const normalized = normalizeSummaryPersona(persona);
    safeGmSet('summary_persona', normalized, { retryWithEviction: false });
    if (shadowRoot) {
      shadowRoot.querySelectorAll('.yt-persona-select, .yt-settings-persona-select').forEach((sel) => {
        if (sel.value !== normalized) sel.value = normalized;
      });
    }
    return normalized;
  }

  function resolveSummaryPersonaInstruction(persona, transcriptMode = 'fast') {
    const safePersona = normalizeSummaryPersona(persona);
    const preset = SUMMARY_PERSONA_PRESETS[safePersona];
    const base =
      transcriptMode === 'deep'
        ? `You are an expert analytical researcher. Produce an exhaustive, deep, and highly detailed summary in English.\nProvide a thorough chronological walkthrough with precise timestamps [MM:SS] for every distinct topic change.\nDelve deeply into specific claims, quantitative figures, underlying mechanics, formulas, and arguments.\nInclude rich context, nuance, technical distinctions, and direct quotes where significant.\nEnsure comprehensive coverage so no important insight is omitted.`
        : `You are an expert executive summarizer. Produce an ultra-fast, high-signal, concise summary in English.\nPrioritize brevity, punchy takeaways, and rapid consumption (< 2 minutes reading time).\nFocus strictly on the core thesis and top 3-5 crucial insights.\nEliminate all filler, pleasantries, and tangential elaboration.\nDeliver maximum information density in the shortest reading time.`;
    if (safePersona === 'executive' && transcriptMode === 'fast') {
      return base;
    }
    return `${base}\n${preset.systemDirective}`;
  }

  function resolveSummaryPersonaPromptSuffix(persona) {
    const safePersona = normalizeSummaryPersona(persona);
    return SUMMARY_PERSONA_PRESETS[safePersona].promptAppendix;
  }

  function isVideoTaggedAiGenerated(videoId, cardEl = null) {
    if (cardEl && hasAiMadeBadgeInRoot(cardEl)) {
      if (videoId) setVideoAiMadeTag(videoId, true, { skipRetroSync: true });
      return true;
    }
    if (!videoId) return false;
    if (aiMadeMemoryCache.has(videoId)) return Boolean(aiMadeMemoryCache.get(videoId));
    const watchMeta = watchMetadataCache.get(videoId);
    if (watchMeta && watchMeta.isAiGenerated) {
      aiMadeMemoryCache.set(videoId, true);
      return true;
    }
    const stored = GM_getValue('ai_made:' + videoId, false);
    if (stored === true) {
      aiMadeMemoryCache.set(videoId, true);
      return true;
    }
    if (typeof document !== 'undefined') {
      const watchId = getCurrentWatchVideoId();
      if (watchId && watchId === videoId) {
        const watchMetaEl = document.querySelector('ytd-watch-metadata');
        if (watchMetaEl && hasAiMadeBadgeInRoot(watchMetaEl)) {
          setVideoAiMadeTag(videoId, true, { skipRetroSync: true });
          return true;
        }
      }
    }
    return false;
  }

  function extractVideoIdFromHref(href) {
    if (!href || typeof href !== 'string') return null;
    const watchMatch = /[?&]v=([a-zA-Z0-9_-]{8,32})/.exec(href);
    if (watchMatch) return watchMatch[1];
    const shortsMatch = /\/shorts\/([a-zA-Z0-9_-]{8,32})(?:[?&#/]|$)/.exec(href);
    if (shortsMatch) return shortsMatch[1];
    const liveMatch = /\/live\/([a-zA-Z0-9_-]{8,32})(?:[?&#/]|$)/.exec(href);
    if (liveMatch) return liveMatch[1];
    return null;
  }

  function getCurrentWatchVideoId() {
    if (typeof window === 'undefined' || !window.location) return '';
    const rawHref = `${window.location.pathname || ''}${window.location.search || ''}`;
    return extractVideoIdFromHref(rawHref) || '';
  }

  function getAiMadeIndex() {
    return normalizeIndexMap(safeGmGet('ai_made_index', {}));
  }

  function setVideoAiMadeTag(videoId, isAi = true, opts = {}) {
    if (!videoId || !isAi) return false;
    const prevVal = aiMadeMemoryCache.get(videoId) === true || safeGmGet('ai_made:' + videoId, false) === true;
    aiMadeMemoryCache.set(videoId, true);
    const writeRes = safeGmSet('ai_made:' + videoId, true, { excludeVideoId: videoId });
    if (writeRes.ok) {
      const nextIdx = Object.assign({}, getAiMadeIndex());
      nextIdx[videoId] = Date.now();
      const evicted = planBoundedEviction({
        index: nextIdx,
        maxEntries: MAX_AI_MADE_CACHE,
        skipKeys: [videoId]
      });
      for (const oldId of evicted.evicted) {
        aiMadeMemoryCache.delete(oldId);
        safeGmDelete('ai_made:' + oldId);
      }
      safeGmSet('ai_made_index', evicted.kept, { retryWithEviction: false });
    }
    if (watchMetadataCache.has(videoId)) {
      const curMeta = watchMetadataCache.get(videoId);
      if (curMeta && !curMeta.isAiGenerated) {
        watchMetadataCache.set(videoId, Object.assign({}, curMeta, { isAiGenerated: true }));
      }
    }
    if (opts && opts.skipRetroSync) return true;
    if (!prevVal) {
      const rawCached = altTitlesMemoryCache.get(videoId) || safeGmGet('alt_title:' + videoId, null);
      if (rawCached && typeof rawCached === 'string') {
        const cleaned = applyAiMadePrefix(rawCached, false);
        if (cleaned && cleaned !== rawCached) {
          setCachedAltTitle(videoId, cleaned);
        }
      }
    }
    if (typeof document !== 'undefined') {
      const cards = document.querySelectorAll(`[data-ytais-processed="true"][data-ytais-video-id="${videoId}"]`);
      for (const card of cards) {
        if (typeof syncCardAiSyntheticThumbLabel === 'function') {
          syncCardAiSyntheticThumbLabel(card, true);
        } else {
          card.dataset.ytaisAiMade = 'true';
        }
        if (card._aiTitle) {
          const nextTitle = applyAiMadePrefix(card._aiTitle, false);
          if (nextTitle && nextTitle !== card._aiTitle) {
            card._aiTitle = nextTitle;
            if (card._currentTitleMode === 'ai') {
              const titleEl = getCardTitleElement(card);
              if (titleEl) {
                setCardTitleText(card, titleEl, nextTitle);
                const isDeArrow = card.dataset.ytaisDearrow === 'true';
                const baseTitle = isDeArrow ? (card._dearrowTitle || card._originalTitle || '') : (card._originalTitle || '');
                titleEl.title = `[AI Summary Title] ${nextTitle} (${isDeArrow ? 'DeArrow' : 'Original'}: ${baseTitle})`;
              }
            }
          }
        }
      }
    }
    const win = activeWindows.get(videoId);
    if (win) {
      const candidateAi = win.aiTitle || getCachedAltTitle(videoId) || '';
      if (candidateAi) {
        const cleaned = applyAiMadePrefix(candidateAi, false);
        if (cleaned && cleaned !== win.aiTitle) {
          win.aiTitle = cleaned;
          win.syncHeaderTitleDom();
          win.commit(true);
        }
      }
    }
    return true;
  }

  function syncWatchPageAiMadeBadge() {
    if (typeof document === 'undefined') return false;
    const watchId = getCurrentWatchVideoId();
    if (!watchId) return false;
    const watchMetaEl = document.querySelector('ytd-watch-metadata');
    if (watchMetaEl && hasAiMadeBadgeInRoot(watchMetaEl)) {
      return setVideoAiMadeTag(watchId, true);
    }
    return false;
  }

  function getWatchPageTitleScope() {
    if (typeof document === 'undefined') return null;
    const watchMetaEl = document.querySelector('ytd-watch-metadata');
    if (!watchMetaEl) return null;
    const headingOrTitle =
      watchMetaEl.querySelector('#title h1') ||
      watchMetaEl.querySelector('h1.ytd-watch-metadata') ||
      watchMetaEl.querySelector('#title');
    if (!headingOrTitle) return null;
    return watchMetaEl.querySelector('#title') || headingOrTitle;
  }

  function getWatchPageWritableTitleEl(titleScope) {
    if (!titleScope) return null;
    const domInfo = getDeArrowDomElements(titleScope, true);
    if (domInfo.hasCbCustomTitle && !isElementHiddenForTitle(domInfo.cbCustomTitleEl) && domInfo.cbCustomTitleText) {
      return domInfo.cbCustomTitleEl;
    }
    return (
      domInfo.originalTitleEl ||
      titleScope.querySelector('h1 yt-formatted-string, h1 .yt-core-attributed-string, yt-formatted-string, h1') ||
      titleScope
    );
  }

  function setWatchPageTitleText(titleScope, targetEl, newText) {
    if (!titleScope || !targetEl) return;
    titleScope._ytaisMutatingTitle = true;
    titleScope._ytaisSelfMutatedTs = Date.now();
    try {
      setCardTitleText(null, targetEl, newText);
    } finally {
      titleScope._ytaisMutatingTitle = false;
      titleScope._ytaisSelfMutatedTs = Date.now();
    }
  }

  function revertWatchPageToNonAiTitle(titleScope) {
    if (!titleScope) return;
    titleScope._ytaisTitleOpSeq = (titleScope._ytaisTitleOpSeq || 0) + 1;
    titleScope._ytaisThumbOpSeq = (titleScope._ytaisThumbOpSeq || 0) + 1;
    const switchBtn = titleScope.querySelector('.yt-alt-title-btn');
    const regenBtn = titleScope.querySelector('.yt-regen-title-btn');
    if (switchBtn) switchBtn.classList.remove('loading');
    if (regenBtn) regenBtn.classList.remove('loading');

    const domInfo = getDeArrowDomElements(titleScope, true);
    const classification = inspectScopeDeArrowDom(titleScope, domInfo.originalTitleEl || titleScope, true);
    const isDeArrow = Boolean(titleScope.dataset?.ytaisDearrow === 'true' || classification.hasDeArrowTitle);

    if (isDeArrow) {
      titleScope.dataset.ytaisDearrow = 'true';
      const restoreDeArrowText = dedupeAdjacentTitleDuplicate(
        classification.detectedDeArrowTitle || titleScope._dearrowTitle || titleScope._originalTitle || ''
      );
      if (domInfo.cbCustomTitleEl) {
        titleScope._ytaisMutatingTitle = true;
        titleScope._ytaisSelfMutatedTs = Date.now();
        try {
          if (domInfo.cbCustomTitleEl.style?.display === 'none') {
            domInfo.cbCustomTitleEl.style.display = '';
          }
          if (domInfo.originalTitleEl && domInfo.originalTitleEl !== domInfo.cbCustomTitleEl) {
            domInfo.originalTitleEl.style.display = 'none';
          }
          if (domInfo.showOriginalImg) {
            domInfo.showOriginalImg.classList.remove('cbOriginalShown');
          }
          if (domInfo.showOriginalBtn && domInfo.showOriginalBtn.title?.includes('Show Formatted')) {
            domInfo.showOriginalBtn.title = 'Show Original Details';
          }
        } finally {
          titleScope._ytaisMutatingTitle = false;
          titleScope._ytaisSelfMutatedTs = Date.now();
        }
        if (restoreDeArrowText) {
          setWatchPageTitleText(titleScope, domInfo.cbCustomTitleEl, restoreDeArrowText);
        }
      } else {
        const target = getWatchPageWritableTitleEl(titleScope);
        if (target && restoreDeArrowText) {
          setWatchPageTitleText(titleScope, target, restoreDeArrowText);
        }
      }
      titleScope._userChoseAi = false;
      titleScope._currentTitleMode = 'dearrow';
      restoreOriginalThumbnailOnWatchPage(titleScope);
      if (switchBtn) updateSwitchButtonUI(switchBtn, 'dearrow', true);
      return;
    }

    const restoreOrig = dedupeAdjacentTitleDuplicate(titleScope._originalTitle || '');
    const target = domInfo.originalTitleEl || getWatchPageWritableTitleEl(titleScope);
    if (target && restoreOrig) {
      setWatchPageTitleText(titleScope, target, restoreOrig);
    }
    titleScope._userChoseAi = false;
    titleScope._currentTitleMode = 'original';
    restoreOriginalThumbnailOnWatchPage(titleScope);
    if (switchBtn) updateSwitchButtonUI(switchBtn, 'original', false);
  }

  function applyAiThumbnailToWatchPage(titleScope, frameResult) {
    if (!titleScope || !frameResult || typeof document === 'undefined') return null;
    titleScope._aiFrameSelection = frameResult;
    titleScope.dataset.ytaisThumbMode = 'video_frame';
    titleScope.dataset.ytaisThumbSource = frameResult.source || 'decision_model';
    titleScope.dataset.ytaisThumbTs = frameResult.tsStr || '';

    const videoId = titleScope.dataset?.ytaisWatchVideoId || getCurrentWatchVideoId();
    const cuedOverlay = document.querySelector('#movie_player .ytp-cued-thumbnail-overlay');
    if (cuedOverlay) {
      renderFrameOverlayInContainer(cuedOverlay, videoId, frameResult);
    }
    return frameResult;
  }

  function restoreOriginalThumbnailOnWatchPage(titleScope) {
    if (titleScope && titleScope.dataset) {
      delete titleScope.dataset.ytaisThumbMode;
      delete titleScope.dataset.ytaisThumbSource;
      delete titleScope.dataset.ytaisThumbTs;
    }
    if (typeof document !== 'undefined') {
      const cuedOverlay = document.querySelector('#movie_player .ytp-cued-thumbnail-overlay');
      if (cuedOverlay) {
        cuedOverlay
          .querySelectorAll('.yt-ai-frame-thumb-overlay, .yt-ai-frame-thumb-badge')
          .forEach((n) => n.remove());
        delete cuedOverlay.dataset.ytaisThumbMode;
        delete cuedOverlay.dataset.ytaisThumbSource;
        delete cuedOverlay.dataset.ytaisThumbTs;
      }
    }
  }

  async function applyPairedAiThumbnailForWatchPage(titleScope, videoId, origTitle, aiTitle, regenOptions = null) {
    if (!titleScope || !videoId) return null;
    const bypassCache = Boolean(regenOptions && regenOptions.bypassCache);
    const variantIndex = Math.max(0, Math.floor(Number(regenOptions && regenOptions.variantIndex) || 0));
    const thumbSeq = (titleScope._ytaisThumbOpSeq = (titleScope._ytaisThumbOpSeq || 0) + 1);
    if (!bypassCache && titleScope._aiFrameSelection && titleScope.dataset?.ytaisWatchVideoId === videoId) {
      if (titleScope._currentTitleMode === 'ai' && titleScope.isConnected) {
        applyAiThumbnailToWatchPage(titleScope, titleScope._aiFrameSelection);
      }
      return titleScope._aiFrameSelection;
    }
    const frameResult = await selectBestThumbnailFrame(videoId, origTitle, aiTitle, {
      bypassCache,
      variantIndex,
      signal: regenOptions?.signal || null
    });
    if (
      !titleScope.isConnected ||
      titleScope.dataset?.ytaisWatchVideoId !== videoId ||
      titleScope._currentTitleMode !== 'ai' ||
      titleScope._ytaisThumbOpSeq !== thumbSeq
    ) {
      return frameResult;
    }
    if (frameResult) {
      applyAiThumbnailToWatchPage(titleScope, frameResult);
    }
    return frameResult;
  }

  async function applyAiTitleToWatchPage(titleScope, forceManual = false, regenOptions = null) {
    if (!titleScope) return null;
    const videoId = titleScope.dataset?.ytaisWatchVideoId || getCurrentWatchVideoId();
    if (!videoId) return null;
    const targetVideoId = videoId;
    const opSeq = (titleScope._ytaisTitleOpSeq = (titleScope._ytaisTitleOpSeq || 0) + 1);
    const isWatchOpCurrent = () =>
      Boolean(
        titleScope &&
          titleScope.isConnected &&
          titleScope.dataset?.ytaisWatchVideoId === targetVideoId &&
          titleScope._ytaisTitleOpSeq === opSeq
      );

    const domInfo = getDeArrowDomElements(titleScope, true);
    const classification = inspectScopeDeArrowDom(titleScope, domInfo.originalTitleEl || titleScope, true);
    const isDeArrowCheck = Boolean(titleScope.dataset?.ytaisDearrow === 'true' || classification.hasDeArrowTitle);
    const watchRawAttr = domInfo.originalTitleEl?.getAttribute?.('title') || '';
    const canCompareWatch = hasComparableDeArrowOriginal(titleScope, classification, watchRawAttr);
    const watchSameAsOrig = Boolean(
      isDeArrowCheck &&
        canCompareWatch &&
        (typeof titleScope._dearrowSameAsOriginal === 'boolean'
          ? titleScope._dearrowSameAsOriginal
          : isDeArrowTitleSameAsOriginal(
              titleScope._originalTitle || classification.detectedOriginalTitle || '',
              titleScope._dearrowTitle || classification.detectedDeArrowTitle || ''
            ))
    );

    const decision = resolveAutoTitleDecision({
      altTitlesEnabled: getAltTitlesEnabled(),
      altTitleMode: getAltTitleMode(),
      isMusic: false,
      hasDeArrowTitle: isDeArrowCheck,
      dearrowSameAsOriginal: watchSameAsOrig,
      channelName: '',
      channelRules: getChannelTitleRules(),
      manualOverride: forceManual ? 'ai' : null
    });

    if (!forceManual) {
      if (!decision.shouldAutoFetchAi || titleScope._userManualOriginal) return null;
    }

    const bypassCache = Boolean(regenOptions && regenOptions.bypassCache);
    const variantIndex = Math.max(0, Math.floor(Number(regenOptions && regenOptions.variantIndex) || 0));
    let aiTitle = bypassCache ? null : (titleScope._aiTitle || getCachedAltTitle(videoId));
    const isAiTagged = isVideoTaggedAiGenerated(videoId);
    if (aiTitle && isAiTagged) {
      aiTitle = applyAiMadePrefix(aiTitle, true);
    }

    const switchBtn = titleScope.querySelector('.yt-alt-title-btn');
    const regenBtn = titleScope.querySelector('.yt-regen-title-btn');

    if (!aiTitle) {
      if (
        !forceManual &&
        altTitleFailureReasons.get(videoId) === 'no_key' &&
        getStoredKeys().filter((k) => k && k.key).length === 0 &&
        !transcriptCache.has(videoId) &&
        !(typeof window !== 'undefined' && window.__yt_mock_transcripts?.[videoId]) &&
        !getCachedSummaryTextForAltTitle(videoId)
      ) {
        return null;
      }
      if (switchBtn) switchBtn.classList.add('loading');
      if (regenBtn) regenBtn.classList.add('loading');
      try {
        aiTitle = await generateAlternativeTitle(videoId, titleScope._originalTitle || '', {
          isAiGenerated: isAiTagged,
          bypassCache,
          variantIndex,
          signal: regenOptions?.signal || null
        });
      } finally {
        if (titleScope._ytaisTitleOpSeq === opSeq) {
          if (switchBtn) switchBtn.classList.remove('loading');
          if (regenBtn) regenBtn.classList.remove('loading');
        }
      }
    }

    if (!isWatchOpCurrent()) return null;

    if (!forceManual) {
      const postDom = getDeArrowDomElements(titleScope, true);
      const postClass = inspectScopeDeArrowDom(titleScope, postDom.originalTitleEl || titleScope, true);
      const postDeArrow = Boolean(titleScope.dataset?.ytaisDearrow === 'true' || postClass.hasDeArrowTitle);
      const postWatchRawAttr = postDom.originalTitleEl?.getAttribute?.('title') || '';
      const canComparePostWatch = hasComparableDeArrowOriginal(titleScope, postClass, postWatchRawAttr);
      const postWatchSame = Boolean(
        postDeArrow &&
          canComparePostWatch &&
          (typeof titleScope._dearrowSameAsOriginal === 'boolean'
            ? titleScope._dearrowSameAsOriginal
            : isDeArrowTitleSameAsOriginal(
                titleScope._originalTitle || postClass.detectedOriginalTitle || '',
                titleScope._dearrowTitle || postClass.detectedDeArrowTitle || ''
              ))
      );
      const postDecision = resolveAutoTitleDecision({
        altTitlesEnabled: getAltTitlesEnabled(),
        altTitleMode: getAltTitleMode(),
        isMusic: false,
        hasDeArrowTitle: postDeArrow,
        dearrowSameAsOriginal: postWatchSame,
        channelName: '',
        channelRules: getChannelTitleRules(),
        manualOverride: null
      });
      if (!postDecision.shouldAutoFetchAi || titleScope._userManualOriginal) {
        return null;
      }
    }

    if (!isWatchOpCurrent()) return null;

    if (!aiTitle) {
      const curDom = getDeArrowDomElements(titleScope, true);
      const curClass = inspectScopeDeArrowDom(titleScope, curDom.originalTitleEl || titleScope, true);
      const isDeArrow = Boolean(titleScope.dataset?.ytaisDearrow === 'true' || curClass.hasDeArrowTitle);
      const fallbackMode = isDeArrow ? 'dearrow' : 'original';
      titleScope._currentTitleMode = fallbackMode;
      restoreOriginalThumbnailOnWatchPage(titleScope);
      if (switchBtn) updateSwitchButtonUI(switchBtn, fallbackMode, isDeArrow);
      return null;
    }

    if (isVideoTaggedAiGenerated(videoId)) {
      aiTitle = applyAiMadePrefix(aiTitle, true);
    }

    const liveDom = getDeArrowDomElements(titleScope, true);
    const liveClass = inspectScopeDeArrowDom(titleScope, liveDom.originalTitleEl || titleScope, true);
    const isDeArrow = Boolean(titleScope.dataset?.ytaisDearrow === 'true' || liveClass.hasDeArrowTitle);

    titleScope._aiTitle = aiTitle;
    titleScope._currentTitleMode = 'ai';
    if (forceManual) titleScope._userChoseAi = true;

    let writeTarget = getWatchPageWritableTitleEl(titleScope);
    if (isDeArrow && liveDom.cbCustomTitleEl) {
      titleScope._ytaisMutatingTitle = true;
      titleScope._ytaisSelfMutatedTs = Date.now();
      try {
        if (liveDom.cbCustomTitleEl.style?.display === 'none') {
          liveDom.cbCustomTitleEl.style.display = '';
        }
        if (liveDom.originalTitleEl && liveDom.originalTitleEl !== liveDom.cbCustomTitleEl) {
          liveDom.originalTitleEl.style.display = 'none';
        }
      } finally {
        titleScope._ytaisMutatingTitle = false;
        titleScope._ytaisSelfMutatedTs = Date.now();
      }
      writeTarget = liveDom.cbCustomTitleEl;
    }

    if (writeTarget) {
      setWatchPageTitleText(titleScope, writeTarget, aiTitle);
    }
    if (switchBtn) updateSwitchButtonUI(switchBtn, 'ai', isDeArrow);
    Promise.resolve(
      applyPairedAiThumbnailForWatchPage(
        titleScope,
        videoId,
        titleScope._originalTitle || '',
        aiTitle,
        regenOptions
      )
    ).catch((err) => logAsyncUiError('applyPairedAiThumbnailForWatchPage', err));
    return aiTitle;
  }

  async function toggleWatchPageTitle(titleScope) {
    if (!titleScope) return;
    if (titleScope._currentTitleMode === 'ai') {
      titleScope._userManualOriginal = true;
      revertWatchPageToNonAiTitle(titleScope);
    } else {
      titleScope._userManualOriginal = false;
      await applyAiTitleToWatchPage(titleScope, true);
    }
  }

  async function regenerateWatchPageTitle(titleScope) {
    if (!titleScope) return null;
    const videoId = titleScope.dataset?.ytaisWatchVideoId || getCurrentWatchVideoId();
    if (!videoId) return null;
    deleteCachedAltTitle(videoId);
    delete titleScope._aiTitle;
    delete titleScope._aiFrameSelection;
    invalidateFrameSelectionCacheForVideo(videoId);
    titleScope._regenTitleSeq = (titleScope._regenTitleSeq || 0) + 1;
    titleScope._userManualOriginal = false;
    const res = await applyAiTitleToWatchPage(titleScope, true, {
      bypassCache: true,
      variantIndex: titleScope._regenTitleSeq
    });
    if (res && titleScope.isConnected && titleScope.dataset?.ytaisWatchVideoId === videoId && titleScope._aiTitle === res) {
      const openWin = activeWindows.get(videoId);
      if (openWin && !openWin.closed && openWin.videoId === videoId) {
        openWin.aiTitle = res;
        openWin.titleDisplayMode = 'ai';
        openWin.syncHeaderTitleDom();
        openWin.commit(true);
      }
      announceLive('Regenerated AI video title');
    }
    return res;
  }

  function syncWatchPageTitle() {
    if (typeof document === 'undefined') return false;
    const watchId = getCurrentWatchVideoId();
    if (!watchId) return false;
    const titleScope = getWatchPageTitleScope();
    if (!titleScope || titleScope._ytaisMutatingTitle) return false;

    ensureFeedStylesInjected();
    if (titleScope.dataset.ytaisWatchVideoId && titleScope.dataset.ytaisWatchVideoId !== watchId) {
      titleScope._ytaisTitleOpSeq = (titleScope._ytaisTitleOpSeq || 0) + 1;
      titleScope._ytaisThumbOpSeq = (titleScope._ytaisThumbOpSeq || 0) + 1;
      delete titleScope._originalTitle;
      delete titleScope._aiTitle;
      delete titleScope._aiFrameSelection;
      delete titleScope._dearrowTitle;
      delete titleScope._dearrowSameAsOriginal;
      delete titleScope._hasComparableDearrowPair;
      delete titleScope._ytaisDearrowCheckKey;
      delete titleScope._currentTitleMode;
      delete titleScope._userManualOriginal;
      delete titleScope._userChoseAi;
      delete titleScope._regenTitleSeq;
      delete titleScope._ytaisWatchAutoFetchStarted;
      delete titleScope.dataset.ytaisDearrow;
      delete titleScope.dataset.ytaisDearrowSameAsOrig;
      titleScope.querySelectorAll('.yt-alt-title-btn, .yt-regen-title-btn').forEach((n) => n.remove());
    }
    titleScope.dataset.ytaisWatchVideoId = watchId;

    const domInfo = getDeArrowDomElements(titleScope, true);
    const classification = inspectScopeDeArrowDom(titleScope, domInfo.originalTitleEl || titleScope, true);

    if (!titleScope._originalTitle) {
      const candidateOrig = dedupeAdjacentTitleDuplicate(
        classification.detectedOriginalTitle ||
          getVisibleElementText(domInfo.originalTitleEl) ||
          getVisibleElementText(titleScope)
      );
      if (!candidateOrig) return false;
      titleScope._originalTitle = candidateOrig;
    }

    const hasDeArrow = classification.hasDeArrowTitle;
    let watchSameAsOrig = false;
    let canCompareWatch = false;
    if (hasDeArrow) {
      titleScope.dataset.ytaisDearrow = 'true';
      if (classification.detectedDeArrowTitle) {
        titleScope._dearrowTitle = formatDeArrowTitle(classification.detectedDeArrowTitle, { formatMode: 'original' }) || classification.detectedDeArrowTitle;
      }
      if (classification.detectedOriginalTitle && classification.detectedOriginalTitle !== titleScope._aiTitle) {
        titleScope._originalTitle = classification.detectedOriginalTitle;
      }
      if (
        domInfo.cbCustomTitleEl &&
        domInfo.originalTitleEl &&
        domInfo.originalTitleEl !== domInfo.cbCustomTitleEl &&
        isElementHiddenForTitle(domInfo.originalTitleEl) &&
        titleScope._originalTitle &&
        titleScope._aiTitle &&
        getElementRawCleanText(domInfo.originalTitleEl) === titleScope._aiTitle
      ) {
        setWatchPageTitleText(titleScope, domInfo.originalTitleEl, titleScope._originalTitle);
      }
      const watchRawAttr = domInfo.originalTitleEl?.getAttribute?.('title') || '';
      canCompareWatch = hasComparableDeArrowOriginal(titleScope, classification, watchRawAttr);
      titleScope._hasComparableDearrowPair = canCompareWatch;
      if (canCompareWatch) {
        const cachedWatchComp = getCachedDeArrowComparison(titleScope._originalTitle, titleScope._dearrowTitle);
        watchSameAsOrig = cachedWatchComp
          ? cachedWatchComp.sameAsOriginal
          : typeof titleScope._dearrowSameAsOriginal === 'boolean'
            ? titleScope._dearrowSameAsOriginal
            : isDeArrowTitleSameAsOriginal(titleScope._originalTitle, titleScope._dearrowTitle);
      } else {
        watchSameAsOrig = false;
      }
      titleScope._dearrowSameAsOriginal = watchSameAsOrig;
      titleScope.dataset.ytaisDearrowSameAsOrig = watchSameAsOrig ? 'true' : 'false';
      if (!titleScope._userChoseAi && !(titleScope._currentTitleMode === 'ai' && watchSameAsOrig && !titleScope._userManualOriginal)) {
        titleScope._currentTitleMode = classification.isShowingOriginalOverlay ? 'original' : 'dearrow';
      }
    } else if (!titleScope._currentTitleMode) {
      titleScope._currentTitleMode = 'original';
    }

    let switchBtn = titleScope.querySelector('.yt-alt-title-btn');
    if (!switchBtn) {
      switchBtn = h('button', {
        type: 'button',
        className: 'yt-alt-title-btn yt-watch-alt-title-btn',
        'data-video-id': watchId,
        'aria-label': 'Toggle alternative title',
        onmousedown: (e) => e.stopPropagation(),
        onpointerdown: (e) => e.stopPropagation(),
        onclick: async (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
          try {
            await toggleWatchPageTitle(titleScope);
          } catch (err) {
            logAsyncUiError('toggleWatchPageTitle', err);
          }
        }
      });
      const mountTarget =
        domInfo.titleButtonContainer ||
        titleScope.querySelector('h1') ||
        domInfo.originalTitleEl;
      if (mountTarget && mountTarget.parentElement === titleScope) {
        mountTarget.insertAdjacentElement('afterend', switchBtn);
      } else if (domInfo.titleButtonContainer && domInfo.titleButtonContainer.parentElement) {
        domInfo.titleButtonContainer.insertAdjacentElement('afterend', switchBtn);
      } else {
        titleScope.appendChild(switchBtn);
      }
    }
    updateSwitchButtonUI(switchBtn, titleScope._currentTitleMode || (hasDeArrow ? 'dearrow' : 'original'), hasDeArrow);

    let regenBtn = titleScope.querySelector('.yt-regen-title-btn');
    if (!regenBtn) {
      regenBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-regen-title-btn yt-watch-regen-title-btn',
          'data-video-id': watchId,
          'aria-label': 'Regenerate AI video title',
          title: 'Regenerate AI video title',
          onmousedown: (e) => e.stopPropagation(),
          onpointerdown: (e) => e.stopPropagation(),
          onclick: async (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
            try {
              await regenerateWatchPageTitle(titleScope);
            } catch (err) {
              logAsyncUiError('regenerateWatchPageTitle', err);
            }
          }
        },
        iconRefresh(12)
      );
      switchBtn.insertAdjacentElement('afterend', regenBtn);
    }

    const decision = resolveAutoTitleDecision({
      altTitlesEnabled: getAltTitlesEnabled(),
      altTitleMode: getAltTitleMode(),
      isMusic: false,
      hasDeArrowTitle: hasDeArrow,
      dearrowSameAsOriginal: watchSameAsOrig,
      channelName: '',
      channelRules: getChannelTitleRules(),
      manualOverride: null
    });

    if (hasDeArrow && canCompareWatch && titleScope._dearrowTitle && titleScope._originalTitle) {
      scheduleDeArrowDecisionCheckForWatch(titleScope);
    }

    if (decision.shouldAutoFetchAi && !titleScope._ytaisWatchAutoFetchStarted && !titleScope._userManualOriginal && titleScope._currentTitleMode !== 'ai') {
      titleScope._ytaisWatchAutoFetchStarted = true;
      Promise.resolve(applyAiTitleToWatchPage(titleScope, false)).catch((err) =>
        logAsyncUiError('applyAiTitleToWatchPage(syncWatch)', err)
      );
    }
    return true;
  }
