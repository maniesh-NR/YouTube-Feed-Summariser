// --- Execution 4C-3 (M-03, M-04 & ASYNC-OBS-02): Storage Classification, Index Reconciliation, Bounded Eviction & Migration ---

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

export function isActiveWindowRecordForProtection(
  winMeta: unknown,
  nowMs: number = Date.now(),
  staleTtlMs: number = STALE_WINDOW_TTL_MS
): boolean {
  if (!winMeta || typeof winMeta !== 'object' || Array.isArray(winMeta)) return false;
  const meta = winMeta as { busy?: unknown; status?: unknown; hb?: unknown; created?: unknown };
  if (meta.busy === true || meta.status === 'loading') return true;
  const lastActivity = normalizeTimestampValue(meta.hb, normalizeTimestampValue(meta.created, 0));
  if (lastActivity > 0 && nowMs - lastActivity > Math.max(60000, staleTtlMs)) {
    return false;
  }
  return true;
}

export function compactOversizedCacheEntry<T extends Record<string, any>>(
  entry: T,
  maxEntryBytes: number = MAX_CACHE_ENTRY_BYTES,
  key = ''
): { entry: T; bytes: number; compacted: boolean; fits: boolean } {
  const initialBytes = estimateSerializedBytes(key, entry);
  if (initialBytes <= maxEntryBytes || !entry || typeof entry !== 'object') {
    return {
      entry,
      bytes: initialBytes,
      compacted: false,
      fits: initialBytes <= maxEntryBytes
    };
  }

  const cloned: Record<string, any> = Object.assign({}, entry);
  let compacted = false;
  if (cloned.images && typeof cloned.images === 'object' && !Array.isArray(cloned.images)) {
    const trimmedImages: Record<string, any> = {};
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
    entry: cloned as T,
    bytes: nextBytes,
    compacted,
    fits: nextBytes <= maxEntryBytes
  };
}

export interface BoundedEvictionResult {
  kept: Record<string, number>;
  keptBytesMap: Record<string, number>;
  evicted: string[];
  keptCount: number;
  keptBytes: number;
  evictedBytes: number;
  protectedRemainingCount: number;
  status: 'ok' | 'evicted' | 'all_protected';
}

export function planBoundedEviction(options: {
  index: Record<string, number>;
  entryBytes?: Record<string, number> | null;
  maxEntries: number;
  maxBytes?: number;
  protectedKeys?: Iterable<string>;
  skipKeys?: Iterable<string>;
  defaultEntryBytes?: number;
}): BoundedEvictionResult {
  const maxEntries = Math.max(1, Math.floor(options.maxEntries || 1));
  const maxBytes = typeof options.maxBytes === 'number' && options.maxBytes > 0 ? Math.floor(options.maxBytes) : 0;
  const defaultBytes = typeof options.defaultEntryBytes === 'number' && options.defaultEntryBytes > 0 ? options.defaultEntryBytes : 512;
  const protectedSet = new Set<string>(options.protectedKeys || []);
  const skipSet = new Set<string>(options.skipKeys || []);

  const kept = normalizeIndexMap(options.index);
  const keptBytesMap: Record<string, number> = {};
  let totalBytes = 0;
  for (const key of Object.keys(kept)) {
    const rawB = options.entryBytes && typeof options.entryBytes[key] === 'number' && Number.isFinite(options.entryBytes[key]) && options.entryBytes[key] > 0
      ? Math.floor(options.entryBytes[key])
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

  const evicted: string[] = [];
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

export function extractVideoIdFromManagedCacheKey(key: string): string {
  if (!key || typeof key !== 'string') return '';
  if (!MANAGED_SUMMARY_CACHE_PREFIXES.some((p) => key.startsWith(p))) return '';
  const rest = key.slice(4);
  if (!rest) return '';
  const colonIdx = rest.indexOf(':');
  if (colonIdx > 0 && colonIdx < rest.length - 1) {
    return rest.slice(colonIdx + 1);
  }
  return rest;
}

export function isValidManagedCachePayload(entry: unknown): boolean {
  return Boolean(
    entry &&
      typeof entry === 'object' &&
      !Array.isArray(entry) &&
      typeof (entry as { text?: unknown }).text === 'string' &&
      ((entry as { text: string }).text).length > 0
  );
}

export function reconcileCacheIndexSnapshot(options: {
  rawIndex: unknown;
  rawEntryBytes?: unknown;
  allStorageKeys?: string[] | null;
  readValue: (key: string) => unknown;
  openWindowIds?: Iterable<string>;
  nowMs?: number;
}): {
  index: Record<string, number>;
  entryBytes: Record<string, number>;
  totalBytes: number;
  adopted: string[];
  pruned: string[];
  openProtectedCount: number;
  mutated: boolean;
} {
  const nowMs = typeof options.nowMs === 'number' && Number.isFinite(options.nowMs) ? options.nowMs : Date.now();
  const prevIdx = normalizeIndexMap(options.rawIndex);
  const rawBytes = options.rawEntryBytes && typeof options.rawEntryBytes === 'object' && !Array.isArray(options.rawEntryBytes)
    ? (options.rawEntryBytes as Record<string, unknown>)
    : {};
  const openSet = new Set<string>(options.openWindowIds || []);

  const index: Record<string, number> = {};
  const entryBytes: Record<string, number> = {};
  const pruned: string[] = [];
  const adopted: string[] = [];
  let mutated = !options.rawIndex || typeof options.rawIndex !== 'object' || Array.isArray(options.rawIndex);

  for (const [k, ts] of Object.entries(prevIdx)) {
    if (!MANAGED_SUMMARY_CACHE_PREFIXES.some((p) => k.startsWith(p))) {
      pruned.push(k);
      mutated = true;
      continue;
    }
    const val = options.readValue(k);
    if (!isValidManagedCachePayload(val)) {
      pruned.push(k);
      mutated = true;
      continue;
    }
    const payload = val as Record<string, unknown>;
    const resolvedTs = ts > 0 ? ts : normalizeTimestampValue(payload.ts2, normalizeTimestampValue(payload.ts, nowMs));
    if (resolvedTs !== ts) mutated = true;
    index[k] = resolvedTs;
    const prevByteVal = rawBytes[k];
    entryBytes[k] =
      typeof prevByteVal === 'number' && Number.isFinite(prevByteVal) && prevByteVal > 0
        ? Math.floor(prevByteVal)
        : estimateSerializedBytes(k, payload);
  }

  if (Array.isArray(options.allStorageKeys)) {
    for (const k of options.allStorageKeys) {
      if (!k || k in index || !MANAGED_SUMMARY_CACHE_PREFIXES.some((p) => k.startsWith(p))) continue;
      const val = options.readValue(k);
      if (!isValidManagedCachePayload(val)) continue;
      const payload = val as Record<string, unknown>;
      index[k] = normalizeTimestampValue(payload.ts2, normalizeTimestampValue(payload.ts, nowMs));
      entryBytes[k] = estimateSerializedBytes(k, payload);
      adopted.push(k);
      mutated = true;
    }
  }

  let totalBytes = 0;
  let openProtectedCount = 0;
  for (const k of Object.keys(index)) {
    totalBytes += entryBytes[k] || 0;
    const vid = extractVideoIdFromManagedCacheKey(k);
    if (vid && openSet.has(vid)) {
      openProtectedCount++;
    }
  }

  return {
    index,
    entryBytes,
    totalBytes,
    adopted,
    pruned,
    openProtectedCount,
    mutated
  };
}

export function planCacheClear(options: {
  allStorageKeys: string[];
  rawIndex: unknown;
  rawEntryBytes?: unknown;
  readValue: (key: string) => unknown;
  openWindowIds: Iterable<string>;
  prevInvalidationSeq?: number;
  nowMs?: number;
}): {
  deleteCacheKeys: string[];
  preservedCacheKeys: string[];
  nextCacheIndex: Record<string, number>;
  nextCacheEntryBytes: Record<string, number>;
  deletePodKeys: string[];
  preservedPodKeys: string[];
  nextInvalidationSeq: number;
} {
  const nowMs = typeof options.nowMs === 'number' && Number.isFinite(options.nowMs) ? options.nowMs : Date.now();
  const openSet = new Set<string>(options.openWindowIds || []);
  const prevIdx = normalizeIndexMap(options.rawIndex);
  const rawBytes = options.rawEntryBytes && typeof options.rawEntryBytes === 'object' && !Array.isArray(options.rawEntryBytes)
    ? (options.rawEntryBytes as Record<string, unknown>)
    : {};

  const candidateCacheKeys = new Set<string>();
  for (const k of options.allStorageKeys || []) {
    if (MANAGED_SUMMARY_CACHE_PREFIXES.some((p) => k.startsWith(p))) candidateCacheKeys.add(k);
  }
  for (const k of Object.keys(prevIdx)) {
    if (MANAGED_SUMMARY_CACHE_PREFIXES.some((p) => k.startsWith(p))) candidateCacheKeys.add(k);
  }

  const deleteCacheKeys: string[] = [];
  const preservedCacheKeys: string[] = [];
  const nextCacheIndex: Record<string, number> = {};
  const nextCacheEntryBytes: Record<string, number> = {};

  for (const k of candidateCacheKeys) {
    const vid = extractVideoIdFromManagedCacheKey(k);
    if (vid && openSet.has(vid)) {
      const val = options.readValue(k);
      if (isValidManagedCachePayload(val)) {
        const payload = val as Record<string, unknown>;
        preservedCacheKeys.push(k);
        const existingTs = prevIdx[k] || 0;
        nextCacheIndex[k] = existingTs > 0 ? existingTs : normalizeTimestampValue(payload.ts2, normalizeTimestampValue(payload.ts, nowMs));
        const prevB = rawBytes[k];
        nextCacheEntryBytes[k] =
          typeof prevB === 'number' && Number.isFinite(prevB) && prevB > 0
            ? Math.floor(prevB)
            : estimateSerializedBytes(k, payload);
      }
    } else {
      deleteCacheKeys.push(k);
    }
  }

  const deletePodKeys: string[] = [];
  const preservedPodKeys: string[] = [];
  for (const k of options.allStorageKeys || []) {
    if (!k.startsWith('pod:')) continue;
    const vid = k.slice(4);
    const val = options.readValue(k);
    const retention = classifyPodcastRetention(val, Boolean(vid && openSet.has(vid)));
    if (retention === 'regenerable') {
      deletePodKeys.push(k);
    } else {
      preservedPodKeys.push(k);
    }
  }

  const prevSeq = typeof options.prevInvalidationSeq === 'number' && Number.isFinite(options.prevInvalidationSeq)
    ? Math.max(0, Math.floor(options.prevInvalidationSeq))
    : 0;

  return {
    deleteCacheKeys,
    preservedCacheKeys,
    nextCacheIndex,
    nextCacheEntryBytes,
    deletePodKeys,
    preservedPodKeys,
    nextInvalidationSeq: prevSeq + 1
  };
}

export function pruneModelsCacheMap(
  rawCache: unknown,
  validKeyIds: Iterable<string> | null = null,
  maxEntries: number = MAX_MODELS_CACHE_KEYS,
  nowMs: number = Date.now(),
  maxAgeMs: number = MODELS_CACHE_PRUNE_TTL_MS
): { cache: Record<string, { ts: number; ids: string[] }>; prunedCount: number } {
  const validSet = validKeyIds ? new Set<string>(validKeyIds) : null;
  const cleaned: Record<string, { ts: number; ids: string[] }> = {};
  let prunedCount = 0;

  if (rawCache && typeof rawCache === 'object' && !Array.isArray(rawCache)) {
    for (const [k, v] of Object.entries(rawCache as Record<string, unknown>)) {
      if (!k || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (!v || typeof v !== 'object' || Array.isArray(v)) {
        prunedCount++;
        continue;
      }
      const ts = normalizeTimestampValue((v as { ts?: unknown }).ts, 0);
      const ids = Array.isArray((v as { ids?: unknown }).ids)
        ? (v as { ids: unknown[] }).ids.filter((id): id is string => typeof id === 'string' && id.length > 0)
        : [];
      if (ts <= 0 || (maxAgeMs > 0 && nowMs - ts > maxAgeMs)) {
        prunedCount++;
        continue;
      }
      if (validSet && validSet.size > 0 && !validSet.has(k)) {
        prunedCount++;
        continue;
      }
      cleaned[k] = { ts, ids };
    }
  }

  const safeMax = Math.max(1, Math.floor(maxEntries || MAX_MODELS_CACHE_KEYS));
  const keys = Object.keys(cleaned);
  if (keys.length > safeMax) {
    keys.sort((a, b) => {
      const diff = cleaned[a].ts - cleaned[b].ts;
      return diff !== 0 ? diff : a.localeCompare(b);
    });
    let rem = keys.length;
    for (const oldKey of keys) {
      if (rem <= safeMax) break;
      delete cleaned[oldKey];
      prunedCount++;
      rem--;
    }
  }

  return { cache: cleaned, prunedCount };
}

export function evaluateStorageMigrationState(
  rawSchema: unknown,
  targetVersion: number = STORAGE_SCHEMA_VERSION
): {
  action: 'run_fresh' | 'recover_interrupted' | 'noop_current' | 'defer_future';
  currentVersion: number;
  targetVersion: number;
} {
  if (!rawSchema || typeof rawSchema !== 'object' || Array.isArray(rawSchema)) {
    return { action: 'run_fresh', currentVersion: 0, targetVersion };
  }
  const s = rawSchema as { version?: unknown; status?: unknown };
  const ver = typeof s.version === 'number' && Number.isFinite(s.version) ? Math.floor(s.version) : 0;
  if (ver > targetVersion) {
    return { action: 'defer_future', currentVersion: ver, targetVersion };
  }
  if (s.status === 'in_progress') {
    return { action: 'recover_interrupted', currentVersion: ver, targetVersion };
  }
  if (ver === targetVersion && s.status === 'complete') {
    return { action: 'noop_current', currentVersion: ver, targetVersion };
  }
  return { action: 'run_fresh', currentVersion: ver, targetVersion };
}
