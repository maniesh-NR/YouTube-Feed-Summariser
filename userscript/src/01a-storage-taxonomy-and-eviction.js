  // --- STORAGE INTEGRITY, CLASSIFICATION, EVICTION & MIGRATION HELPERS (4C-3 / AUD-08) ---
  const STORAGE_SCHEMA_VERSION = 1;
  const CACHE_MAX_BYTES = 4 * 1024 * 1024;
  const MAX_CACHE_ENTRY_BYTES = 750 * 1024;
  const MAX_PODCAST_CACHE = 40;
  const PODCAST_MAX_BYTES = 2 * 1024 * 1024;
  const MAX_PODCAST_ENTRY_BYTES = 256 * 1024;
  const MAX_AI_MADE_CACHE = 500;
  const MAX_MODELS_CACHE_KEYS = 25;
  const STALE_WINDOW_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  const MODELS_CACHE_PRUNE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  const MANAGED_SUMMARY_CACHE_PREFIXES = ['sum:', 'sut:', 'trn:', 'trt:'];

  const PROTECTED_CLASS_A_EXACT_KEYS = new Set([
    'keys',
    'lastKeyId',
    'gemini_api_key',
    'response_ratings',
    'channel_title_rules',
    'custom_voice_profiles',
    'podcast_default_hosts',
    'customModels',
    'chat_index',
    'draft_index',
    'yt_sim_api_keys',
    'yt_response_ratings',
    'yt_channel_title_rules',
    'yt_custom_voice_profiles',
    'yt_default_podcast_hosts',
    'yt_custom_models',
    'yt_summariser_chat_index',
    'yt_summariser_draft_index'
  ]);

  const SETTINGS_CLASS_B_EXACT_KEYS = new Set([
    'opts',
    'autoStart',
    'lastModel',
    'lastSource',
    'summary_persona',
    'custom_prompt_templates',
    'active_prompt_template_id',
    'output_language',
    'app_theme_mode',
    'ui_accent_color',
    'ui_formatting_prefs',
    'gen_formatting_prefs',
    'lastReadabilityTheme',
    'sync_yt_theme',
    'alt_title_mode',
    'alt_titles_enabled',
    'podcast_host_count',
    'podcast_default_rate',
    'podcast_synthesis_mode',
    'voice_input_engine',
    'transcribe_model',
    'translated_transcript_enabled',
    'translate_model',
    'translate_target_lang',
    'tts_model',
    'live_followup_model',
    'decision_coordinator_enabled',
    'lastTtsVoice',
    'lastTtsRate',
    'lastTtsPitch',
    'lastTtsVolume',
    'continue_audio_on_minimize',
    'yt_follow_along',
    'history_tab_visibility',
    'show_history_bottom_tab',
    'history_page_scope',
    'history_pinned_ids',
    'lastWindowBounds',
    'lastHistoryBounds',
    'lastQuickMenuBounds',
    'lastSettingsBounds',
    'debug_mode',
    'ytais_storage_schema',
    'yt_summariser_storage_schema'
  ]);

  function classifyStorageNamespace(key) {
    const k = String(key || '');
    if (!k) {
      return {
        retentionClass: 'unknown',
        namespace: 'empty',
        managed: false,
        regenerable: false,
        protectedByDefault: true
      };
    }
    if (
      PROTECTED_CLASS_A_EXACT_KEYS.has(k) ||
      k.startsWith('chat:') ||
      k.startsWith('draft:') ||
      k.startsWith('yt_summariser_chat_') ||
      k.startsWith('yt_summariser_draft_')
    ) {
      return {
        retentionClass: 'A',
        namespace: k.includes(':') ? k.slice(0, k.indexOf(':') + 1) : k,
        managed: true,
        regenerable: false,
        protectedByDefault: true
      };
    }
    if (SETTINGS_CLASS_B_EXACT_KEYS.has(k) || k.startsWith('yt_')) {
      if (
        k.startsWith('yt_summariser_cache_') ||
        k.startsWith('yt_summariser_pod_') ||
        k.startsWith('yt_summariser_ai_made_')
      ) {
        // handled below
      } else {
        return {
          retentionClass: 'B',
          namespace: k,
          managed: true,
          regenerable: false,
          protectedByDefault: true
        };
      }
    }
    if (k.startsWith('win:') || k === 'sync_ping' || k === 'yt_summariser_open_windows') {
      return {
        retentionClass: 'C',
        namespace: k.startsWith('win:') ? 'win:' : k,
        managed: true,
        regenerable: false,
        protectedByDefault: true
      };
    }
    if (
      k.startsWith('pod:') ||
      k === 'pod_index' ||
      k === 'pod_meta' ||
      k.startsWith('yt_summariser_pod_')
    ) {
      return {
        retentionClass: 'E',
        namespace: 'pod:',
        managed: true,
        regenerable: true,
        protectedByDefault: false
      };
    }
    if (
      MANAGED_SUMMARY_CACHE_PREFIXES.some((p) => k.startsWith(p)) ||
      k === 'cache_index' ||
      k === 'cache_meta' ||
      k.startsWith('yt_summariser_cache_')
    ) {
      return {
        retentionClass: 'D',
        namespace: k.includes(':') ? k.slice(0, k.indexOf(':') + 1) : k,
        managed: true,
        regenerable: true,
        protectedByDefault: false
      };
    }
    if (
      k.startsWith('ai_made:') ||
      k === 'ai_made_index' ||
      k.startsWith('yt_summariser_ai_made_') ||
      k.startsWith('alt_title:') ||
      k === 'alt_title_index' ||
      k === 'models_cache'
    ) {
      return {
        retentionClass: 'D',
        namespace: k.includes(':') ? k.slice(0, k.indexOf(':') + 1) : k,
        managed: true,
        regenerable: true,
        protectedByDefault: false
      };
    }
    return {
      retentionClass: 'unknown',
      namespace: 'unknown',
      managed: false,
      regenerable: false,
      protectedByDefault: true
    };
  }

  function estimateSerializedBytes(key, value) {
    const keyLen = typeof key === 'string' ? key.length : 0;
    if (value === undefined) return keyLen;
    if (typeof value === 'string') return keyLen + value.length;
    if (typeof value === 'number' || typeof value === 'boolean') return keyLen + String(value).length;
    if (value === null) return keyLen + 4;
    try {
      const serialized = JSON.stringify(value);
      return keyLen + (typeof serialized === 'string' ? serialized.length : 16);
    } catch (_) {
      return keyLen + 64;
    }
  }

  function normalizeTimestampValue(val, fallback = 0) {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      return val;
    }
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const ts = val.ts ?? val.updatedAt;
      if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
        return ts;
      }
    }
    return typeof fallback === 'number' && Number.isFinite(fallback) && fallback >= 0 ? fallback : 0;
  }

  function normalizeIndexMap(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const [k, v] of Object.entries(raw)) {
      if (!k || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[k] = normalizeTimestampValue(v, 0);
    }
    return out;
  }

  function hasPodcastUserInteractions(episode) {
    if (!episode || typeof episode !== 'object') return false;
    const turns = episode.turns;
    if (!Array.isArray(turns)) return false;
    return turns.some(
      (t) => Boolean(t && typeof t === 'object' && (t.isUser === true || t.isVoiceInput === true || t.isResponse === true))
    );
  }

  function classifyPodcastRetention(episode, isActiveWindow = false) {
    if (isActiveWindow) return 'active_protected';
    if (hasPodcastUserInteractions(episode)) return 'user_content_protected';
    return 'regenerable';
  }

  function computeStableLegacyPodcastHash(seed) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < seed.length; i++) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(36);
  }

  function normalizeLegacyPodcastEpisode(raw, videoId) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { episode: null, migrated: false };
    }
    if (!Array.isArray(raw.turns)) {
      return { episode: null, migrated: false };
    }

    let migrated = false;
    const createdAt = normalizeTimestampValue(raw.createdAt, 0);
    const existingEpisodeId = typeof raw.episodeId === 'string' ? raw.episodeId.trim() : '';
    let episodeId = existingEpisodeId;
    if (!episodeId) {
      const firstTurnText = typeof raw.turns[0]?.text === 'string' ? raw.turns[0].text.slice(0, 64) : '';
      const seed = `${videoId || ''}|${String(raw.title || '')}|${createdAt}|${raw.turns.length}|${firstTurnText}`;
      episodeId = `pod_legacy_${computeStableLegacyPodcastHash(seed)}`;
      migrated = true;
    }

    const existingUpdatedAt = normalizeTimestampValue(raw.updatedAt, 0);
    const updatedAt = existingUpdatedAt > 0 ? existingUpdatedAt : createdAt;
    if (typeof raw.updatedAt !== 'number' || !Number.isFinite(raw.updatedAt) || raw.updatedAt < 0) {
      migrated = true;
    }

    if (!migrated) {
      return { episode: raw, migrated: false };
    }

    return {
      episode: Object.assign({}, raw, {
        episodeId,
        updatedAt
      }),
      migrated: true
    };
  }

  function isActiveWindowRecordForProtection(winMeta, nowMs = Date.now(), staleTtlMs = STALE_WINDOW_TTL_MS) {
    if (!winMeta || typeof winMeta !== 'object' || Array.isArray(winMeta)) return false;
    if (winMeta.busy === true || winMeta.status === 'loading') return true;
    const lastActivity = normalizeTimestampValue(winMeta.hb, normalizeTimestampValue(winMeta.created, 0));
    if (lastActivity > 0 && nowMs - lastActivity > Math.max(60000, staleTtlMs)) {
      return false;
    }
    return true;
  }

  function compactOversizedCacheEntry(entry, maxEntryBytes = MAX_CACHE_ENTRY_BYTES, key = '') {
    const initialBytes = estimateSerializedBytes(key, entry);
    if (initialBytes <= maxEntryBytes || !entry || typeof entry !== 'object') {
      return {
        entry,
        bytes: initialBytes,
        compacted: false,
        fits: initialBytes <= maxEntryBytes
      };
    }

    const cloned = Object.assign({}, entry);
    let compacted = false;
    if (cloned.images && typeof cloned.images === 'object' && !Array.isArray(cloned.images)) {
      const trimmedImages = {};
      let removedHeavyImage = false;
      for (const [imgKey, imgVal] of Object.entries(cloned.images)) {
        if (estimateSerializedBytes(imgKey, imgVal) <= 2048) {
          trimmedImages[imgKey] = imgVal;
        } else {
          removedHeavyImage = true;
        }
      }
      if (removedHeavyImage) {
        compacted = true;
        cloned.images = Object.keys(trimmedImages).length > 0 ? trimmedImages : null;
        const existingNotes = Array.isArray(cloned.notes) ? cloned.notes.slice() : [];
        const omitNote = 'Note: Heavy embedded images were omitted from persistent cache to stay within entry size limit.';
        if (!existingNotes.includes(omitNote)) {
          existingNotes.push(omitNote);
        }
        cloned.notes = existingNotes;
      }
    }

    const nextBytes = estimateSerializedBytes(key, cloned);
    return {
      entry: cloned,
      bytes: nextBytes,
      compacted,
      fits: nextBytes <= maxEntryBytes
    };
  }

  function planBoundedEviction(options) {
    const opts = options || {};
    const maxEntries = Math.max(1, Math.floor(opts.maxEntries || 1));
    const maxBytes = typeof opts.maxBytes === 'number' && opts.maxBytes > 0 ? Math.floor(opts.maxBytes) : 0;
    const defaultBytes = typeof opts.defaultEntryBytes === 'number' && opts.defaultEntryBytes > 0 ? opts.defaultEntryBytes : 512;
    const protectedSet = new Set(opts.protectedKeys || []);
    const skipSet = new Set(opts.skipKeys || []);

    const kept = normalizeIndexMap(opts.index);
    const keptBytesMap = {};
    let totalBytes = 0;
    for (const key of Object.keys(kept)) {
      const rawB = opts.entryBytes && typeof opts.entryBytes[key] === 'number' && Number.isFinite(opts.entryBytes[key]) && opts.entryBytes[key] > 0
        ? Math.floor(opts.entryBytes[key])
        : defaultBytes;
      keptBytesMap[key] = rawB;
      totalBytes += rawB;
    }

    let remainingCount = Object.keys(kept).length;
    const needsCountTrim = remainingCount > maxEntries;
    const needsBytesTrim = maxBytes > 0 && totalBytes > maxBytes;

    if (!needsCountTrim && !needsBytesTrim) {
      return {
        kept,
        keptBytesMap,
        evicted: [],
        keptCount: remainingCount,
        keptBytes: totalBytes,
        evictedBytes: 0,
        protectedRemainingCount: Object.keys(kept).filter((k) => protectedSet.has(k)).length,
        status: 'ok'
      };
    }

    const sorted = Object.entries(kept).sort((a, b) => {
      const diff = a[1] - b[1];
      if (diff !== 0) return diff;
      return a[0].localeCompare(b[0]);
    });

    const evicted = [];
    let evictedBytes = 0;
    for (const [key] of sorted) {
      if (remainingCount <= maxEntries && (maxBytes <= 0 || totalBytes <= maxBytes)) break;
      if (protectedSet.has(key) || skipSet.has(key)) continue;
      const b = keptBytesMap[key] || 0;
      delete kept[key];
      delete keptBytesMap[key];
      totalBytes = Math.max(0, totalBytes - b);
      evictedBytes += b;
      remainingCount--;
      evicted.push(key);
    }

    const stillOverBudget = remainingCount > maxEntries || (maxBytes > 0 && totalBytes > maxBytes);
    return {
      kept,
      keptBytesMap,
      evicted,
      keptCount: remainingCount,
      keptBytes: totalBytes,
      evictedBytes,
      protectedRemainingCount: Object.keys(kept).filter((k) => protectedSet.has(k)).length,
      status: stillOverBudget ? 'all_protected' : evicted.length > 0 ? 'evicted' : 'ok'
    };
  }

