// --- Storage Retention: Classification, Payload Sizing, & Legacy Podcast Normalization ---

export const STORAGE_SCHEMA_VERSION = 1;
export const CACHE_MAX_BYTES = 4 * 1024 * 1024; // ~4 MiB approx serialized chars for summary/transcript cache
export const MAX_CACHE_ENTRY_BYTES = 750 * 1024; // ~750 KiB approx per-entry guard
export const MAX_PODCAST_CACHE = 40;
export const PODCAST_MAX_BYTES = 2 * 1024 * 1024; // ~2 MiB approx serialized chars for podcast cache
export const MAX_PODCAST_ENTRY_BYTES = 256 * 1024; // ~256 KiB approx per-entry guard
export const MAX_AI_MADE_CACHE = 500;
export const MAX_MODELS_CACHE_KEYS = 25;
export const STALE_WINDOW_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MODELS_CACHE_PRUNE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const MANAGED_SUMMARY_CACHE_PREFIXES = ['sum:', 'sut:', 'trn:', 'trt:'] as const;

export type StorageRetentionClass = 'A' | 'B' | 'C' | 'D' | 'E' | 'unknown';

export interface StorageNamespaceClassification {
  retentionClass: StorageRetentionClass;
  namespace: string;
  managed: boolean;
  regenerable: boolean;
  protectedByDefault: boolean;
}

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
  'lastWindowBounds',
  'lastHistoryBounds',
  'lastQuickMenuBounds',
  'lastSettingsBounds',
  'debug_mode',
  'ytais_storage_schema',
  'yt_summariser_storage_schema',
  'lastTtsPitch'
]);

export function classifyStorageNamespace(key: string): StorageNamespaceClassification {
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

/**
 * Estimates approximate serialized character payload size (NOT exact physical browser disk/quota bytes).
 */
export function estimateSerializedBytes(key: string, value: unknown): number {
  const keyLen = typeof key === 'string' ? key.length : 0;
  if (value === undefined) return keyLen;
  if (typeof value === 'string') return keyLen + value.length;
  if (typeof value === 'number' || typeof value === 'boolean') return keyLen + String(value).length;
  if (value === null) return keyLen + 4;
  try {
    const serialized = JSON.stringify(value);
    return keyLen + (typeof serialized === 'string' ? serialized.length : 16);
  } catch {
    return keyLen + 64;
  }
}

export function normalizeTimestampValue(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    return val;
  }
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    const ts = (val as { ts?: unknown; updatedAt?: unknown }).ts ?? (val as { updatedAt?: unknown }).updatedAt;
    if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
      return ts;
    }
  }
  return typeof fallback === 'number' && Number.isFinite(fallback) && fallback >= 0 ? fallback : 0;
}

export function normalizeIndexMap(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!k || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    out[k] = normalizeTimestampValue(v, 0);
  }
  return out;
}

export function hasPodcastUserInteractions(episode: unknown): boolean {
  if (!episode || typeof episode !== 'object') return false;
  const turns = (episode as { turns?: unknown }).turns;
  if (!Array.isArray(turns)) return false;
  return turns.some(
    (t) => Boolean(t && typeof t === 'object' && ((t as any).isUser === true || (t as any).isVoiceInput === true || (t as any).isResponse === true))
  );
}

export function classifyPodcastRetention(
  episode: unknown,
  isActiveWindow = false
): 'active_protected' | 'user_content_protected' | 'regenerable' {
  if (isActiveWindow) return 'active_protected';
  if (hasPodcastUserInteractions(episode)) return 'user_content_protected';
  return 'regenerable';
}

function computeStableLegacyPodcastHash(seed: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export function normalizeLegacyPodcastEpisode<T extends Record<string, any>>(
  raw: unknown,
  videoId: string
): { episode: (T & { episodeId: string; updatedAt: number }) | null; migrated: boolean } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { episode: null, migrated: false };
  }
  const ep = raw as Record<string, any>;
  if (!Array.isArray(ep.turns)) {
    return { episode: null, migrated: false };
  }

  let migrated = false;
  const createdAt = normalizeTimestampValue(ep.createdAt, 0);
  const existingEpisodeId = typeof ep.episodeId === 'string' ? ep.episodeId.trim() : '';
  let episodeId = existingEpisodeId;
  if (!episodeId) {
    const firstTurnText = typeof ep.turns[0]?.text === 'string' ? ep.turns[0].text.slice(0, 64) : '';
    const seed = `${videoId || ''}|${String(ep.title || '')}|${createdAt}|${ep.turns.length}|${firstTurnText}`;
    episodeId = `pod_legacy_${computeStableLegacyPodcastHash(seed)}`;
    migrated = true;
  }

  const existingUpdatedAt = normalizeTimestampValue(ep.updatedAt, 0);
  const updatedAt = existingUpdatedAt > 0 ? existingUpdatedAt : createdAt;
  if (typeof ep.updatedAt !== 'number' || !Number.isFinite(ep.updatedAt) || ep.updatedAt < 0) {
    migrated = true;
  }

  if (!migrated) {
    return {
      episode: ep as T & { episodeId: string; updatedAt: number },
      migrated: false
    };
  }

  return {
    episode: Object.assign({}, ep, {
      episodeId,
      updatedAt
    }) as T & { episodeId: string; updatedAt: number },
    migrated: true
  };
}
