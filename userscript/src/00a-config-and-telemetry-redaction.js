// ==UserScript==
// @name         YouTube Feed Summariser (Gemini)
// @namespace    local.yt-feed-summariser
// @version      2.13.0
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
    version: '2.13.0',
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
