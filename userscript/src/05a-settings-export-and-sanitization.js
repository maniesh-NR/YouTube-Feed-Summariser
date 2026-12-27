  // --- SETTINGS EXPORT & IMPORT HELPERS ---

  const SETTINGS_EXPORT_FORMAT = 'yt-feed-summariser-settings';
  const SETTINGS_EXPORT_VERSION = 1;
  const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

  function stripUnsafeObjectKeys(input) {
    if (Array.isArray(input)) {
      return input.map((item) => stripUnsafeObjectKeys(item));
    }
    if (!input || typeof input !== 'object') {
      return input;
    }
    const out = {};
    for (const key of Object.keys(input)) {
      if (FORBIDDEN_OBJECT_KEYS.has(key)) continue;
      out[key] = stripUnsafeObjectKeys(input[key]);
    }
    return out;
  }

  function clampFiniteNumber(val, min, max, fallback) {
    const n = typeof val === 'number' ? val : parseFloat(String(val ?? ''));
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function normalizeExportedApiKeys(rawKeys) {
    if (!Array.isArray(rawKeys)) return [];
    const seenSecrets = new Set();
    const seenIds = new Set();
    const out = [];
    for (let i = 0; i < rawKeys.length; i++) {
      const entry = rawKeys[i];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const keySecret = typeof entry.key === 'string' ? entry.key.trim() : '';
      if (!keySecret || seenSecrets.has(keySecret)) continue;
      seenSecrets.add(keySecret);

      const rawId = typeof entry.id === 'string' ? entry.id.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
      let id = rawId || `k_imp_${out.length + 1}`;
      while (seenIds.has(id)) {
        id = `${id}_${out.length + 1}`;
      }
      seenIds.add(id);

      const rawName = typeof entry.name === 'string' ? entry.name.trim() : '';
      out.push({
        id,
        name: rawName.slice(0, 64) || `Key ${out.length + 1}`,
        key: keySecret
      });
    }
    return out;
  }

  function sanitizeImportedCustomModels(raw) {
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    const out = [];
    for (const item of raw) {
      if (typeof item !== 'string') continue;
      const clean = item.trim();
      if (!clean || clean.length > 100 || seen.has(clean)) continue;
      seen.add(clean);
      out.push(clean);
      if (out.length >= 50) break;
    }
    return out;
  }

  function sanitizeSummaryDefaultsObject(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
    const src = raw;
    const out = {};
    if ('transcriptMode' in src) {
      out.transcriptMode = src.transcriptMode === 'deep' ? 'deep' : 'fast';
    }
    const boolKeys = [
      'fc',
      'autoFactCheck',
      'src',
      'img',
      'gen',
      'gsearch',
      'gmaps',
      'code',
      'fallback',
      'txFallback'
    ];
    for (const k of boolKeys) {
      if (k in src && typeof src[k] === 'boolean') {
        out[k] = src[k];
      }
    }
    if ('think' in src) {
      const t = String(src.think || '');
      out.think = t === 'low' || t === 'medium' || t === 'high' ? t : '';
    }
    if ('mres' in src) {
      const m = String(src.mres || '');
      out.mres =
        m === 'MEDIA_RESOLUTION_LOW' || m === 'MEDIA_RESOLUTION_MEDIUM' || m === 'MEDIA_RESOLUTION_HIGH'
          ? m
          : '';
    }
    if ('retries' in src) {
      out.retries = Math.round(clampFiniteNumber(src.retries, 0, 5, 2));
    }
    if ('factModel' in src && typeof src.factModel === 'string') {
      const fm = src.factModel.trim();
      out.factModel = !fm || FREE_FACT_CHECK_MODELS.includes(fm) ? fm : '';
    }
    if ('imgModel' in src) {
      out.imgModel = FREE_IMAGE_MODELS[0];
    }
    if ('imgAspect' in src && typeof src.imgAspect === 'string') {
      const asp = src.imgAspect.trim();
      out.imgAspect = ['', '16:9', '1:1', '4:3', '9:16'].includes(asp) ? asp : '';
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }

  function sanitizeSettingsObject(rawSettings, options) {
    const partial = Boolean(options && options.partial);
    const src = rawSettings || {};
    const has = (k) => !partial || Object.prototype.hasOwnProperty.call(src, k);
    const out = {};
    const appliedKeys = [];
    const customModelsList = has('customModels') ? sanitizeImportedCustomModels(src.customModels) : [];

    if (has('appThemeMode')) {
      out.appThemeMode = normalizeAppThemeMode(src.appThemeMode);
      appliedKeys.push('appThemeMode');
    }
    if (has('uiAccentColor')) {
      out.uiAccentColor = normalizeAccentColorHex(src.uiAccentColor);
      appliedKeys.push('uiAccentColor');
    }
    if (has('uiFormatting')) {
      out.uiFormatting = normalizeUiFormattingPrefs(src.uiFormatting);
      appliedKeys.push('uiFormatting');
    }
    if (has('genFormatting')) {
      out.genFormatting = normalizeGeneratedTextPrefs(src.genFormatting);
      appliedKeys.push('genFormatting');
    }
    if (has('defaultReadabilityTheme')) {
      const rt = String(src.defaultReadabilityTheme || '').toLowerCase();
      out.defaultReadabilityTheme =
        rt === 'light' || rt === 'sepia' || rt === 'dark' ? rt : 'system';
      appliedKeys.push('defaultReadabilityTheme');
    }
    if (has('syncYouTubeTheme')) {
      out.syncYouTubeTheme = src.syncYouTubeTheme !== false;
      appliedKeys.push('syncYouTubeTheme');
    }

    if (has('customModels')) {
      out.customModels = customModelsList;
      appliedKeys.push('customModels');
    }
    if (has('defaultSummaryModel')) {
      const rawMod = typeof src.defaultSummaryModel === 'string' ? src.defaultSummaryModel.trim() : '';
      const isAllowedBuiltin = rawMod === 'Ask' || FREE_TEXT_MODELS.includes(rawMod);
      const isCustom = rawMod && customModelsList.includes(rawMod);
      out.defaultSummaryModel = isAllowedBuiltin || isCustom ? rawMod : FREE_TEXT_MODELS[0];
      appliedKeys.push('defaultSummaryModel');
    }
    if (has('defaultSummarySource')) {
      out.defaultSummarySource = src.defaultSummarySource === 'text' ? 'text' : 'video';
      appliedKeys.push('defaultSummarySource');
    }
    if (has('summaryPersona')) {
      out.summaryPersona = normalizeSummaryPersona(src.summaryPersona);
      appliedKeys.push('summaryPersona');
    }
    if (has('outputLanguage')) {
      out.outputLanguage = normalizeOutputLanguage(src.outputLanguage || 'English');
      appliedKeys.push('outputLanguage');
    }
    if (has('autoStartSummary')) {
      out.autoStartSummary = Boolean(src.autoStartSummary);
      appliedKeys.push('autoStartSummary');
    }
    if (has('decisionCoordinatorEnabled')) {
      out.decisionCoordinatorEnabled = src.decisionCoordinatorEnabled !== false;
      appliedKeys.push('decisionCoordinatorEnabled');
    }
    if (has('translateModel')) {
      const tm = typeof src.translateModel === 'string' ? src.translateModel.trim() : '';
      out.translateModel = FREE_TRANSLATE_MODELS.includes(tm) ? tm : FREE_TRANSLATE_MODELS[0];
      appliedKeys.push('translateModel');
    }
    if (has('translateTargetLang')) {
      out.translateTargetLang = normalizeOutputLanguage(src.translateTargetLang || 'Spanish');
      appliedKeys.push('translateTargetLang');
    }
    if (has('liveFollowUpModel')) {
      const lm = typeof src.liveFollowUpModel === 'string' ? src.liveFollowUpModel.trim() : '';
      out.liveFollowUpModel = FREE_LIVE_MODELS.includes(lm) ? lm : FREE_LIVE_MODELS[0];
      appliedKeys.push('liveFollowUpModel');
    }
    if (has('summaryDefaults')) {
      const sd = sanitizeSummaryDefaultsObject(src.summaryDefaults);
      if (sd) {
        out.summaryDefaults = sd;
        appliedKeys.push('summaryDefaults');
      }
    }

    if (has('altTitleMode')) {
      out.altTitleMode = normalizeAltTitleMode(src.altTitleMode);
      appliedKeys.push('altTitleMode');
    }
    if (has('channelTitleRules')) {
      out.channelTitleRules = normalizeChannelTitleRules(src.channelTitleRules);
      appliedKeys.push('channelTitleRules');
    }

    const hostCount = has('defaultPodcastHostCount')
      ? normalizePodcastHostCount(src.defaultPodcastHostCount)
      : undefined;
    if (hostCount !== undefined) {
      out.defaultPodcastHostCount = hostCount;
      appliedKeys.push('defaultPodcastHostCount');
    }
    if (has('defaultPodcastHosts')) {
      const cnt =
        hostCount !== undefined
          ? hostCount
          : Array.isArray(src.defaultPodcastHosts)
          ? normalizePodcastHostCount(src.defaultPodcastHosts.length)
          : 2;
      out.defaultPodcastHosts = buildDefaultPodcastHosts(cnt, src.defaultPodcastHosts);
      appliedKeys.push('defaultPodcastHosts');
    }
    if (has('podcastSynthesisMode')) {
      out.podcastSynthesisMode = normalizePodcastSynthesisMode(src.podcastSynthesisMode);
      appliedKeys.push('podcastSynthesisMode');
    }
    if (has('defaultPodcastRate')) {
      out.defaultPodcastRate = Math.round(clampFiniteNumber(src.defaultPodcastRate, 0.75, 2.0, 1.0) * 100) / 100;
      appliedKeys.push('defaultPodcastRate');
    }
    if (has('continueAudioOnMinimize')) {
      out.continueAudioOnMinimize = normalizeContinueAudioOnMinimize(src.continueAudioOnMinimize);
      appliedKeys.push('continueAudioOnMinimize');
    }

    if (has('followAlong')) {
      out.followAlong = src.followAlong !== false;
      appliedKeys.push('followAlong');
    }
    if (has('defaultSkipSilence')) {
      out.defaultSkipSilence = src.defaultSkipSilence !== false;
      appliedKeys.push('defaultSkipSilence');
    }
    if (has('voiceInputEngine')) {
      out.voiceInputEngine = normalizeVoiceInputEngine(src.voiceInputEngine);
      appliedKeys.push('voiceInputEngine');
    }
    if (has('transcribeModel')) {
      const trm = typeof src.transcribeModel === 'string' ? src.transcribeModel.trim() : '';
      out.transcribeModel = FREE_TRANSCRIBE_MODELS.includes(trm) ? trm : FREE_TRANSCRIBE_MODELS[0];
      appliedKeys.push('transcribeModel');
    }
    if (has('translatedTranscriptEnabled')) {
      out.translatedTranscriptEnabled = src.translatedTranscriptEnabled === true;
      appliedKeys.push('translatedTranscriptEnabled');
    }
    if (has('selectedTtsModel')) {
      const ttsm = typeof src.selectedTtsModel === 'string' ? src.selectedTtsModel.trim() : '';
      out.selectedTtsModel = FREE_TTS_MODELS.includes(ttsm) ? ttsm : FREE_TTS_MODELS[0];
      appliedKeys.push('selectedTtsModel');
    }
    if (has('defaultTtsVoice')) {
      const v = typeof src.defaultTtsVoice === 'string' ? src.defaultTtsVoice.trim() : '';
      out.defaultTtsVoice = v || 'ai:Kore';
      appliedKeys.push('defaultTtsVoice');
    }
    if (has('defaultTtsRate')) {
      out.defaultTtsRate = Math.round(clampFiniteNumber(src.defaultTtsRate, 0.5, 2.0, 1.0) * 100) / 100;
      appliedKeys.push('defaultTtsRate');
    }
    if (has('defaultTtsPitch')) {
      out.defaultTtsPitch = clampPitch(src.defaultTtsPitch);
      appliedKeys.push('defaultTtsPitch');
    }
    if (has('defaultTtsVolume')) {
      out.defaultTtsVolume = Math.round(clampFiniteNumber(src.defaultTtsVolume, 0, 1, 1.0) * 100) / 100;
      appliedKeys.push('defaultTtsVolume');
    }
    if (has('customVoiceProfiles')) {
      out.customVoiceProfiles = normalizeCustomVoiceProfiles(src.customVoiceProfiles);
      appliedKeys.push('customVoiceProfiles');
    }

    if (has('showHistoryBottomTab')) {
      out.showHistoryBottomTab = src.showHistoryBottomTab !== false;
      appliedKeys.push('showHistoryBottomTab');
    }
    if (has('historyPageScope')) {
      out.historyPageScope = normalizeHistoryPageScope(src.historyPageScope);
      appliedKeys.push('historyPageScope');
    }
    if (has('historyTabVisibility')) {
      out.historyTabVisibility = normalizeHistoryTabVisibility(src.historyTabVisibility);
      appliedKeys.push('historyTabVisibility');
    }

    return { settings: out, appliedKeys };
  }

  function buildSettingsExportPayload(settingsInput, options) {
    const includeKeys = Boolean(options && options.includeApiKeys);
    const safeInput = stripUnsafeObjectKeys(settingsInput || {}) || {};
    const { settings } = sanitizeSettingsObject(safeInput, { partial: false });

    const payload = {
      format: SETTINGS_EXPORT_FORMAT,
      version: SETTINGS_EXPORT_VERSION,
      exportedAt: (options && options.exportedAt) || new Date().toISOString(),
      appVersion: (options && options.appVersion) || '2.13.0',
      includesApiKeys: includeKeys,
      settings
    };

    if (includeKeys) {
      payload.apiKeys = normalizeExportedApiKeys(safeInput.apiKeys);
      const lkid = typeof safeInput.lastKeyId === 'string' ? safeInput.lastKeyId.trim() : '';
      if (lkid) {
        payload.lastKeyId = lkid;
      }
    }

    return payload;
  }

  function parseSettingsImportPayload(rawInput) {
    let parsed = rawInput;
    if (typeof rawInput === 'string') {
      const trimmed = rawInput.trim();
      if (!trimmed) {
        return { ok: false, error: 'Settings import JSON is empty.' };
      }
      if (trimmed.length > 524288) {
        return { ok: false, error: 'Settings file exceeds the 512 KB size limit.' };
      }
      try {
        parsed = JSON.parse(trimmed);
      } catch (_) {
        return { ok: false, error: 'Invalid JSON syntax in imported settings file.' };
      }
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Imported data must be a JSON object.' };
    }

    const cleanRoot = stripUnsafeObjectKeys(parsed);
    if (typeof cleanRoot.format === 'string' && cleanRoot.format !== SETTINGS_EXPORT_FORMAT) {
      return {
        ok: false,
        error: `Unrecognized settings format "${cleanRoot.format}". Expected "${SETTINGS_EXPORT_FORMAT}".`
      };
    }

    const rawVersion = typeof cleanRoot.version === 'number' ? cleanRoot.version : 1;
    if (rawVersion > SETTINGS_EXPORT_VERSION) {
      return {
        ok: false,
        error: `Unsupported settings export version (${rawVersion}). Please update first.`
      };
    }

    const settingsCandidate =
      cleanRoot.settings && typeof cleanRoot.settings === 'object' && !Array.isArray(cleanRoot.settings)
        ? cleanRoot.settings
        : cleanRoot;

    const { settings, appliedKeys } = sanitizeSettingsObject(settingsCandidate, { partial: true });
    const apiKeys = Array.isArray(cleanRoot.apiKeys) ? normalizeExportedApiKeys(cleanRoot.apiKeys) : [];
    const lastKeyId = typeof cleanRoot.lastKeyId === 'string' ? cleanRoot.lastKeyId.trim() : '';

    if (appliedKeys.length === 0 && apiKeys.length === 0) {
      return {
        ok: false,
        error: 'No valid YouTube Feed Summariser settings found in imported JSON.'
      };
    }

    return {
      ok: true,
      formatVersion: rawVersion,
      includesApiKeys: Boolean(cleanRoot.includesApiKeys) || apiKeys.length > 0,
      hasApiKeys: apiKeys.length > 0,
      settings,
      appliedKeys,
      apiKeys,
      lastKeyId
    };
  }

  function mergeImportedApiKeys(existingKeys, importedKeys) {
    const existing = normalizeExportedApiKeys(existingKeys);
    const incoming = normalizeExportedApiKeys(importedKeys);
    if (incoming.length === 0) return existing;

    const bySecret = new Map();
    const usedIds = new Set();
    const result = [];

    for (const item of existing) {
      usedIds.add(item.id);
      const clone = { ...item };
      bySecret.set(clone.key, clone);
      result.push(clone);
    }

    for (const imp of incoming) {
      const matched = bySecret.get(imp.key);
      if (matched) {
        if (imp.name && !/^Key \d+$/.test(imp.name)) {
          matched.name = imp.name;
        }
        continue;
      }
      let nextId = imp.id || `k_imp_${result.length + 1}`;
      while (usedIds.has(nextId)) {
        nextId = `${nextId}_${result.length + 1}`;
      }
      usedIds.add(nextId);
      const created = {
        id: nextId,
        name: imp.name || `Key ${result.length + 1}`,
        key: imp.key
      };
      bySecret.set(created.key, created);
      result.push(created);
    }

    return result;
  }

  // --- FOLLOW-UP CHAT BACKUP & RESTORE HELPERS ---
  const FOLLOWUP_BACKUP_FORMAT = 'yt-feed-summariser-chats';
  const FOLLOWUP_BACKUP_VERSION = 1;

  function buildFollowUpHistoryBackupPayload(entriesByVideoId, options) {
    const cleanInput = stripUnsafeObjectKeys(entriesByVideoId || {}) || {};
    const threads = {};
    let threadCount = 0;
    let turnCount = 0;
    const keys = Object.keys(cleanInput);
    for (let i = 0; i < keys.length && threadCount < 100; i++) {
      const videoId = String(keys[i] || '').trim();
      if (!videoId || videoId.length > 64 || FORBIDDEN_OBJECT_KEYS.has(videoId)) continue;
      const rawTurns = cleanInput[videoId];
      if (!Array.isArray(rawTurns) || rawTurns.length === 0) continue;
      const normalized = typeof normalizeFollowUpTurnsList === 'function'
        ? normalizeFollowUpTurnsList(rawTurns)
        : rawTurns.filter((t) => t && typeof t === 'object' && !Array.isArray(t));
      if (normalized.length === 0) continue;
      threads[videoId] = normalized;
      threadCount++;
      turnCount += normalized.length;
    }
    return {
      format: FOLLOWUP_BACKUP_FORMAT,
      version: FOLLOWUP_BACKUP_VERSION,
      appVersion: (options && options.appVersion) || '2.13.0',
      exportedAt: (options && options.exportedAt) || new Date().toISOString(),
      threadCount,
      turnCount,
      threads
    };
  }

  function parseFollowUpHistoryBackupJson(rawInput) {
    let parsed = rawInput;
    if (typeof rawInput === 'string') {
      const trimmed = rawInput.trim();
      if (!trimmed) {
        return { ok: false, error: 'Chat backup JSON is empty.' };
      }
      if (trimmed.length > 5242880) {
        return { ok: false, error: 'Chat backup file exceeds the 5 MB size limit.' };
      }
      try {
        parsed = JSON.parse(trimmed);
      } catch (_) {
        return { ok: false, error: 'Invalid JSON syntax in chat backup file.' };
      }
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Chat backup must be a JSON object.' };
    }
    const cleanRoot = stripUnsafeObjectKeys(parsed);
    if (typeof cleanRoot.format === 'string' && cleanRoot.format !== FOLLOWUP_BACKUP_FORMAT) {
      return {
        ok: false,
        error: `Unrecognized chat backup format "${cleanRoot.format}". Expected "${FOLLOWUP_BACKUP_FORMAT}".`
      };
    }
    const rawVersion = typeof cleanRoot.version === 'number' ? cleanRoot.version : 1;
    if (!Number.isInteger(rawVersion) || rawVersion < 1 || rawVersion > FOLLOWUP_BACKUP_VERSION) {
      return {
        ok: false,
        error: `Unsupported chat backup version (${rawVersion}).`
      };
    }
    const candidateThreads =
      cleanRoot.threads && typeof cleanRoot.threads === 'object' && !Array.isArray(cleanRoot.threads)
        ? cleanRoot.threads
        : null;
    if (!candidateThreads) {
      return { ok: false, error: 'Chat backup JSON is missing a valid "threads" map.' };
    }
    const normalizedPayload = buildFollowUpHistoryBackupPayload(candidateThreads, {
      exportedAt: typeof cleanRoot.exportedAt === 'string' ? cleanRoot.exportedAt : undefined
    });
    if (normalizedPayload.threadCount === 0) {
      return { ok: false, error: 'No valid follow-up conversations found in backup JSON.' };
    }
    return {
      ok: true,
      formatVersion: rawVersion,
      threadCount: normalizedPayload.threadCount,
      turnCount: normalizedPayload.turnCount,
      threads: normalizedPayload.threads
    };
  }

