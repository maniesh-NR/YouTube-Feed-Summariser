import {
  CACHE_MAX_BYTES,
  MAX_AI_MADE_CACHE,
  MAX_CACHE_ENTRY_BYTES,
  MAX_PODCAST_CACHE,
  MAX_PODCAST_ENTRY_BYTES,
  PODCAST_MAX_BYTES,
  STORAGE_SCHEMA_VERSION,
  classifyPodcastRetention,
  compactOversizedCacheEntry,
  estimateSerializedBytes,
  evaluateStorageMigrationState,
  hasPodcastUserInteractions,
  normalizeIndexMap,
  normalizeLegacyPodcastEpisode,
  normalizeTimestampValue,
  planBoundedEviction,
  type PodcastEpisode
} from './userscript-helpers';
import type { ChatTurn, HistoryItem } from '../components/SimulatorTypes';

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

function isValidSimHistoryPayload(entry: unknown): entry is HistoryItem {
  return Boolean(
    entry &&
      typeof entry === 'object' &&
      !Array.isArray(entry) &&
      typeof (entry as HistoryItem).id === 'string' &&
      (entry as HistoryItem).id.length > 0 &&
      typeof (entry as HistoryItem).title === 'string'
  );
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

export function loadSimClosedSummaries(
  storage: SimStorageLike | null,
  openWindowIds: Iterable<string> = [],
  options: { reconcile?: boolean } = {}
): { items: HistoryItem[]; corrupted: boolean; repaired: boolean } {
  if (!storage) return { items: [], corrupted: false, repaired: false };
  const openSet = new Set<string>(openWindowIds);
  const cacheRes = safeSimGetJson<Record<string, unknown>>(storage, SIM_CACHE_DATA_KEY, {});
  const idxRes = safeSimGetJson<Record<string, unknown>>(storage, SIM_CACHE_INDEX_KEY, {});
  const corrupted = cacheRes.corrupted || idxRes.corrupted;
  const rawMap =
    cacheRes.value && typeof cacheRes.value === 'object' && !Array.isArray(cacheRes.value)
      ? cacheRes.value
      : {};
  const rawIdx = normalizeIndexMap(idxRes.value);
  const meta = getSimCacheMeta(storage);

  const items: HistoryItem[] = [];
  const validMap: Record<string, HistoryItem> = {};
  const nextIdx: Record<string, number> = {};
  const nextBytes: Record<string, number> = {};
  let repaired = false;

  for (const [vid, val] of Object.entries(rawMap)) {
    if (!vid || vid === '__proto__' || vid === 'constructor' || vid === 'prototype') continue;
    if (!isValidSimHistoryPayload(val)) {
      repaired = true;
      continue;
    }
    validMap[vid] = val;
    const ts = normalizeTimestampValue(rawIdx[vid], normalizeTimestampValue(val.timestamp, Date.now()));
    if (!(vid in rawIdx) || rawIdx[vid] !== ts) repaired = true;
    nextIdx[vid] = ts;
    nextBytes[vid] = meta.entryBytes[vid] || estimateSerializedBytes(vid, val);
    if (!openSet.has(vid)) {
      items.push(val);
    }
  }

  for (const vid of Object.keys(rawIdx)) {
    if (!(vid in validMap)) {
      repaired = true;
    }
  }

  if (options.reconcile !== false && repaired && !isSimFutureSchemaDeferred(storage)) {
    safeSimSetJson(storage, SIM_CACHE_DATA_KEY, validMap, { retryWithEviction: false });
    safeSimSetJson(storage, SIM_CACHE_INDEX_KEY, nextIdx, { retryWithEviction: false });
    safeSimSetJson(
      storage,
      SIM_CACHE_META_KEY,
      {
        ...meta,
        entryBytes: nextBytes,
        repairedAt: Date.now()
      },
      { retryWithEviction: false }
    );
  }

  items.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0) || a.id.localeCompare(b.id));
  return { items, corrupted, repaired };
}

export function saveSimClosedSummary(
  storage: SimStorageLike | null,
  item: HistoryItem,
  openWindowIds: Iterable<string> = [],
  asyncToken?: { cacheEpoch?: number; videoEpoch?: number }
): {
  ok: boolean;
  reason?: string;
  compacted?: boolean;
  evictedIds?: string[];
  status?: 'ok' | 'evicted' | 'all_protected';
  quotaRecovered?: boolean;
} {
  if (!storage || !item?.id) return { ok: false, reason: 'invalid_input' };
  if (isSimFutureSchemaDeferred(storage)) return { ok: false, reason: 'future_schema_deferred' };
  if (
    asyncToken &&
    isSimCacheWriteSuppressed(
      storage,
      item.id,
      asyncToken.cacheEpoch,
      asyncToken.videoEpoch,
      openWindowIds
    )
  ) {
    return { ok: false, reason: 'invalidated_during_flight' };
  }

  const now = Date.now();
  const payload: HistoryItem = {
    ...item,
    timestamp: normalizeTimestampValue(item.timestamp, now)
  };
  const compacted = compactOversizedCacheEntry(
    payload as unknown as Record<string, unknown>,
    MAX_CACHE_ENTRY_BYTES,
    item.id
  );
  if (!compacted.fits) {
    return { ok: false, reason: 'oversized_entry' };
  }

  const cacheRes = safeSimGetJson<Record<string, unknown>>(storage, SIM_CACHE_DATA_KEY, {});
  const map: Record<string, HistoryItem> = {};
  if (cacheRes.value && typeof cacheRes.value === 'object' && !Array.isArray(cacheRes.value)) {
    for (const [k, v] of Object.entries(cacheRes.value)) {
      if (isValidSimHistoryPayload(v)) {
        map[k] = v;
      }
    }
  }
  const idx = normalizeIndexMap(safeSimGetJson<Record<string, unknown>>(storage, SIM_CACHE_INDEX_KEY, {}).value);
  const meta = getSimCacheMeta(storage);

  map[item.id] = compacted.entry as unknown as HistoryItem;
  idx[item.id] = now;
  meta.entryBytes[item.id] = compacted.bytes;

  const openSet = new Set<string>(openWindowIds);
  const protectedKeys = new Set<string>();
  for (const k of Object.keys(idx)) {
    if (openSet.has(k)) protectedKeys.add(k);
  }

  const ev = planBoundedEviction({
    index: idx,
    entryBytes: meta.entryBytes,
    maxEntries: MAX_SIM_SUMMARY_CACHE,
    maxBytes: CACHE_MAX_BYTES,
    protectedKeys,
    skipKeys: [item.id],
    defaultEntryBytes: 2048
  });

  for (const oldId of ev.evicted) {
    delete map[oldId];
  }

  const dataWrite = safeSimSetJson(storage, SIM_CACHE_DATA_KEY, map, {
    openWindowIds,
    excludeVideoId: item.id
  });
  if (!dataWrite.ok) {
    return { ok: false, reason: dataWrite.reason || 'storage_error' };
  }

  safeSimSetJson(storage, SIM_CACHE_INDEX_KEY, ev.kept, { retryWithEviction: false });
  safeSimSetJson(
    storage,
    SIM_CACHE_META_KEY,
    {
      ...meta,
      entryBytes: ev.keptBytesMap
    },
    { retryWithEviction: false }
  );

  return {
    ok: true,
    compacted: compacted.compacted,
    evictedIds: ev.evicted,
    status: ev.status,
    quotaRecovered: dataWrite.quotaRecovered
  };
}

export function deleteSimCachedVideo(
  storage: SimStorageLike | null,
  videoId: string
): { ok: boolean; videoEpoch: number } {
  if (!storage || !videoId) return { ok: false, videoEpoch: 0 };
  if (isSimFutureSchemaDeferred(storage)) return { ok: false, videoEpoch: 0 };

  const cacheRes = safeSimGetJson<Record<string, unknown>>(storage, SIM_CACHE_DATA_KEY, {});
  if (cacheRes.value && typeof cacheRes.value === 'object' && !Array.isArray(cacheRes.value)) {
    const nextMap = { ...cacheRes.value };
    delete nextMap[videoId];
    safeSimSetJson(storage, SIM_CACHE_DATA_KEY, nextMap, { retryWithEviction: false });
  }

  const idx = normalizeIndexMap(safeSimGetJson<Record<string, unknown>>(storage, SIM_CACHE_INDEX_KEY, {}).value);
  delete idx[videoId];
  safeSimSetJson(storage, SIM_CACHE_INDEX_KEY, idx, { retryWithEviction: false });

  const meta = getSimCacheMeta(storage);
  delete meta.entryBytes[videoId];
  const prevVidEpoch = meta.videoInvalidatedAt[videoId] || 0;
  const nextVidEpoch = Math.max(prevVidEpoch + 1, Date.now());
  meta.videoInvalidatedAt[videoId] = nextVidEpoch;
  safeSimSetJson(storage, SIM_CACHE_META_KEY, meta, { retryWithEviction: false });

  // Delete associated podcast, chat & draft cleanly if explicitly deleting this video from history
  safeSimRemove(storage, SIM_POD_PREFIX + videoId);
  const podIdx = normalizeIndexMap(safeSimGetJson<Record<string, unknown>>(storage, SIM_POD_INDEX_KEY, {}).value);
  if (videoId in podIdx) {
    delete podIdx[videoId];
    safeSimSetJson(storage, SIM_POD_INDEX_KEY, podIdx, { retryWithEviction: false });
  }
  const podMeta = getSimPodMeta(storage);
  if (videoId in podMeta.entryBytes) {
    delete podMeta.entryBytes[videoId];
    safeSimSetJson(storage, SIM_POD_META_KEY, podMeta, { retryWithEviction: false });
  }

  safeSimRemove(storage, SIM_CHAT_PREFIX + videoId);
  const chatIdx = normalizeIndexMap(safeSimGetJson<Record<string, unknown>>(storage, SIM_CHAT_INDEX_KEY, {}).value);
  if (videoId in chatIdx) {
    delete chatIdx[videoId];
    safeSimSetJson(storage, SIM_CHAT_INDEX_KEY, chatIdx, { retryWithEviction: false });
  }

  safeSimRemove(storage, SIM_DRAFT_PREFIX + videoId);
  const draftIdx = normalizeIndexMap(safeSimGetJson<Record<string, unknown>>(storage, SIM_DRAFT_INDEX_KEY, {}).value);
  if (videoId in draftIdx) {
    delete draftIdx[videoId];
    safeSimSetJson(storage, SIM_DRAFT_INDEX_KEY, draftIdx, { retryWithEviction: false });
  }

  return { ok: true, videoEpoch: nextVidEpoch };
}

export function clearSimHistoryCache(
  storage: SimStorageLike | null,
  openWindowIds: Iterable<string> = []
): {
  ok: boolean;
  deletedCacheCount: number;
  preservedOpenCount: number;
  deletedPodCount: number;
  preservedPodCount: number;
  preservedProtectedPodCount: number;
  invalidationSeq: number;
} {
  if (!storage || isSimFutureSchemaDeferred(storage)) {
    return {
      ok: false,
      deletedCacheCount: 0,
      preservedOpenCount: 0,
      deletedPodCount: 0,
      preservedPodCount: 0,
      preservedProtectedPodCount: 0,
      invalidationSeq: 0
    };
  }
  const openSet = new Set<string>(openWindowIds);
  const cacheRes = safeSimGetJson<Record<string, unknown>>(storage, SIM_CACHE_DATA_KEY, {});
  const oldMap =
    cacheRes.value && typeof cacheRes.value === 'object' && !Array.isArray(cacheRes.value)
      ? cacheRes.value
      : {};
  const oldIdx = normalizeIndexMap(safeSimGetJson<Record<string, unknown>>(storage, SIM_CACHE_INDEX_KEY, {}).value);
  const oldMeta = getSimCacheMeta(storage);

  const nextMap: Record<string, HistoryItem> = {};
  const nextIdx: Record<string, number> = {};
  const nextBytes: Record<string, number> = {};
  let deletedCacheCount = 0;
  let preservedOpenCount = 0;

  for (const [vid, val] of Object.entries(oldMap)) {
    if (openSet.has(vid) && isValidSimHistoryPayload(val)) {
      nextMap[vid] = val;
      nextIdx[vid] = oldIdx[vid] || normalizeTimestampValue(val.timestamp, Date.now());
      nextBytes[vid] = oldMeta.entryBytes[vid] || estimateSerializedBytes(vid, val);
      preservedOpenCount++;
    } else {
      deletedCacheCount++;
    }
  }

  const nextSeq = (oldMeta.invalidationSeq || 0) + 1;
  safeSimSetJson(storage, SIM_CACHE_DATA_KEY, nextMap, { retryWithEviction: false });
  safeSimSetJson(storage, SIM_CACHE_INDEX_KEY, nextIdx, { retryWithEviction: false });
  safeSimSetJson(
    storage,
    SIM_CACHE_META_KEY,
    {
      entryBytes: nextBytes,
      invalidationSeq: nextSeq,
      videoInvalidatedAt: oldMeta.videoInvalidatedAt || {},
      repairedAt: Date.now()
    },
    { retryWithEviction: false }
  );

  // Clean closed regenerable podcasts while protecting open windows & user Q&A episodes (Class E)
  const podKeys = listSimStorageKeys(storage).filter((k) => k.startsWith(SIM_POD_PREFIX));
  const nextPodIdx: Record<string, number> = {};
  const nextPodBytes: Record<string, number> = {};
  let deletedPodCount = 0;
  let preservedPodCount = 0;
  let preservedProtectedPodCount = 0;

  for (const pk of podKeys) {
    const vid = pk.slice(SIM_POD_PREFIX.length);
    const epRes = safeSimGetJson<unknown>(storage, pk, null);
    const retention = classifyPodcastRetention(epRes.value, Boolean(vid && openSet.has(vid)));
    if (retention === 'regenerable' || epRes.corrupted) {
      safeSimRemove(storage, pk);
      deletedPodCount++;
    } else {
      const norm = normalizeLegacyPodcastEpisode(epRes.value, vid);
      if (norm.episode) {
        nextPodIdx[vid] = normalizeTimestampValue(norm.episode.updatedAt, Date.now());
        nextPodBytes[vid] = estimateSerializedBytes(pk, norm.episode);
        preservedPodCount++;
        if (hasPodcastUserInteractions(norm.episode)) {
          preservedProtectedPodCount++;
        }
      }
    }
  }

  safeSimSetJson(storage, SIM_POD_INDEX_KEY, nextPodIdx, { retryWithEviction: false });
  safeSimSetJson(
    storage,
    SIM_POD_META_KEY,
    {
      entryBytes: nextPodBytes,
      invalidationSeq: nextSeq,
      repairedAt: Date.now()
    },
    { retryWithEviction: false }
  );

  return {
    ok: true,
    deletedCacheCount,
    preservedOpenCount,
    deletedPodCount,
    preservedPodCount,
    preservedProtectedPodCount,
    invalidationSeq: nextSeq
  };
}

export function loadSimPodcastEpisode(
  storage: SimStorageLike | null,
  videoId: string
): { episode: (PodcastEpisode & { episodeId: string; updatedAt: number }) | null; corrupted: boolean } {
  if (!storage || !videoId) return { episode: null, corrupted: false };
  const res = safeSimGetJson<unknown>(storage, SIM_POD_PREFIX + videoId, null);
  if (res.corrupted || !res.value) {
    return { episode: null, corrupted: res.corrupted };
  }
  const norm = normalizeLegacyPodcastEpisode<PodcastEpisode>(res.value, videoId);
  return { episode: norm.episode, corrupted: false };
}

export function loadAllSimPodcasts(storage: SimStorageLike | null): {
  episodes: Record<string, PodcastEpisode>;
  corruptedCount: number;
} {
  const episodes: Record<string, PodcastEpisode> = {};
  let corruptedCount = 0;
  if (!storage) return { episodes, corruptedCount };
  const keys = listSimStorageKeys(storage).filter((k) => k.startsWith(SIM_POD_PREFIX));
  for (const pk of keys) {
    const vid = pk.slice(SIM_POD_PREFIX.length);
    if (!vid) continue;
    const loaded = loadSimPodcastEpisode(storage, vid);
    if (loaded.corrupted) {
      corruptedCount++;
      continue;
    }
    if (loaded.episode) {
      episodes[vid] = loaded.episode;
    }
  }
  return { episodes, corruptedCount };
}

export function saveSimPodcastEpisode(
  storage: SimStorageLike | null,
  videoId: string,
  episode: PodcastEpisode,
  openWindowIds: Iterable<string> = [],
  asyncToken?: { cacheEpoch?: number; videoEpoch?: number }
): {
  ok: boolean;
  reason?: string;
  status?: 'ok' | 'evicted' | 'all_protected';
  evictedIds?: string[];
  quotaRecovered?: boolean;
} {
  if (!storage || !videoId || !episode) return { ok: false, reason: 'invalid_input' };
  if (isSimFutureSchemaDeferred(storage)) return { ok: false, reason: 'future_schema_deferred' };
  if (
    asyncToken &&
    isSimCacheWriteSuppressed(
      storage,
      videoId,
      asyncToken.cacheEpoch,
      asyncToken.videoEpoch,
      openWindowIds
    )
  ) {
    return { ok: false, reason: 'invalidated_during_flight' };
  }

  const norm = normalizeLegacyPodcastEpisode<PodcastEpisode>(episode, videoId);
  if (!norm.episode) return { ok: false, reason: 'invalid_episode' };
  const now = Date.now();
  const nextEp: PodcastEpisode = {
    ...norm.episode,
    episodeId: norm.episode.episodeId,
    updatedAt: now
  };

  const key = SIM_POD_PREFIX + videoId;
  const approxBytes = estimateSerializedBytes(key, nextEp);
  const hasUserQa = hasPodcastUserInteractions(nextEp);
  if (approxBytes > MAX_PODCAST_ENTRY_BYTES && !hasUserQa) {
    return { ok: false, reason: 'oversized_entry' };
  }

  const writeRes = safeSimSetJson(storage, key, nextEp, {
    openWindowIds,
    excludeVideoId: videoId
  });
  if (!writeRes.ok) {
    return { ok: false, reason: writeRes.reason || 'storage_error' };
  }

  const idxRes = safeSimGetJson<Record<string, unknown>>(storage, SIM_POD_INDEX_KEY, {});
  let podIdx = normalizeIndexMap(idxRes.value);
  const podMeta = getSimPodMeta(storage);
  let entryBytesMap = { ...podMeta.entryBytes };

  podIdx[videoId] = now;
  entryBytesMap[videoId] = approxBytes;

  const openSet = new Set<string>(openWindowIds);
  const protectedSet = new Set<string>();
  for (const vid of Object.keys(podIdx)) {
    if (vid === videoId) continue;
    if (openSet.has(vid)) {
      protectedSet.add(vid);
      continue;
    }
    const existing = safeSimGetJson<unknown>(storage, SIM_POD_PREFIX + vid, null);
    if (!existing.corrupted && classifyPodcastRetention(existing.value, false) !== 'regenerable') {
      protectedSet.add(vid);
    }
  }

  const ev = planBoundedEviction({
    index: podIdx,
    entryBytes: entryBytesMap,
    maxEntries: MAX_PODCAST_CACHE,
    maxBytes: PODCAST_MAX_BYTES,
    protectedKeys: protectedSet,
    skipKeys: [videoId],
    defaultEntryBytes: 8192
  });

  for (const oldVid of ev.evicted) {
    safeSimRemove(storage, SIM_POD_PREFIX + oldVid);
  }
  podIdx = ev.kept;
  entryBytesMap = ev.keptBytesMap;

  safeSimSetJson(storage, SIM_POD_INDEX_KEY, podIdx, { retryWithEviction: false });
  safeSimSetJson(
    storage,
    SIM_POD_META_KEY,
    {
      ...podMeta,
      entryBytes: entryBytesMap
    },
    { retryWithEviction: false }
  );

  return {
    ok: true,
    status: ev.status,
    evictedIds: ev.evicted,
    quotaRecovered: writeRes.quotaRecovered
  };
}

export function saveSimChatTurns(
  storage: SimStorageLike | null,
  videoId: string,
  turns: ChatTurn[],
  openWindowIds: Iterable<string> = []
): { ok: boolean; reason?: string; quotaRecovered?: boolean } {
  if (!storage || !videoId) return { ok: false, reason: 'invalid_input' };
  if (isSimFutureSchemaDeferred(storage)) return { ok: false, reason: 'future_schema_deferred' };

  const key = SIM_CHAT_PREFIX + videoId;
  const idx = normalizeIndexMap(safeSimGetJson<Record<string, unknown>>(storage, SIM_CHAT_INDEX_KEY, {}).value);

  if (!Array.isArray(turns) || turns.length === 0) {
    safeSimRemove(storage, key);
    if (videoId in idx) {
      delete idx[videoId];
      safeSimSetJson(storage, SIM_CHAT_INDEX_KEY, idx, { retryWithEviction: false });
    }
    return { ok: true };
  }

  const writeRes = safeSimSetJson(storage, key, turns, { openWindowIds, excludeVideoId: videoId });
  if (!writeRes.ok) {
    return { ok: false, reason: writeRes.reason || 'storage_error' };
  }

  idx[videoId] = Date.now();
  const ev = planBoundedEviction({
    index: idx,
    maxEntries: MAX_SIM_CHAT_CACHE,
    skipKeys: [videoId]
  });
  for (const oldVid of ev.evicted) {
    safeSimRemove(storage, SIM_CHAT_PREFIX + oldVid);
  }
  safeSimSetJson(storage, SIM_CHAT_INDEX_KEY, ev.kept, { retryWithEviction: false });
  return { ok: true, quotaRecovered: writeRes.quotaRecovered };
}

export function saveSimDraft(
  storage: SimStorageLike | null,
  videoId: string,
  text: string,
  openWindowIds: Iterable<string> = []
): { ok: boolean; reason?: string } {
  if (!storage || !videoId) return { ok: false, reason: 'invalid_input' };
  if (isSimFutureSchemaDeferred(storage)) return { ok: false, reason: 'future_schema_deferred' };

  const key = SIM_DRAFT_PREFIX + videoId;
  const idx = normalizeIndexMap(safeSimGetJson<Record<string, unknown>>(storage, SIM_DRAFT_INDEX_KEY, {}).value);

  if (!text || !text.trim()) {
    safeSimRemove(storage, key);
    if (videoId in idx) {
      delete idx[videoId];
      safeSimSetJson(storage, SIM_DRAFT_INDEX_KEY, idx, { retryWithEviction: false });
    }
    return { ok: true };
  }

  const writeRes = safeSimSetString(storage, key, text, { openWindowIds, excludeVideoId: videoId });
  if (!writeRes.ok) {
    return { ok: false, reason: writeRes.reason || 'storage_error' };
  }

  idx[videoId] = Date.now();
  const ev = planBoundedEviction({
    index: idx,
    maxEntries: MAX_SIM_DRAFT_CACHE,
    skipKeys: [videoId]
  });
  for (const oldVid of ev.evicted) {
    safeSimRemove(storage, SIM_DRAFT_PREFIX + oldVid);
  }
  safeSimSetJson(storage, SIM_DRAFT_INDEX_KEY, ev.kept, { retryWithEviction: false });
  return { ok: true };
}

export function recordSimAiMadeVideo(
  storage: SimStorageLike | null,
  videoId: string,
  isAiMade: boolean
): void {
  if (!storage || !videoId || isSimFutureSchemaDeferred(storage)) return;
  const idx = normalizeIndexMap(safeSimGetJson<Record<string, unknown>>(storage, SIM_AI_MADE_INDEX_KEY, {}).value);
  if (!isAiMade) {
    if (videoId in idx) {
      delete idx[videoId];
      safeSimSetJson(storage, SIM_AI_MADE_INDEX_KEY, idx, { retryWithEviction: false });
    }
    return;
  }
  idx[videoId] = Date.now();
  const ev = planBoundedEviction({
    index: idx,
    maxEntries: MAX_SIM_AI_MADE_CACHE,
    skipKeys: [videoId]
  });
  safeSimSetJson(storage, SIM_AI_MADE_INDEX_KEY, ev.kept, { retryWithEviction: false });
}

export function runSimStorageMigration(
  storage: SimStorageLike | null,
  openWindowIds: Iterable<string> = [],
  defaultSeedItem?: HistoryItem
): {
  action: 'run_fresh' | 'recover_interrupted' | 'noop_current' | 'defer_future';
  schemaVersion: number;
  deferred: boolean;
  reconciledCacheCount: number;
  reconciledPodCount: number;
  corruptedDetected: boolean;
} {
  if (!storage) {
    return {
      action: 'noop_current',
      schemaVersion: STORAGE_SCHEMA_VERSION,
      deferred: false,
      reconciledCacheCount: 0,
      reconciledPodCount: 0,
      corruptedDetected: false
    };
  }

  const rawSchemaRes = safeSimGetJson<Record<string, unknown> | null>(storage, SIM_STORAGE_SCHEMA_KEY, null);
  const evalState = evaluateStorageMigrationState(rawSchemaRes.value, STORAGE_SCHEMA_VERSION);

  if (evalState.action === 'defer_future') {
    return {
      action: 'defer_future',
      schemaVersion: evalState.currentVersion,
      deferred: true,
      reconciledCacheCount: 0,
      reconciledPodCount: 0,
      corruptedDetected: rawSchemaRes.corrupted
    };
  }

  if (evalState.action === 'noop_current') {
    return {
      action: 'noop_current',
      schemaVersion: STORAGE_SCHEMA_VERSION,
      deferred: false,
      reconciledCacheCount: 0,
      reconciledPodCount: 0,
      corruptedDetected: rawSchemaRes.corrupted
    };
  }

  const startedAt = normalizeTimestampValue((rawSchemaRes.value as any)?.startedAt, Date.now());
  safeSimSetJson(
    storage,
    SIM_STORAGE_SCHEMA_KEY,
    {
      version: evalState.currentVersion,
      status: 'in_progress',
      startedAt
    } satisfies SimStorageSchemaRecord,
    { retryWithEviction: false }
  );

  // Seed default history item ONLY on brand-new storage initialization (not after Clear All History!)
  const hasCacheData = safeSimGetString(storage, SIM_CACHE_DATA_KEY) !== null;
  const hasCacheIndex = safeSimGetString(storage, SIM_CACHE_INDEX_KEY) !== null;
  if (evalState.action === 'run_fresh' && !hasCacheData && !hasCacheIndex && defaultSeedItem) {
    safeSimSetJson(storage, SIM_CACHE_DATA_KEY, { [defaultSeedItem.id]: defaultSeedItem }, { retryWithEviction: false });
    safeSimSetJson(
      storage,
      SIM_CACHE_INDEX_KEY,
      { [defaultSeedItem.id]: normalizeTimestampValue(defaultSeedItem.timestamp, Date.now()) },
      { retryWithEviction: false }
    );
    safeSimSetJson(
      storage,
      SIM_CACHE_META_KEY,
      {
        entryBytes: { [defaultSeedItem.id]: estimateSerializedBytes(defaultSeedItem.id, defaultSeedItem) },
        invalidationSeq: 0,
        videoInvalidatedAt: {}
      },
      { retryWithEviction: false }
    );
  }

  // Reconcile summary cache & bound it
  const cacheLoad = loadSimClosedSummaries(storage, openWindowIds, { reconcile: true });
  const openSet = new Set<string>(openWindowIds);
  const idxAfter = normalizeIndexMap(safeSimGetJson<Record<string, unknown>>(storage, SIM_CACHE_INDEX_KEY, {}).value);
  const metaAfter = getSimCacheMeta(storage);
  const cacheMapRes = safeSimGetJson<Record<string, unknown>>(storage, SIM_CACHE_DATA_KEY, {});
  const cacheMapAfter =
    cacheMapRes.value && typeof cacheMapRes.value === 'object' && !Array.isArray(cacheMapRes.value)
      ? { ...cacheMapRes.value }
      : {};

  const cacheEv = planBoundedEviction({
    index: idxAfter,
    entryBytes: metaAfter.entryBytes,
    maxEntries: MAX_SIM_SUMMARY_CACHE,
    maxBytes: CACHE_MAX_BYTES,
    protectedKeys: openSet,
    defaultEntryBytes: 2048
  });
  if (cacheEv.evicted.length > 0) {
    for (const vid of cacheEv.evicted) delete cacheMapAfter[vid];
    safeSimSetJson(storage, SIM_CACHE_DATA_KEY, cacheMapAfter, { retryWithEviction: false });
    safeSimSetJson(storage, SIM_CACHE_INDEX_KEY, cacheEv.kept, { retryWithEviction: false });
    safeSimSetJson(
      storage,
      SIM_CACHE_META_KEY,
      { ...metaAfter, entryBytes: cacheEv.keptBytesMap },
      { retryWithEviction: false }
    );
  }

  // Reconcile podcasts & bound them (ASYNC-OBS-02 lazy read preserved: do not rewrite podcast payload on migration)
  const podKeys = listSimStorageKeys(storage).filter((k) => k.startsWith(SIM_POD_PREFIX));
  const rawPodIdx = normalizeIndexMap(safeSimGetJson<Record<string, unknown>>(storage, SIM_POD_INDEX_KEY, {}).value);
  const nextPodIdx: Record<string, number> = {};
  const nextPodBytes: Record<string, number> = {};
  const protectedPods = new Set<string>();
  let corruptedPod = false;

  for (const pk of podKeys) {
    const vid = pk.slice(SIM_POD_PREFIX.length);
    if (!vid) continue;
    const epRes = safeSimGetJson<unknown>(storage, pk, null);
    if (epRes.corrupted) {
      corruptedPod = true;
      safeSimRemove(storage, pk);
      continue;
    }
    const norm = normalizeLegacyPodcastEpisode<PodcastEpisode>(epRes.value, vid);
    if (!norm.episode) continue;
    nextPodIdx[vid] = normalizeTimestampValue(rawPodIdx[vid], normalizeTimestampValue(norm.episode.updatedAt, Date.now()));
    nextPodBytes[vid] = estimateSerializedBytes(pk, epRes.value);
    if (openSet.has(vid) || classifyPodcastRetention(norm.episode, false) !== 'regenerable') {
      protectedPods.add(vid);
    }
  }

  const podEv = planBoundedEviction({
    index: nextPodIdx,
    entryBytes: nextPodBytes,
    maxEntries: MAX_PODCAST_CACHE,
    maxBytes: PODCAST_MAX_BYTES,
    protectedKeys: protectedPods,
    defaultEntryBytes: 8192
  });
  for (const oldVid of podEv.evicted) {
    safeSimRemove(storage, SIM_POD_PREFIX + oldVid);
  }
  if (podKeys.length > 0 || safeSimGetString(storage, SIM_POD_INDEX_KEY) !== null) {
    safeSimSetJson(storage, SIM_POD_INDEX_KEY, podEv.kept, { retryWithEviction: false });
    safeSimSetJson(
      storage,
      SIM_POD_META_KEY,
      { ...getSimPodMeta(storage), entryBytes: podEv.keptBytesMap, repairedAt: Date.now() },
      { retryWithEviction: false }
    );
  }

  // Index existing Class A chats & drafts without deleting any valid records
  const allKeys = listSimStorageKeys(storage);
  const chatIdx = normalizeIndexMap(safeSimGetJson<Record<string, unknown>>(storage, SIM_CHAT_INDEX_KEY, {}).value);
  const nextChatIdx: Record<string, number> = {};
  for (const k of allKeys) {
    if (!k.startsWith(SIM_CHAT_PREFIX) || k === SIM_CHAT_INDEX_KEY) continue;
    const vid = k.slice(SIM_CHAT_PREFIX.length);
    if (!vid) continue;
    const chatRes = safeSimGetJson<unknown>(storage, k, null);
    if (!chatRes.corrupted && Array.isArray(chatRes.value) && chatRes.value.length > 0) {
      nextChatIdx[vid] = chatIdx[vid] || Date.now();
    }
  }
  if (Object.keys(nextChatIdx).length > 0) {
    const chatEv = planBoundedEviction({ index: nextChatIdx, maxEntries: MAX_SIM_CHAT_CACHE });
    for (const oldVid of chatEv.evicted) safeSimRemove(storage, SIM_CHAT_PREFIX + oldVid);
    safeSimSetJson(storage, SIM_CHAT_INDEX_KEY, chatEv.kept, { retryWithEviction: false });
  }

  const draftIdx = normalizeIndexMap(safeSimGetJson<Record<string, unknown>>(storage, SIM_DRAFT_INDEX_KEY, {}).value);
  const nextDraftIdx: Record<string, number> = {};
  for (const k of allKeys) {
    if (!k.startsWith(SIM_DRAFT_PREFIX) || k === SIM_DRAFT_INDEX_KEY) continue;
    const vid = k.slice(SIM_DRAFT_PREFIX.length);
    if (!vid) continue;
    const rawDraft = safeSimGetString(storage, k);
    if (rawDraft && rawDraft.trim()) {
      nextDraftIdx[vid] = draftIdx[vid] || Date.now();
    }
  }
  if (Object.keys(nextDraftIdx).length > 0) {
    const draftEv = planBoundedEviction({ index: nextDraftIdx, maxEntries: MAX_SIM_DRAFT_CACHE });
    for (const oldVid of draftEv.evicted) safeSimRemove(storage, SIM_DRAFT_PREFIX + oldVid);
    safeSimSetJson(storage, SIM_DRAFT_INDEX_KEY, draftEv.kept, { retryWithEviction: false });
  }

  safeSimSetJson(
    storage,
    SIM_STORAGE_SCHEMA_KEY,
    {
      version: STORAGE_SCHEMA_VERSION,
      status: 'complete',
      startedAt,
      completedAt: Date.now()
    } satisfies SimStorageSchemaRecord,
    { retryWithEviction: false }
  );

  return {
    action: evalState.action,
    schemaVersion: STORAGE_SCHEMA_VERSION,
    deferred: false,
    reconciledCacheCount: Object.keys(cacheEv.kept).length,
    reconciledPodCount: Object.keys(podEv.kept).length,
    corruptedDetected: rawSchemaRes.corrupted || cacheLoad.corrupted || corruptedPod
  };
}
