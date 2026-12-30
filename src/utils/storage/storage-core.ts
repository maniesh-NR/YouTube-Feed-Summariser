import {
  MAX_AI_MADE_CACHE,
  STORAGE_SCHEMA_VERSION,
  classifyPodcastRetention,
  estimateSerializedBytes,
  evaluateStorageMigrationState,
  normalizeIndexMap,
  normalizeTimestampValue
} from '../userscript-helpers';

export const SIM_STORAGE_SCHEMA_KEY = 'yt_summariser_storage_schema';
export const SIM_CACHE_DATA_KEY = 'yt_summariser_cache_v1';
export const SIM_CACHE_INDEX_KEY = 'yt_summariser_cache_index';
export const SIM_CACHE_META_KEY = 'yt_summariser_cache_meta';
export const SIM_POD_PREFIX = 'yt_summariser_pod_';
export const SIM_POD_INDEX_KEY = 'yt_summariser_pod_index';
export const SIM_POD_META_KEY = 'yt_summariser_pod_meta';
export const SIM_CHAT_PREFIX = 'yt_summariser_chat_';
export const SIM_CHAT_INDEX_KEY = 'yt_summariser_chat_index';
export const SIM_DRAFT_PREFIX = 'yt_summariser_draft_';
export const SIM_DRAFT_INDEX_KEY = 'yt_summariser_draft_index';
export const SIM_AI_MADE_INDEX_KEY = 'yt_summariser_ai_made_index';

export const MAX_SIM_SUMMARY_CACHE = 100;
export const MAX_SIM_CHAT_CACHE = 100;
export const MAX_SIM_DRAFT_CACHE = 200;
export const MAX_SIM_AI_MADE_CACHE = MAX_AI_MADE_CACHE;

export interface SimStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  readonly length: number;
  key(index: number): string | null;
}

export interface SimCacheMeta {
  entryBytes: Record<string, number>;
  invalidationSeq: number;
  videoInvalidatedAt: Record<string, number>;
  repairedAt?: number;
}

export interface SimPodMeta {
  entryBytes: Record<string, number>;
  invalidationSeq: number;
  repairedAt?: number;
}

export interface SimStorageSchemaRecord {
  version: number;
  status: 'in_progress' | 'complete';
  startedAt?: number;
  completedAt?: number;
}

export function getBrowserLocalStorage(): SimStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function isSimQuotaError(err: unknown): boolean {
  if (!err) return false;
  const e = err as { name?: unknown; code?: unknown; message?: unknown };
  const name = typeof e.name === 'string' ? e.name : '';
  const msg = typeof e.message === 'string' ? e.message : '';
  const code = typeof e.code === 'number' ? e.code : -1;
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    code === 22 ||
    code === 1014 ||
    /quota|exceeded|storage full|space/i.test(msg)
  );
}

export function listSimStorageKeys(storage: SimStorageLike | null): string[] {
  if (!storage) return [];
  const keys: string[] = [];
  try {
    const len = storage.length;
    for (let i = 0; i < len; i++) {
      const k = storage.key(i);
      if (k) keys.push(k);
    }
  } catch {
    return [];
  }
  return keys;
}

export function isSimFutureSchemaDeferred(storage: SimStorageLike | null): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(SIM_STORAGE_SCHEMA_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    const evalState = evaluateStorageMigrationState(parsed, STORAGE_SCHEMA_VERSION);
    return evalState.action === 'defer_future';
  } catch {
    return false;
  }
}

export function safeSimGetJson<T>(
  storage: SimStorageLike | null,
  key: string,
  fallback: T
): { ok: boolean; value: T; corrupted: boolean } {
  if (!storage) return { ok: false, value: fallback, corrupted: false };
  try {
    const raw = storage.getItem(key);
    if (raw === null) return { ok: true, value: fallback, corrupted: false };
    const parsed = JSON.parse(raw) as T;
    return { ok: true, value: parsed, corrupted: false };
  } catch {
    return { ok: false, value: fallback, corrupted: true };
  }
}

export function safeSimGetString(storage: SimStorageLike | null, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSimRemove(storage: SimStorageLike | null, key: string): boolean {
  if (!storage) return false;
  if (isSimFutureSchemaDeferred(storage)) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function getSimCacheMeta(storage: SimStorageLike | null): SimCacheMeta {
  const res = safeSimGetJson<Record<string, unknown>>(storage, SIM_CACHE_META_KEY, {});
  const raw = res.value && typeof res.value === 'object' && !Array.isArray(res.value) ? res.value : {};
  return {
    entryBytes: normalizeIndexMap(raw.entryBytes),
    invalidationSeq:
      typeof raw.invalidationSeq === 'number' && Number.isFinite(raw.invalidationSeq)
        ? Math.max(0, Math.floor(raw.invalidationSeq))
        : 0,
    videoInvalidatedAt: normalizeIndexMap(raw.videoInvalidatedAt),
    repairedAt: typeof raw.repairedAt === 'number' && Number.isFinite(raw.repairedAt) ? raw.repairedAt : undefined
  };
}

export function getSimPodMeta(storage: SimStorageLike | null): SimPodMeta {
  const res = safeSimGetJson<Record<string, unknown>>(storage, SIM_POD_META_KEY, {});
  const raw = res.value && typeof res.value === 'object' && !Array.isArray(res.value) ? res.value : {};
  return {
    entryBytes: normalizeIndexMap(raw.entryBytes),
    invalidationSeq:
      typeof raw.invalidationSeq === 'number' && Number.isFinite(raw.invalidationSeq)
        ? Math.max(0, Math.floor(raw.invalidationSeq))
        : 0,
    repairedAt: typeof raw.repairedAt === 'number' && Number.isFinite(raw.repairedAt) ? raw.repairedAt : undefined
  };
}

export function freeRegenerableSimStorageForQuota(
  storage: SimStorageLike | null,
  openWindowIds: Iterable<string> = [],
  excludeVideoId = ''
): { freedCount: number; freedBytes: number } {
  if (!storage || isSimFutureSchemaDeferred(storage)) {
    return { freedCount: 0, freedBytes: 0 };
  }
  const openSet = new Set<string>(openWindowIds);
  if (excludeVideoId) openSet.add(excludeVideoId);

  let freedCount = 0;
  let freedBytes = 0;

  // Step 1: Evict oldest closed summary cache items from yt_summariser_cache_v1
  const cacheRes = safeSimGetJson<Record<string, unknown>>(storage, SIM_CACHE_DATA_KEY, {});
  const cacheIdxRes = safeSimGetJson<Record<string, unknown>>(storage, SIM_CACHE_INDEX_KEY, {});
  const cacheMap =
    cacheRes.value && typeof cacheRes.value === 'object' && !Array.isArray(cacheRes.value)
      ? { ...cacheRes.value }
      : {};
  const cacheIdx = normalizeIndexMap(cacheIdxRes.value);
  const candidates = Object.keys(cacheMap)
    .filter((vid) => !openSet.has(vid))
    .map((vid) => ({
      vid,
      ts: cacheIdx[vid] || normalizeTimestampValue((cacheMap[vid] as any)?.timestamp, 0),
      bytes: estimateSerializedBytes(vid, cacheMap[vid])
    }))
    .sort((a, b) => a.ts - b.ts || a.vid.localeCompare(b.vid));

  const targetSummaryCount = Math.min(candidates.length, Math.max(1, Math.ceil(candidates.length * 0.5)));
  for (let i = 0; i < targetSummaryCount; i++) {
    const victim = candidates[i];
    delete cacheMap[victim.vid];
    delete cacheIdx[victim.vid];
    freedCount++;
    freedBytes += victim.bytes;
  }
  if (freedCount > 0) {
    try {
      storage.setItem(SIM_CACHE_DATA_KEY, JSON.stringify(cacheMap));
      storage.setItem(SIM_CACHE_INDEX_KEY, JSON.stringify(cacheIdx));
      const meta = getSimCacheMeta(storage);
      for (let i = 0; i < targetSummaryCount; i++) {
        delete meta.entryBytes[candidates[i].vid];
      }
      storage.setItem(SIM_CACHE_META_KEY, JSON.stringify(meta));
    } catch {
      // ignore if still constrained
    }
  }

  // Step 2: Evict closed non-Q&A podcast episodes (NEVER touch Class E user Q&A or Class A data)
  const podKeys = listSimStorageKeys(storage).filter((k) => k.startsWith(SIM_POD_PREFIX));
  const podIdx = normalizeIndexMap(safeSimGetJson<Record<string, unknown>>(storage, SIM_POD_INDEX_KEY, {}).value);
  const podCandidates: Array<{ key: string; vid: string; ts: number; bytes: number }> = [];
  for (const k of podKeys) {
    const vid = k.slice(SIM_POD_PREFIX.length);
    if (!vid || openSet.has(vid)) continue;
    const epRes = safeSimGetJson<unknown>(storage, k, null);
    if (epRes.corrupted || classifyPodcastRetention(epRes.value, false) === 'regenerable') {
      podCandidates.push({
        key: k,
        vid,
        ts: podIdx[vid] || normalizeTimestampValue((epRes.value as any)?.updatedAt, 0),
        bytes: estimateSerializedBytes(k, epRes.value)
      });
    }
  }
  podCandidates.sort((a, b) => a.ts - b.ts || a.vid.localeCompare(b.vid));
  const podMeta = getSimPodMeta(storage);
  let podChanged = false;
  for (const p of podCandidates) {
    try {
      storage.removeItem(p.key);
      delete podIdx[p.vid];
      delete podMeta.entryBytes[p.vid];
      freedCount++;
      freedBytes += p.bytes;
      podChanged = true;
    } catch {
      // continue
    }
  }
  if (podChanged) {
    try {
      storage.setItem(SIM_POD_INDEX_KEY, JSON.stringify(podIdx));
      storage.setItem(SIM_POD_META_KEY, JSON.stringify(podMeta));
    } catch {
      // ignore
    }
  }

  // Step 3: Clear regenerable Class D AI-made index if needed
  const aiIdxStr = safeSimGetString(storage, SIM_AI_MADE_INDEX_KEY);
  if (aiIdxStr) {
    try {
      storage.removeItem(SIM_AI_MADE_INDEX_KEY);
      freedBytes += aiIdxStr.length;
      freedCount++;
    } catch {
      // ignore
    }
  }

  return { freedCount, freedBytes };
}

export function safeSimSetString(
  storage: SimStorageLike | null,
  key: string,
  val: string,
  options: { openWindowIds?: Iterable<string>; excludeVideoId?: string; retryWithEviction?: boolean } = {}
): { ok: boolean; quotaRecovered?: boolean; reason?: string; error?: unknown } {
  if (!storage) return { ok: false, reason: 'no_storage' };
  if (key !== SIM_STORAGE_SCHEMA_KEY && isSimFutureSchemaDeferred(storage)) {
    return { ok: false, reason: 'future_schema_deferred' };
  }
  try {
    storage.setItem(key, val);
    return { ok: true };
  } catch (err) {
    if (isSimQuotaError(err) && options.retryWithEviction !== false) {
      freeRegenerableSimStorageForQuota(storage, options.openWindowIds || [], options.excludeVideoId || '');
      try {
        storage.setItem(key, val);
        return { ok: true, quotaRecovered: true };
      } catch (err2) {
        return { ok: false, reason: isSimQuotaError(err2) ? 'quota_exceeded' : 'storage_error', error: err2 };
      }
    }
    return { ok: false, reason: isSimQuotaError(err) ? 'quota_exceeded' : 'storage_error', error: err };
  }
}

export function safeSimSetJson(
  storage: SimStorageLike | null,
  key: string,
  val: unknown,
  options: { openWindowIds?: Iterable<string>; excludeVideoId?: string; retryWithEviction?: boolean } = {}
): { ok: boolean; quotaRecovered?: boolean; reason?: string; error?: unknown } {
  try {
    const serialized = JSON.stringify(val);
    return safeSimSetString(storage, key, serialized, options);
  } catch (err) {
    return { ok: false, reason: 'serialize_error', error: err };
  }
}

export function captureSimCacheAsyncToken(
  storage: SimStorageLike | null,
  videoId: string
): { cacheEpoch: number; videoEpoch: number } {
  const meta = getSimCacheMeta(storage);
  return {
    cacheEpoch: meta.invalidationSeq || 0,
    videoEpoch: videoId && typeof meta.videoInvalidatedAt[videoId] === 'number' ? meta.videoInvalidatedAt[videoId] : 0
  };
}

export function isSimCacheWriteSuppressed(
  storage: SimStorageLike | null,
  videoId: string,
  expectedCacheEpoch: number | undefined,
  expectedVideoEpoch: number | undefined,
  openWindowIds: Iterable<string> = []
): boolean {
  if (expectedCacheEpoch === undefined && expectedVideoEpoch === undefined) return false;
  const meta = getSimCacheMeta(storage);
  const curVideoEpoch =
    videoId && typeof meta.videoInvalidatedAt[videoId] === 'number' ? meta.videoInvalidatedAt[videoId] : 0;
  if (expectedVideoEpoch !== undefined && curVideoEpoch > expectedVideoEpoch) {
    return true;
  }
  if (expectedCacheEpoch !== undefined && (meta.invalidationSeq || 0) > expectedCacheEpoch) {
    const openSet = new Set<string>(openWindowIds);
    if (!videoId || !openSet.has(videoId)) {
      return true;
    }
  }
  return false;
}
