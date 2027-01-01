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
