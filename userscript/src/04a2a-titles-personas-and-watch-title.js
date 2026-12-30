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

  function parseJumpTimecodeInput(raw) {
    const cleaned = String(raw || '').replace(/[\[\]]/g, '').trim();
    if (!cleaned) return null;
    if (/^\d+s?$/i.test(cleaned)) {
      const secs = Number(cleaned.replace(/s$/i, ''));
      return Number.isFinite(secs) && secs >= 0 ? secs : null;
    }
    const parts = cleaned.split(':');
    if (parts.length !== 2 && parts.length !== 3) return null;
    if (parts.some((p) => !/^\d{1,2}$/.test(p))) return null;
    const nums = parts.map(Number);
    if (parts.length === 2) {
      const [m, s] = nums;
      if (s >= 60) return null;
      return m * 60 + s;
    }
    const [h, m, s] = nums;
    if (m >= 60 || s >= 60) return null;
    return h * 3600 + m * 60 + s;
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

  function resolveTranscriptPlaybackCue(cues, targetSec, prevCueIndex = -1) {
    const cueIndex = findTranscriptCueIndexForSeconds(cues, targetSec);
    if (cueIndex < 0 || !cues[cueIndex]) {
      return { cueIndex: -1, cue: null, changed: false };
    }
    return {
      cueIndex,
      cue: cues[cueIndex],
      changed: cueIndex !== prevCueIndex
    };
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
