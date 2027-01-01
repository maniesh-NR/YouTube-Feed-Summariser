import {
  MAX_PODCAST_CACHE,
  MAX_PODCAST_ENTRY_BYTES,
  PODCAST_MAX_BYTES,
  classifyPodcastRetention,
  estimateSerializedBytes,
  hasPodcastUserInteractions,
  normalizeIndexMap,
  normalizeLegacyPodcastEpisode,
  planBoundedEviction,
  type PodcastEpisode
} from '../userscript-helpers';
import type { ChatTurn } from '../../components/SimulatorTypes';
import {
  MAX_SIM_AI_MADE_CACHE,
  MAX_SIM_CHAT_CACHE,
  MAX_SIM_DRAFT_CACHE,
  SIM_AI_MADE_INDEX_KEY,
  SIM_CHAT_INDEX_KEY,
  SIM_CHAT_PREFIX,
  SIM_DRAFT_INDEX_KEY,
  SIM_DRAFT_PREFIX,
  SIM_POD_INDEX_KEY,
  SIM_POD_META_KEY,
  SIM_POD_PREFIX,
  type SimStorageLike,
  getSimPodMeta,
  isSimCacheWriteSuppressed,
  isSimFutureSchemaDeferred,
  listSimStorageKeys,
  safeSimGetJson,
  safeSimRemove,
  safeSimSetJson,
  safeSimSetString
} from './storage-core';
export { runSimStorageMigration } from './storage-migration';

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
