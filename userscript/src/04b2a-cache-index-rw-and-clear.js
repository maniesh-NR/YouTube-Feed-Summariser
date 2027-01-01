  function extractVideoIdFromCacheKey(key) {
    return extractVideoIdFromManagedCacheKey(key);
  }

  function extractPersonaFromCacheKey(key) {
    if (!key || typeof key !== 'string' || !CACHE_PREFIXES.some((p) => key.startsWith(p))) return 'executive';
    const rest = key.slice(4);
    for (const seg of SCOPED_PERSONA_SEGMENTS) {
      if (rest.startsWith(seg)) {
        return normalizeSummaryPersona(seg.slice(0, -1));
      }
    }
    return 'executive';
  }

  function mk(mode, source, persona = 'executive') {
    if (mode === 'transcript') {
      return source === 'text' ? 'trt:' : 'trn:';
    }
    const safePersona = normalizeSummaryPersona(persona);
    const base = source === 'text' ? 'sut:' : 'sum:';
    return safePersona === 'executive' ? base : `${base}${safePersona}:`;
  }

  function getCacheMeta() {
    const raw = safeGmGet('cache_meta', null);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { entryBytes: {}, invalidationSeq: 0, videoInvalidatedAt: {}, repairedAt: 0 };
    }
    return {
      entryBytes: raw.entryBytes && typeof raw.entryBytes === 'object' && !Array.isArray(raw.entryBytes) ? Object.assign({}, raw.entryBytes) : {},
      invalidationSeq: typeof raw.invalidationSeq === 'number' && Number.isFinite(raw.invalidationSeq) ? Math.max(0, Math.floor(raw.invalidationSeq)) : 0,
      videoInvalidatedAt: raw.videoInvalidatedAt && typeof raw.videoInvalidatedAt === 'object' && !Array.isArray(raw.videoInvalidatedAt) ? Object.assign({}, raw.videoInvalidatedAt) : {},
      repairedAt: typeof raw.repairedAt === 'number' && Number.isFinite(raw.repairedAt) ? raw.repairedAt : 0
    };
  }

  function getCacheIndex() {
    return normalizeIndexMap(safeGmGet('cache_index', {}));
  }

  function getCacheInvalidationEpoch() {
    return getCacheMeta().invalidationSeq || 0;
  }

  function getVideoInvalidatedEpoch(videoId) {
    if (!videoId) return 0;
    const val = getCacheMeta().videoInvalidatedAt?.[videoId];
    return typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;
  }

  function captureCacheAsyncToken(videoId) {
    const meta = getCacheMeta();
    const invSeq = meta.invalidationSeq || 0;
    const vidSeq = videoId && typeof meta.videoInvalidatedAt?.[videoId] === 'number' ? meta.videoInvalidatedAt[videoId] : 0;
    return {
      cacheEpoch: invSeq,
      videoEpoch: vidSeq
    };
  }

  function isCacheWriteSuppressed(videoId, expectedCacheEpoch, expectedVideoEpoch) {
    if (expectedCacheEpoch === undefined && expectedVideoEpoch === undefined) return false;
    const meta = getCacheMeta();
    const curVidEpoch = videoId && typeof meta.videoInvalidatedAt?.[videoId] === 'number' ? meta.videoInvalidatedAt[videoId] : 0;
    if (expectedVideoEpoch !== undefined && curVidEpoch > expectedVideoEpoch) {
      return true;
    }
    if (expectedCacheEpoch !== undefined && (meta.invalidationSeq || 0) > expectedCacheEpoch) {
      const liveWin = videoId ? activeWindows.get(videoId) : null;
      if (!liveWin || liveWin.closed) {
        return true;
      }
    }
    return false;
  }

  function pruneStaleIndexKey(key) {
    if (!key) return;
    const index = getCacheIndex();
    const meta = getCacheMeta();
    let changed = false;
    if (key in index) {
      delete index[key];
      changed = true;
    }
    if (key in meta.entryBytes) {
      delete meta.entryBytes[key];
      changed = true;
    }
    if (changed) {
      safeGmSet('cache_index', index, { retryWithEviction: false });
      safeGmSet('cache_meta', meta, { retryWithEviction: false });
    }
  }

  function reconcileCacheIndex(options = {}) {
    const rawIdx = safeGmGet('cache_index', null);
    const meta = getCacheMeta();
    const openIds = getActiveProtectedWindowIds();
    const allKeys = Array.isArray(options.allStorageKeys) ? options.allStorageKeys : safeGmList();
    const snap = reconcileCacheIndexSnapshot({
      rawIndex: rawIdx,
      rawEntryBytes: meta.entryBytes,
      allStorageKeys: allKeys,
      readValue: (k) => safeGmGet(k, null),
      openWindowIds: openIds,
      nowMs: Date.now()
    });
    const protectedCacheKeys = new Set();
    for (const k of Object.keys(snap.index)) {
      const vid = extractVideoIdFromCacheKey(k);
      if (vid && openIds.has(vid)) protectedCacheKeys.add(k);
    }
    const ev = planBoundedEviction({
      index: snap.index,
      entryBytes: snap.entryBytes,
      maxEntries: CONFIG.cacheMax,
      maxBytes: CACHE_MAX_BYTES,
      protectedKeys: protectedCacheKeys,
      defaultEntryBytes: 2048
    });
    for (const oldKey of ev.evicted) {
      safeGmDelete(oldKey);
    }
    if (snap.mutated || ev.evicted.length > 0 || !safeGmGet('cache_meta', null)) {
      safeGmSet('cache_index', ev.kept, { retryWithEviction: false });
      safeGmSet('cache_meta', Object.assign({}, meta, {
        entryBytes: ev.keptBytesMap,
        repairedAt: Date.now()
      }), { retryWithEviction: false });
    }
    return {
      index: ev.kept,
      entryBytes: ev.keptBytesMap,
      totalBytes: ev.keptBytes,
      adopted: snap.adopted,
      pruned: snap.pruned,
      evicted: ev.evicted,
      openProtectedCount: snap.openProtectedCount,
      status: ev.status
    };
  }

  function touchCacheIndex(key, entryByteCount = null) {
    if (!key) return { status: 'ok' };
    const index = getCacheIndex();
    const meta = getCacheMeta();
    const now = Date.now();
    index[key] = now;
    if (typeof entryByteCount === 'number' && Number.isFinite(entryByteCount) && entryByteCount > 0) {
      meta.entryBytes[key] = Math.floor(entryByteCount);
    } else if (!meta.entryBytes[key]) {
      const existingVal = safeGmGet(key, null);
      meta.entryBytes[key] = existingVal ? estimateSerializedBytes(key, existingVal) : 2048;
    }

    let totalBytes = 0;
    const keys = Object.keys(index);
    for (let i = 0; i < keys.length; i++) {
      totalBytes += meta.entryBytes[keys[i]] || 2048;
    }

    if (keys.length <= CONFIG.cacheMax && totalBytes <= CACHE_MAX_BYTES) {
      safeGmSet('cache_index', index, { retryWithEviction: false });
      safeGmSet('cache_meta', meta, { retryWithEviction: false });
      return { status: 'ok', evicted: [], keptCount: keys.length, keptBytes: totalBytes };
    }

    const openIds = getActiveProtectedWindowIds();
    const protectedCacheKeys = new Set();
    for (const k of keys) {
      const vid = extractVideoIdFromCacheKey(k);
      if (vid && openIds.has(vid)) {
        protectedCacheKeys.add(k);
      }
    }

    const eviction = planBoundedEviction({
      index,
      entryBytes: meta.entryBytes,
      maxEntries: CONFIG.cacheMax,
      maxBytes: CACHE_MAX_BYTES,
      protectedKeys: protectedCacheKeys,
      skipKeys: [key],
      defaultEntryBytes: 2048
    });
    for (const oldKey of eviction.evicted) {
      safeGmDelete(oldKey);
    }
    meta.entryBytes = eviction.keptBytesMap;
    safeGmSet('cache_index', eviction.kept, { retryWithEviction: false });
    safeGmSet('cache_meta', meta, { retryWithEviction: false });
    if (eviction.status === 'all_protected') {
      debugWarn('[YTAIS] Summary cache exceeds budget because all remaining entries belong to open windows.');
    }
    return eviction;
  }

  function readCache(videoId, mode, source, skipTouch = false, persona = 'executive') {
    if (!videoId) return null;
    const prefix = mk(mode, source, persona);
    const key = prefix + videoId;
    const entry = safeGmGet(key, null);
    if (isValidManagedCachePayload(entry)) {
      if (!skipTouch) touchCacheIndex(key, estimateSerializedBytes(key, entry));
      return entry;
    }
    if (entry !== null) {
      pruneStaleIndexKey(key);
    }
    const altPrefix = mk(mode, source === 'text' ? 'video' : 'text', persona);
    const altKey = altPrefix + videoId;
    const altEntry = safeGmGet(altKey, null);
    if (isValidManagedCachePayload(altEntry)) {
      if (!skipTouch) touchCacheIndex(altKey, estimateSerializedBytes(altKey, altEntry));
      return altEntry;
    }
    if (altEntry !== null) {
      pruneStaleIndexKey(altKey);
    }
    return null;
  }

  function writeCache(videoId, mode, source, data, persona = 'executive', writeOpts = {}) {
    if (!videoId || !data) return { ok: false, reason: 'invalid_input' };
    if (isCacheWriteSuppressed(videoId, writeOpts.expectedCacheEpoch, writeOpts.expectedVideoEpoch)) {
      return { ok: false, skipped: true, reason: 'invalidated_during_flight' };
    }
    const prefix = mk(mode, source, persona);
    const key = prefix + videoId;
    const now = Date.now();
    const payload = Object.assign({}, data, {
      videoId,
      ts: now,
      ts2: now + Math.random()
    });
    if (mode !== 'transcript') {
      payload.persona = normalizeSummaryPersona(persona);
    }

    const compacted = compactOversizedCacheEntry(payload, MAX_CACHE_ENTRY_BYTES, key);
    if (!compacted.fits) {
      debugWarn('[YTAIS] Cache entry exceeds per-entry size limit; skipped persistent write for', redactSensitiveLogText(key));
      if (typeof showGlobalToast === 'function' && !writeOpts.silentQuotaToast) {
        showGlobalToast('Summary kept in open window (too large for persistent cache).');
      }
      return { ok: false, reason: 'oversized_entry', bytes: compacted.bytes };
    }

    const writeRes = safeGmSet(key, compacted.entry, { excludeVideoId: videoId });
    if (!writeRes.ok) {
      if (typeof showGlobalToast === 'function' && !writeOpts.silentQuotaToast) {
        showGlobalToast('Summary kept in open window (persistent storage full).');
      }
      return { ok: false, reason: writeRes.reason || 'storage_error', error: writeRes.error };
    }

    const touchRes = touchCacheIndex(key, compacted.bytes);
    return {
      ok: true,
      compacted: compacted.compacted,
      bytes: compacted.bytes,
      status: touchRes.status || 'ok',
      evictedCount: Array.isArray(touchRes.evicted) ? touchRes.evicted.length : 0
    };
  }
