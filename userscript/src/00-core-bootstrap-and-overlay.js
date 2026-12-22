// ==UserScript==
// @name         YouTube Feed Summariser (Gemini)
// @namespace    local.yt-feed-summariser
// @version      2.12.0
// @description  Adds dockable Gemini video summaries, transcripts, alternative descriptive thumbnail titles, and global TTS keyboard shortcuts to YouTube feeds without opening videos.
// @match        https://www.youtube.com/*
// @noframes
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_listValues
// @grant        GM_addValueChangeListener
// @grant        GM_registerMenuCommand
// @grant        GM_addStyle
// @grant        GM_setClipboard
// @connect      generativelanguage.googleapis.com
// @connect      commons.wikimedia.org
// ==/UserScript==

'use strict';

(function () {
  const TEST_BOOTSTRAP_CONFIG_ALLOWLIST = Object.freeze({
    heartbeatMs: { min: 50, max: 60000 },
    staleMs: { min: 100, max: 120000 },
    askConcurrency: { min: 1, max: 10 },
    askLoadMs: { min: 200, max: 120000 },
    askStableMs: { min: 50, max: 30000 },
    askAnswerMs: { min: 500, max: 300000 },
    askSendEventsMs: { min: 50, max: 60000 },
    askSendEnterMs: { min: 50, max: 60000 },
    askSendSubmitMs: { min: 50, max: 60000 },
    askSendForcedClickMs: { min: 50, max: 60000 },
    askSendChipsMs: { min: 50, max: 60000 },
    askSendTimeoutMs: { min: 100, max: 120000 }
  });

  function resolveTestBootstrapConfig(rawBootstrap) {
    if (!rawBootstrap || typeof rawBootstrap !== 'object' || Array.isArray(rawBootstrap)) {
      return { appliedKeys: [], rejectedKeys: [], overrides: {} };
    }
    const appliedKeys = [];
    const rejectedKeys = [];
    const overrides = {};
    for (const [key, val] of Object.entries(rawBootstrap)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        rejectedKeys.push(key);
        continue;
      }
      const bounds = Object.prototype.hasOwnProperty.call(TEST_BOOTSTRAP_CONFIG_ALLOWLIST, key)
        ? TEST_BOOTSTRAP_CONFIG_ALLOWLIST[key]
        : null;
      if (!bounds || typeof val !== 'number' || !Number.isFinite(val)) {
        rejectedKeys.push(key);
        continue;
      }
      const normalized = Math.floor(val);
      if (normalized < bounds.min || normalized > bounds.max) {
        rejectedKeys.push(key);
        continue;
      }
      overrides[key] = normalized;
      appliedKeys.push(key);
    }
    return { appliedKeys, rejectedKeys, overrides };
  }

  // --- CONFIGURATION ---
  const CONFIG = {
    version: '2.12.0',
    textModels: [
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-3-flash-preview',
      'gemini-flash-latest',
      'gemini-flash-lite-latest',
      'gemma-4-31b-it',
      'gemma-4-26b-a4b-it'
    ],
    transcribeModels: [
      'gemini-3.5-transcribe',
      'gemini-3.5-transcribe-live',
      'gemini-3.5-live-translate-preview'
    ],
    transcribeModel: 'gemini-3.5-transcribe',
    imageModels: [
      'gemini-3.1-flash-lite-image'
    ],
    imageModelNames: {
      'gemini-3.1-flash-lite-image': 'Nano Banana 2 Lite'
    },
    defaultModel: 'gemini-3.8-flash',
    outputLanguage: 'English',
    menuLabel: 'Summarize',
    menuFontSize: '16px',
    menuMinHeight: 44,
    savePattern: /save to playlist/i,
    downloadPattern: /^download$/i,
    watchLaterPattern: /watch later/i,
    lowMediaResolution: true,
    thinkingLevel: null,
    maxVisuals: 6,
    maxGenImages: 3,
    historyTurns: 6,
    cacheMax: 100,
    requestTimeoutMs: 300000,
    heartbeatMs: 5000,
    staleMs: 20000,
    modelCheckTtlMs: 300000,
    maxTranscriptChars: 1500000,
    fallbackLadder: [
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-3-flash-preview',
      'gemini-flash-latest',
      'gemini-flash-lite-latest',
      'gemma-4-31b-it',
      'gemma-4-26b-a4b-it'
    ],
    factPreferred: [
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-3-flash-preview',
      'gemini-flash-latest',
      'gemini-flash-lite-latest',
      'gemma-4-31b-it',
      'gemma-4-26b-a4b-it'
    ],
    ttsModels: [
      'gemini-3.8-flash-tts',
      'gemini-3.8-flash-tts-preview',
      'gemini-2.5-flash-preview-tts',
      'gemini-2.5-pro-preview-tts'
    ],
    ttsModel: 'gemini-3.8-flash-tts',
    podcastAudioModel: 'gemini-3.8-flash-tts',
    translateModels: [
      'gemini-3.5-live-translate-preview',
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
      'gemini-3-flash-preview'
    ],
    translateModel: 'gemini-3.5-live-translate-preview',
    liveModels: [
      'gemini-3.8-live',
      'gemini-3.8-live-extended-thinking'
    ],
    liveModel: 'gemini-3.8-live',
    decisionModel: 'gemini-decision-1',
    podcastDefaultHostCount: 2,
    podcastMaxHosts: 6,
    aiVoices: [
      { id: 'ai:Kore', name: 'Gemini Kore (Natural Female) ★', voiceName: 'Kore' },
      { id: 'ai:Puck', name: 'Gemini Puck (Natural Male)', voiceName: 'Puck' },
      { id: 'ai:Zephyr', name: 'Gemini Zephyr (Warm Female)', voiceName: 'Zephyr' },
      { id: 'ai:Fenrir', name: 'Gemini Fenrir (Deep Male)', voiceName: 'Fenrir' },
      { id: 'ai:Charon', name: 'Gemini Charon (Calm Male)', voiceName: 'Charon' }
    ],
    defaultTtsVoice: 'ai:Kore',
    defaultTtsPitch: 1.0,
    ttsRates: [0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0],
    defaultReadabilityTheme: 'system',
    altTitlesEnabled: true,
    altTitleMaxChars: 150,
    transcriptMode: 'fast',
    defaultSkipSilence: true,
    askConcurrency: 2,
    askLoadMs: 30000,
    askStableMs: 3000,
    askAnswerMs: 120000,
    askSendEventsMs: 2500,
    askSendEnterMs: 5000,
    askSendSubmitMs: 7500,
    askSendForcedClickMs: 10000,
    askSendChipsMs: 12500,
    askSendTimeoutMs: 16000,
    debug: false
  };

  // One-shot test-only capability gate (lexical closure binding only; never window globals or query params).
  const hasGenuineHarnessBinding = (() => {
    try {
      if (
        typeof __YTAIS_TEST_HARNESS_CAPABILITY__ === 'object' &&
        __YTAIS_TEST_HARNESS_CAPABILITY__ !== null &&
        __YTAIS_TEST_HARNESS_CAPABILITY__.authorized === true
      ) {
        const onWindow =
          typeof window !== 'undefined' &&
          Object.prototype.hasOwnProperty.call(window, '__YTAIS_TEST_HARNESS_CAPABILITY__');
        const onGlobalThis =
          typeof globalThis !== 'undefined' &&
          Object.prototype.hasOwnProperty.call(globalThis, '__YTAIS_TEST_HARNESS_CAPABILITY__');
        return !onWindow && !onGlobalThis;
      }
    } catch (_) {}
    return false;
  })();

  // Defensively scrub untrusted page-level test hooks/bootstraps so host scripts cannot activate test mode.
  if (typeof window !== 'undefined') {
    for (const legacyHook of ['__yt_summariser_test_bootstrap', '__yt_summariser_test_hook']) {
      if (legacyHook in window) {
        try {
          delete window[legacyHook];
        } catch (_) {
          window[legacyHook] = undefined;
        }
      }
    }
  }

  const rawTestBootstrap = hasGenuineHarnessBinding
    ? __YTAIS_TEST_HARNESS_CAPABILITY__.bootstrapConfig
    : undefined;
  const appliedTestBootstrap = resolveTestBootstrapConfig(rawTestBootstrap);
  if (appliedTestBootstrap.appliedKeys.length > 0) {
    Object.assign(CONFIG, appliedTestBootstrap.overrides);
  }

  const SENSITIVE_LOG_OBJECT_KEYS = new Set([
    'outerhtml',
    'innerhtml',
    'htmlsnippet',
    'key',
    'apikey',
    'api_key',
    'token',
    'access_token',
    'authorization',
    'x-goog-api-key',
    'secret'
  ]);

  function redactSensitiveLogText(value) {
    if (value === null || value === undefined) return '';
    let text = '';
    if (value instanceof Error) {
      text = value.message || value.name || 'Error';
    } else if (typeof value === 'string') {
      text = value;
    } else {
      try {
        text = String(value);
      } catch (_) {
        return '[Unserializable]';
      }
    }
    if (!text) return '';
    return text
      .replace(/([?&](?:key|api_key|apikey|token|access_token|secret)=)([^&\s"'`<>)\]]+)/gi, '$1[REDACTED]')
      .replace(/\bAIza[0-9A-Za-z_-]{16,}\b/g, '[REDACTED_KEY]')
      .replace(/((?:Authorization|x-goog-api-key)\s*[:=]\s*)(?:Bearer\s+)?([^\s"',;}\]]+)/gi, '$1[REDACTED]');
  }

  function sanitizeLogArg(value, depth = 0) {
    if (value === null || value === undefined) return value;
    if (typeof value === 'string') return redactSensitiveLogText(value);
    if (typeof value === 'number' || typeof value === 'boolean') return value;
    if (value instanceof Error) {
      const name = value.name || 'Error';
      const msg = redactSensitiveLogText(value.message || '');
      return msg ? `${name}: ${msg}` : name;
    }
    if (depth >= 3) return '[Object]';
    if (Array.isArray(value)) {
      return value.slice(0, 20).map((item) => sanitizeLogArg(item, depth + 1));
    }
    if (typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
        const lowerKey = k.toLowerCase();
        if (SENSITIVE_LOG_OBJECT_KEYS.has(lowerKey)) {
          out[k] = lowerKey.includes('html') ? '[OMITTED_HTML]' : '[REDACTED]';
          continue;
        }
        out[k] = sanitizeLogArg(v, depth + 1);
      }
      return out;
    }
    return redactSensitiveLogText(value);
  }

  function buildSafeAskSendTimeoutDiagnostic(options = {}) {
    const charsNum =
      typeof options?.textareaChars === 'number' && Number.isFinite(options.textareaChars)
        ? Math.max(0, Math.floor(options.textareaChars))
        : 0;
    return {
      tried: typeof options?.tried === 'string' && options.tried ? options.tried : 'none',
      textareaChars: charsNum,
      send: {
        disabled: typeof options?.sendDisabled === 'boolean' ? options.sendDisabled : null,
        ariaDisabled:
          options?.sendAriaDisabled !== undefined && options?.sendAriaDisabled !== null
            ? redactSensitiveLogText(options.sendAriaDisabled)
            : null
      },
      formFound: Boolean(options?.formFound),
      domDumpSuppressed: true
    };
  }

  function createPodcastEpisodeId(genToken = 0, nowMs = Date.now()) {
    const seq =
      typeof genToken === 'number' && Number.isFinite(genToken)
        ? Math.max(0, Math.floor(genToken))
        : 0;
    const ts =
      typeof nowMs === 'number' && Number.isFinite(nowMs)
        ? Math.max(0, Math.floor(nowMs))
        : Date.now();
    return `pod_ep_${seq}_${ts.toString(36)}`;
  }

  function isAsyncContextMatch(expected, current) {
    if (!expected || !current) return false;
    if (current.closed || current.aborted) return false;
    if (expected.opSeq !== undefined && current.opSeq !== expected.opSeq) return false;
    if (expected.genToken !== undefined && current.genToken !== expected.genToken) return false;
    if (expected.videoId !== undefined && current.videoId !== expected.videoId) return false;
    if (expected.mode !== undefined && current.mode !== expected.mode) return false;
    if (expected.source !== undefined && current.source !== expected.source) return false;
    if (expected.sourceText !== undefined && current.sourceText !== expected.sourceText) return false;
    if (expected.targetLang !== undefined && current.targetLang !== expected.targetLang) return false;
    if (expected.persona !== undefined && current.persona !== expected.persona) return false;
    if (expected.episodeId !== undefined && (!current.episodeId || current.episodeId !== expected.episodeId)) {
      return false;
    }
    return true;
  }

  function shouldSuppressAsyncWorkflowError(err, isOwnerCurrent) {
    if (!isOwnerCurrent) return true;
    if (!err || typeof err !== 'object') return false;
    const msg = String(err.message || '').trim();
    return (
      err.name === 'AbortError' ||
      err.code === 'ABORTED' ||
      err.code === 'ERR_CANCELED' ||
      /^(Aborted|Ask job was cancelled|Operation aborted)$/i.test(msg)
    );
  }

  function canPodcastInteractionPlayOnCompletion(state) {
    if (!state || state.closed) return false;
    if (state.mode !== 'podcast') return false;
    return Boolean(state.isOpen) || Boolean(state.continueAudioOnMinimize);
  }

  // --- H-03 & M-02: Non-Overlapping Dialog Tiers, Overlay Priority Stack, Escape Arbitration & Incremental Rendering ---
  const DIALOG_Z_INDEX_TIERS = Object.freeze({
    userscript: Object.freeze({
      floating_window: Object.freeze({ base: 2147481000, max: 2147481999 }),
      dock: Object.freeze({ base: 2147482000, max: 2147482099 }),
      quick_menu: Object.freeze({ base: 2147482100, max: 2147482199 }),
      history: Object.freeze({ base: 2147482200, max: 2147482399 }),
      settings_modal: Object.freeze({ base: 2147482400, max: 2147482599 }),
      lightbox: Object.freeze({ base: 2147482700, max: 2147482799 }),
      confirm_dialog: Object.freeze({ base: 2147482900, max: 2147482999 }),
      global_toast: Object.freeze({ base: 2147483600, max: 2147483640 })
    }),
    simulator: Object.freeze({
      floating_window: Object.freeze({ base: 30, max: 49 }),
      dock: Object.freeze({ base: 55, max: 69 }),
      quick_menu: Object.freeze({ base: 70, max: 79 }),
      history: Object.freeze({ base: 80, max: 99 }),
      settings_modal: Object.freeze({ base: 100, max: 119 }),
      lightbox: Object.freeze({ base: 120, max: 139 }),
      confirm_dialog: Object.freeze({ base: 140, max: 149 }),
      global_toast: Object.freeze({ base: 160, max: 199 })
    })
  });

  function computeTieredOverlayZIndex(tier, offset = 0, platform = 'userscript') {
    const plat = platform === 'simulator' ? 'simulator' : 'userscript';
    const platTiers = DIALOG_Z_INDEX_TIERS[plat];
    const spec =
      Object.prototype.hasOwnProperty.call(platTiers, tier)
        ? platTiers[tier]
        : platTiers.floating_window;
    const maxOffset = Math.max(0, spec.max - spec.base);
    const safeOffset =
      typeof offset === 'number' && Number.isFinite(offset)
        ? Math.max(0, Math.min(maxOffset, Math.floor(offset)))
        : 0;
    return spec.base + safeOffset;
  }

  function getOverlayTierPriority(tier) {
    switch (tier) {
      case 'confirm_dialog':
        return 6;
      case 'lightbox':
        return 5;
      case 'settings_modal':
        return 4;
      case 'history':
        return 3;
      case 'quick_menu':
        return 2;
      case 'dock':
        return 1;
      default:
        return 0;
    }
  }

  function resolveOverlayAriaAttrs(kind, platform = 'userscript') {
    const plat = platform === 'simulator' ? 'simulator' : 'userscript';
    if (kind === 'confirm' || kind === 'confirm_dialog') {
      return { role: 'alertdialog', ariaModal: 'true' };
    }
    if (kind === 'lightbox') {
      return { role: 'dialog', ariaModal: 'true' };
    }
    if (kind === 'settings' || kind === 'settings_modal') {
      return { role: 'dialog', ariaModal: plat === 'simulator' ? 'true' : 'false' };
    }
    return { role: 'dialog', ariaModal: 'false' };
  }

  function sortOverlayStackByPriority(entries) {
    if (!Array.isArray(entries) || entries.length === 0) return [];
    const connected = entries.filter((entry) => Boolean(entry) && entry.connected !== false);
    return connected.slice().sort((a, b) => {
      const pDiff = getOverlayTierPriority(b.tier) - getOverlayTierPriority(a.tier);
      if (pDiff !== 0) return pDiff;
      const zA = typeof a.zIndex === 'number' && Number.isFinite(a.zIndex) ? a.zIndex : 0;
      const zB = typeof b.zIndex === 'number' && Number.isFinite(b.zIndex) ? b.zIndex : 0;
      if (zB !== zA) return zB - zA;
      const sA = typeof a.seq === 'number' && Number.isFinite(a.seq) ? a.seq : 0;
      const sB = typeof b.seq === 'number' && Number.isFinite(b.seq) ? b.seq : 0;
      return sB - sA;
    });
  }

  function getTopmostConnectedOverlay(entries) {
    const sorted = sortOverlayStackByPriority(entries);
    return sorted.length > 0 ? sorted[0] : null;
  }

  function resolveEscapeDismissTarget(state) {
    if (!state || state.defaultPrevented || state.isComposing) {
      return { action: 'ignore', reason: 'composing_or_prevented', overlayId: null, popoverKind: null };
    }
    if (String(state.activeTagName || '').trim().toLowerCase() === 'select') {
      return { action: 'ignore', reason: 'native_select_open', overlayId: null, popoverKind: null };
    }
    const topOverlay = getTopmostConnectedOverlay(state.openOverlays);
    if (topOverlay && (topOverlay.tier === 'confirm_dialog' || topOverlay.tier === 'lightbox')) {
      return {
        action: 'close_overlay',
        reason: 'blocking_overlay',
        overlayId: topOverlay.id ? String(topOverlay.id) : null,
        popoverKind: null
      };
    }
    if (state.openPopoverKind) {
      return {
        action: 'close_popover',
        reason: 'open_popover',
        overlayId: null,
        popoverKind: String(state.openPopoverKind)
      };
    }
    if (state.inInlineTurnEdit) {
      return {
        action: 'cancel_turn_edit',
        reason: 'inline_turn_edit',
        overlayId: null,
        popoverKind: null
      };
    }
    if (state.inTranscriptSearch && state.hasTranscriptSearchQuery) {
      return {
        action: 'clear_transcript_search',
        reason: 'transcript_search',
        overlayId: null,
        popoverKind: null
      };
    }
    if (state.inRatingNote || state.hasOpenRatingNote) {
      return {
        action: 'close_rating_note',
        reason: 'rating_note',
        overlayId: null,
        popoverKind: null
      };
    }
    if (topOverlay) {
      return {
        action: 'close_overlay',
        reason: 'top_overlay',
        overlayId: topOverlay.id ? String(topOverlay.id) : null,
        popoverKind: null
      };
    }
    if (state.inReadabilityMode) {
      return {
        action: 'exit_readability',
        reason: 'readability_mode',
        overlayId: null,
        popoverKind: null
      };
    }
    if (state.hasActiveWindow) {
      return {
        action: 'minimize_window',
        reason: 'active_window',
        overlayId: null,
        popoverKind: null
      };
    }
    return {
      action: 'ignore',
      reason: 'nothing_open',
      overlayId: null,
      popoverKind: null
    };
  }

  function resolveFocusTrapStep(options) {
    const total =
      typeof options?.totalFocusable === 'number' && Number.isFinite(options.totalFocusable)
        ? Math.max(0, Math.floor(options.totalFocusable))
        : 0;
    const active =
      typeof options?.activeIndex === 'number' && Number.isFinite(options.activeIndex)
        ? Math.floor(options.activeIndex)
        : -1;
    const shiftKey = Boolean(options?.shiftKey);
    if (total <= 0) {
      return { shouldTrap: true, targetIndex: -1 };
    }
    if (active < 0 || active >= total) {
      return { shouldTrap: true, targetIndex: shiftKey ? total - 1 : 0 };
    }
    if (!shiftKey && active === total - 1) {
      return { shouldTrap: true, targetIndex: 0 };
    }
    if (shiftKey && active === 0) {
      return { shouldTrap: true, targetIndex: total - 1 };
    }
    return { shouldTrap: false, targetIndex: -1 };
  }

  function resolveRenderAllAction(state) {
    if (!state || state.closed) return 'skip_closed';
    if (!state.isOpen && !state.isMaximized) return 'dock_only';
    if (state.forceRebuild || !state.hasMountedDom) return 'mount_modal';
    return 'update_incremental';
  }

  function resolvePreserveBodyScrollTop(options) {
    if (options?.resetScroll) return 0;
    if (options?.scrollToBottom) return null;
    const raw = options?.prevScrollTop;
    return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : 0;
  }

  function isDebugLoggingEnabled() {
    if (CONFIG.debug === true) return true;
    try {
      if (typeof GM_getValue === 'function' && GM_getValue('debug_mode', false) === true) {
        return true;
      }
    } catch (_) {}
    return false;
  }

  function debugWarn(...args) {
    if (!isDebugLoggingEnabled()) return;
    try {
      console.warn(...args.map((a) => sanitizeLogArg(a)));
    } catch (_) {}
  }

  const DEFAULT_OPTS = {
    fc: true,
    autoFactCheck: true,
    img: true,
    src: true,
    gen: false,
    altTitles: true,
    transcriptMode: 'fast',
    skipSilence: true,
    think: '',
    mres: '',
    gsearch: false,
    gmaps: false,
    code: false,
    imgModel: 'gemini-3.1-flash-lite-image',
    imgThink: '',
    imgAspect: '',
    imgSize: '',
    imgOut: 'both',
    imgSearch: false,
    factModel: '',
    retries: 2,
    fallback: true,
    txFallback: true,
    ttsVoice: 'ai:Kore',
    persona: 'executive'
  };

  const TAB_ID = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

  // --- BOUNDED LRU MEMORY CACHE ---
  function createBoundedMap(maxCapacity = 100) {
    const map = new Map();
    const cap = Math.max(1, maxCapacity);
    return {
      get(key) {
        if (!map.has(key)) return undefined;
        const val = map.get(key);
        map.delete(key);
        map.set(key, val);
        return val;
      },
      set(key, val) {
        if (map.has(key)) {
          map.delete(key);
        } else if (map.size >= cap) {
          const oldestKey = map.keys().next().value;
          if (oldestKey !== undefined) map.delete(oldestKey);
        }
        map.set(key, val);
        return this;
      },
      has(key) {
        return map.has(key);
      },
      delete(key) {
        return map.delete(key);
      },
      clear() {
        map.clear();
      },
      get size() {
        return map.size;
      },
      keys() {
        return map.keys();
      },
      values() {
        return map.values();
      },
      entries() {
        return map.entries();
      },
      forEach(fn, thisArg) {
        map.forEach(fn, thisArg);
      },
      [Symbol.iterator]() {
        return map[Symbol.iterator]();
      }
    };
  }

  // In-memory runtime caches (strictly bounded to prevent memory growth across long sessions)
  const storyboardCache = createBoundedMap(50); // videoId -> storyboard config
  const heatmapCache = createBoundedMap(100); // videoId -> HeatmapMarker[]
  const frameSelectionCache = createBoundedMap(150); // videoId(+variant) -> ResolvedVideoFrameSelection
  const frameSelectionInflight = new Map();
  const transcriptCache = createBoundedMap(50); // videoId -> text
  const watchMetadataCache = createBoundedMap(100); // videoId -> { title, shortDescription, author, keywords, visitorData, innertubeApiKey, clientVersion, isAiGenerated }
  const altTitlesMemoryCache = createBoundedMap(100); // videoId -> alternative title string
  const aiMadeMemoryCache = createBoundedMap(200); // videoId -> boolean
  const altTitleFailureReasons = createBoundedMap(100); // videoId -> 'no_key' | 'no_captions' | 'api_error' | 'same_as_original'
  const processedFeedCards = new WeakSet();
