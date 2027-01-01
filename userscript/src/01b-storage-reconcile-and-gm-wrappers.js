  function extractVideoIdFromManagedCacheKey(key) {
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

  function isValidManagedCachePayload(entry) {
    return Boolean(
      entry &&
        typeof entry === 'object' &&
        !Array.isArray(entry) &&
        typeof entry.text === 'string' &&
        entry.text.length > 0
    );
  }

  function reconcileCacheIndexSnapshot(options) {
    const opts = options || {};
    const nowMs = typeof opts.nowMs === 'number' && Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
    const prevIdx = normalizeIndexMap(opts.rawIndex);
    const rawBytes = opts.rawEntryBytes && typeof opts.rawEntryBytes === 'object' && !Array.isArray(opts.rawEntryBytes)
      ? opts.rawEntryBytes
      : {};
    const openSet = new Set(opts.openWindowIds || []);

    const index = {};
    const entryBytes = {};
    const pruned = [];
    const adopted = [];
    let mutated = !opts.rawIndex || typeof opts.rawIndex !== 'object' || Array.isArray(opts.rawIndex);

    for (const [k, ts] of Object.entries(prevIdx)) {
      if (!MANAGED_SUMMARY_CACHE_PREFIXES.some((p) => k.startsWith(p))) {
        pruned.push(k);
        mutated = true;
        continue;
      }
      const val = opts.readValue(k);
      if (!isValidManagedCachePayload(val)) {
        pruned.push(k);
        mutated = true;
        continue;
      }
      const resolvedTs = ts > 0 ? ts : normalizeTimestampValue(val.ts2, normalizeTimestampValue(val.ts, nowMs));
      if (resolvedTs !== ts) mutated = true;
      index[k] = resolvedTs;
      const prevByteVal = rawBytes[k];
      entryBytes[k] =
        typeof prevByteVal === 'number' && Number.isFinite(prevByteVal) && prevByteVal > 0
          ? Math.floor(prevByteVal)
          : estimateSerializedBytes(k, val);
    }

    if (Array.isArray(opts.allStorageKeys)) {
      for (const k of opts.allStorageKeys) {
        if (!k || k in index || !MANAGED_SUMMARY_CACHE_PREFIXES.some((p) => k.startsWith(p))) continue;
        const val = opts.readValue(k);
        if (!isValidManagedCachePayload(val)) continue;
        index[k] = normalizeTimestampValue(val.ts2, normalizeTimestampValue(val.ts, nowMs));
        entryBytes[k] = estimateSerializedBytes(k, val);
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

  function planCacheClear(options) {
    const opts = options || {};
    const nowMs = typeof opts.nowMs === 'number' && Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
    const openSet = new Set(opts.openWindowIds || []);
    const prevIdx = normalizeIndexMap(opts.rawIndex);
    const rawBytes = opts.rawEntryBytes && typeof opts.rawEntryBytes === 'object' && !Array.isArray(opts.rawEntryBytes)
      ? opts.rawEntryBytes
      : {};

    const candidateCacheKeys = new Set();
    for (const k of opts.allStorageKeys || []) {
      if (MANAGED_SUMMARY_CACHE_PREFIXES.some((p) => k.startsWith(p))) candidateCacheKeys.add(k);
    }
    for (const k of Object.keys(prevIdx)) {
      if (MANAGED_SUMMARY_CACHE_PREFIXES.some((p) => k.startsWith(p))) candidateCacheKeys.add(k);
    }

    const deleteCacheKeys = [];
    const preservedCacheKeys = [];
    const nextCacheIndex = {};
    const nextCacheEntryBytes = {};

    for (const k of candidateCacheKeys) {
      const vid = extractVideoIdFromManagedCacheKey(k);
      if (vid && openSet.has(vid)) {
        const val = opts.readValue(k);
        if (isValidManagedCachePayload(val)) {
          preservedCacheKeys.push(k);
          const existingTs = prevIdx[k] || 0;
          nextCacheIndex[k] = existingTs > 0 ? existingTs : normalizeTimestampValue(val.ts2, normalizeTimestampValue(val.ts, nowMs));
          const prevB = rawBytes[k];
          nextCacheEntryBytes[k] =
            typeof prevB === 'number' && Number.isFinite(prevB) && prevB > 0
              ? Math.floor(prevB)
              : estimateSerializedBytes(k, val);
        }
      } else {
        deleteCacheKeys.push(k);
      }
    }

    const deletePodKeys = [];
    const preservedPodKeys = [];
    for (const k of opts.allStorageKeys || []) {
      if (!k.startsWith('pod:')) continue;
      const vid = k.slice(4);
      const val = opts.readValue(k);
      const retention = classifyPodcastRetention(val, Boolean(vid && openSet.has(vid)));
      if (retention === 'regenerable') {
        deletePodKeys.push(k);
      } else {
        preservedPodKeys.push(k);
      }
    }

    const prevSeq = typeof opts.prevInvalidationSeq === 'number' && Number.isFinite(opts.prevInvalidationSeq)
      ? Math.max(0, Math.floor(opts.prevInvalidationSeq))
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

  function pruneModelsCacheMap(
    rawCache,
    validKeyIds = null,
    maxEntries = MAX_MODELS_CACHE_KEYS,
    nowMs = Date.now(),
    maxAgeMs = MODELS_CACHE_PRUNE_TTL_MS
  ) {
    const validSet = validKeyIds ? new Set(validKeyIds) : null;
    const cleaned = {};
    let prunedCount = 0;

    if (rawCache && typeof rawCache === 'object' && !Array.isArray(rawCache)) {
      for (const [k, v] of Object.entries(rawCache)) {
        if (!k || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
        if (!v || typeof v !== 'object' || Array.isArray(v)) {
          prunedCount++;
          continue;
        }
        const ts = normalizeTimestampValue(v.ts, 0);
        const ids = Array.isArray(v.ids)
          ? v.ids.filter((id) => typeof id === 'string' && id.length > 0)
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

  function evaluateStorageMigrationState(rawSchema, targetVersion = STORAGE_SCHEMA_VERSION) {
    if (!rawSchema || typeof rawSchema !== 'object' || Array.isArray(rawSchema)) {
      return { action: 'run_fresh', currentVersion: 0, targetVersion };
    }
    const ver = typeof rawSchema.version === 'number' && Number.isFinite(rawSchema.version) ? Math.floor(rawSchema.version) : 0;
    if (ver > targetVersion) {
      return { action: 'defer_future', currentVersion: ver, targetVersion };
    }
    if (rawSchema.status === 'in_progress') {
      return { action: 'recover_interrupted', currentVersion: ver, targetVersion };
    }
    if (ver === targetVersion && rawSchema.status === 'complete') {
      return { action: 'noop_current', currentVersion: ver, targetVersion };
    }
    return { action: 'run_fresh', currentVersion: ver, targetVersion };
  }

  // --- SAFE GM STORAGE WRAPPERS & QUOTA RECOVERY ---
  function isStorageQuotaError(err) {
    if (!err) return false;
    const name = String(err.name || '');
    const msg = String(err.message || err || '');
    const code = Number(err.code || 0);
    return (
      name === 'QuotaExceededError' ||
      name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      code === 22 ||
      code === 1014 ||
      /quota/i.test(msg)
    );
  }

  function safeGmGet(key, fallbackValue = null) {
    try {
      return GM_getValue(key, fallbackValue);
    } catch (err) {
      debugWarn('[YTAIS] Storage read failed for key:', redactSensitiveLogText(key), err);
      return fallbackValue;
    }
  }

  function isFutureStorageSchemaDeferred() {
    try {
      const schema = GM_getValue('ytais_storage_schema', null);
      if (schema && typeof schema === 'object' && !Array.isArray(schema)) {
        const ver = typeof schema.version === 'number' && Number.isFinite(schema.version) ? Math.floor(schema.version) : 0;
        const limit = typeof STORAGE_SCHEMA_VERSION === 'number' ? STORAGE_SCHEMA_VERSION : 1;
        return ver > limit;
      }
    } catch (_) {}
    return false;
  }

  function safeGmDelete(key) {
    if (isFutureStorageSchemaDeferred()) {
      return false;
    }
    try {
      GM_deleteValue(key);
      return true;
    } catch (err) {
      debugWarn('[YTAIS] Storage delete failed for key:', redactSensitiveLogText(key), err);
      return false;
    }
  }

  function safeGmList() {
    try {
      const list = GM_listValues();
      return Array.isArray(list) ? list : [];
    } catch (err) {
      debugWarn('[YTAIS] Storage enumeration failed:', err);
      return [];
    }
  }

  function getActiveProtectedWindowIds() {
    const protectedIds = new Set();
    for (const [vid, win] of activeWindows.entries()) {
      if (vid && win && !win.closed) {
        protectedIds.add(vid);
      }
    }
    const now = Date.now();
    for (const k of safeGmList()) {
      if (!k.startsWith('win:')) continue;
      const vid = k.slice(4);
      if (!vid || protectedIds.has(vid)) continue;
      const meta = safeGmGet(k, null);
      if (isActiveWindowRecordForProtection(meta, now, STALE_WINDOW_TTL_MS)) {
        protectedIds.add(vid);
      }
    }
    return protectedIds;
  }

  function freeRegenerableStorageForQuota(excludeVideoId = '', targetKey = '') {
    let freedCount = 0;
    const openIds = getActiveProtectedWindowIds();
    const rawIdx = safeGmGet('cache_index', {});
    const cacheIdx = normalizeIndexMap(rawIdx);
    const cacheSorted = Object.entries(cacheIdx).sort((a, b) => (a[1] - b[1]) || a[0].localeCompare(b[0]));
    if (cacheSorted.length > 0) {
      let modified = false;
      for (const [oldKey] of cacheSorted) {
        if (freedCount >= 5) break;
        if (oldKey === targetKey) continue;
        const vid = extractVideoIdFromCacheKey(oldKey);
        if (vid && (vid === excludeVideoId || openIds.has(vid))) continue;
        safeGmDelete(oldKey);
        delete cacheIdx[oldKey];
        freedCount++;
        modified = true;
      }
      if (modified) {
        safeGmSet('cache_index', cacheIdx, { retryWithEviction: false });
      }
    }
    if (freedCount < 5) {
      const podIdx = normalizeIndexMap(safeGmGet('pod_index', {}));
      const podSorted = Object.entries(podIdx).sort((a, b) => (a[1] - b[1]) || a[0].localeCompare(b[0]));
      let podModified = false;
      for (const [vid] of podSorted) {
        if (freedCount >= 5) break;
        if (!vid || vid === excludeVideoId || openIds.has(vid) || ('pod:' + vid) === targetKey) continue;
        const ep = safeGmGet('pod:' + vid, null);
        if (classifyPodcastRetention(ep, false) !== 'regenerable') continue;
        safeGmDelete('pod:' + vid);
        delete podIdx[vid];
        freedCount++;
        podModified = true;
      }
      if (podModified) {
        safeGmSet('pod_index', podIdx, { retryWithEviction: false });
      }
    }
    if (freedCount < 5) {
      const altIdx = normalizeIndexMap(safeGmGet('alt_title_index', {}));
      const altSorted = Object.entries(altIdx).sort((a, b) => (a[1] - b[1]) || a[0].localeCompare(b[0]));
      let altModified = false;
      for (const [vid] of altSorted) {
        if (freedCount >= 5) break;
        if (!vid || ('alt_title:' + vid) === targetKey) continue;
        safeGmDelete('alt_title:' + vid);
        delete altIdx[vid];
        freedCount++;
        altModified = true;
      }
      if (altModified) {
        safeGmSet('alt_title_index', altIdx, { retryWithEviction: false });
      }
    }
    return freedCount;
  }

  function safeGmSet(key, value, opts = {}) {
    if (key !== 'ytais_storage_schema' && isFutureStorageSchemaDeferred()) {
      return { ok: false, reason: 'future_schema_deferred' };
    }
    try {
      GM_setValue(key, value);
      return { ok: true, recoveredFromQuota: false };
    } catch (err) {
      const quotaErr = isStorageQuotaError(err);
      if (opts.retryWithEviction !== false) {
        const freed = freeRegenerableStorageForQuota(opts.excludeVideoId || '', key);
        if (freed > 0) {
          try {
            GM_setValue(key, value);
            return { ok: true, recoveredFromQuota: true, freedCount: freed };
          } catch (retryErr) {
            debugWarn('[YTAIS] Storage retry write failed for key:', redactSensitiveLogText(key), retryErr);
            return {
              ok: false,
              error: retryErr,
              reason: isStorageQuotaError(retryErr) ? 'quota_exceeded' : 'storage_error'
            };
          }
        }
      }
      debugWarn('[YTAIS] Storage write failed for key:', redactSensitiveLogText(key), err);
      return {
        ok: false,
        error: err,
        reason: quotaErr ? 'quota_exceeded' : 'storage_error'
      };
    }
  }
