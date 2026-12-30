import {
  CACHE_MAX_BYTES,
  MAX_CACHE_ENTRY_BYTES,
  classifyPodcastRetention,
  compactOversizedCacheEntry,
  estimateSerializedBytes,
  hasPodcastUserInteractions,
  normalizeIndexMap,
  normalizeLegacyPodcastEpisode,
  normalizeTimestampValue,
  planBoundedEviction
} from '../userscript-helpers';
import type { HistoryItem } from '../../components/SimulatorTypes';
import {
  MAX_SIM_SUMMARY_CACHE,
  SIM_CACHE_DATA_KEY,
  SIM_CACHE_INDEX_KEY,
  SIM_CACHE_META_KEY,
  SIM_CHAT_INDEX_KEY,
  SIM_CHAT_PREFIX,
  SIM_DRAFT_INDEX_KEY,
  SIM_DRAFT_PREFIX,
  SIM_POD_INDEX_KEY,
  SIM_POD_META_KEY,
  SIM_POD_PREFIX,
  type SimStorageLike,
  getSimCacheMeta,
  getSimPodMeta,
  isSimCacheWriteSuppressed,
  isSimFutureSchemaDeferred,
  listSimStorageKeys,
  safeSimGetJson,
  safeSimRemove,
  safeSimSetJson
} from './storage-core';

export function isValidSimHistoryPayload(entry: unknown): entry is HistoryItem {
  return Boolean(
    entry &&
      typeof entry === 'object' &&
      !Array.isArray(entry) &&
      typeof (entry as HistoryItem).id === 'string' &&
      (entry as HistoryItem).id.length > 0 &&
      typeof (entry as HistoryItem).title === 'string'
  );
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
