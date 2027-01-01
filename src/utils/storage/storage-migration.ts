import {
  CACHE_MAX_BYTES,
  MAX_PODCAST_CACHE,
  PODCAST_MAX_BYTES,
  STORAGE_SCHEMA_VERSION,
  classifyPodcastRetention,
  estimateSerializedBytes,
  evaluateStorageMigrationState,
  normalizeIndexMap,
  normalizeLegacyPodcastEpisode,
  normalizeTimestampValue,
  planBoundedEviction,
  type PodcastEpisode
} from '../userscript-helpers';
import type { HistoryItem } from '../../components/SimulatorTypes';
import {
  MAX_SIM_CHAT_CACHE,
  MAX_SIM_DRAFT_CACHE,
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
  SIM_STORAGE_SCHEMA_KEY,
  type SimStorageLike,
  type SimStorageSchemaRecord,
  getSimCacheMeta,
  getSimPodMeta,
  listSimStorageKeys,
  safeSimGetJson,
  safeSimGetString,
  safeSimRemove,
  safeSimSetJson
} from './storage-core';
import { loadSimClosedSummaries } from './history-cache-storage';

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
