import {
  CACHE_MAX_BYTES,
  MAX_PODCAST_CACHE,
  MAX_PODCAST_ENTRY_BYTES,
  PODCAST_MAX_BYTES,
  STORAGE_SCHEMA_VERSION,
  classifyPodcastRetention,
  estimateSerializedBytes,
  evaluateStorageMigrationState,
  hasPodcastUserInteractions,
  normalizeIndexMap,
  normalizeLegacyPodcastEpisode,
  normalizeTimestampValue,
  planBoundedEviction,
  type PodcastEpisode
} from '../userscript-helpers';
import type { ChatTurn, HistoryItem } from '../../components/SimulatorTypes';
import {
  MAX_SIM_AI_MADE_CACHE,
  MAX_SIM_CHAT_CACHE,
  MAX_SIM_DRAFT_CACHE,
  MAX_SIM_SUMMARY_CACHE,
  SIM_AI_MADE_INDEX_KEY,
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
  isSimCacheWriteSuppressed,
  isSimFutureSchemaDeferred,
  listSimStorageKeys,
  safeSimGetJson,
  safeSimGetString,
  safeSimRemove,
  safeSimSetJson,
  safeSimSetString
} from './storage-core';
import { loadSimClosedSummaries } from './history-cache-storage';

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
