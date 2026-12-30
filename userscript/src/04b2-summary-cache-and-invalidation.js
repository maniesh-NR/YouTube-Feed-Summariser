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

  function clearAllCache() {
    const openIds = getActiveProtectedWindowIds();
    const all = safeGmList();
    const rawIdx = safeGmGet('cache_index', {});
    const cacheMeta = getCacheMeta();
    const plan = planCacheClear({
      allStorageKeys: all,
      rawIndex: rawIdx,
      rawEntryBytes: cacheMeta.entryBytes,
      readValue: (k) => safeGmGet(k, null),
      openWindowIds: openIds,
      prevInvalidationSeq: cacheMeta.invalidationSeq,
      nowMs: Date.now()
    });

    for (const k of plan.deleteCacheKeys) {
      safeGmDelete(k);
    }
    for (const pk of plan.deletePodKeys) {
      safeGmDelete(pk);
    }

    const preservedOpenSet = new Set();
    for (const k of plan.preservedCacheKeys) {
      const vid = extractVideoIdFromCacheKey(k);
      if (vid) preservedOpenSet.add(vid);
    }

    safeGmSet('cache_index', plan.nextCacheIndex, { retryWithEviction: false });
    safeGmSet('cache_meta', {
      entryBytes: plan.nextCacheEntryBytes,
      invalidationSeq: plan.nextInvalidationSeq,
      videoInvalidatedAt: cacheMeta.videoInvalidatedAt || {},
      repairedAt: Date.now()
    }, { retryWithEviction: false });

    const nextPodIndex = {};
    const nextPodBytes = {};
    let preservedProtectedPodCount = 0;
    for (const pk of plan.preservedPodKeys) {
      const vid = pk.slice(4);
      const rawEp = safeGmGet(pk, null);
      const norm = normalizeLegacyPodcastEpisode(rawEp, vid);
      if (norm.episode) {
        nextPodIndex[vid] = normalizeTimestampValue(norm.episode.updatedAt, Date.now());
        nextPodBytes[vid] = estimateSerializedBytes(pk, norm.episode);
        if (hasPodcastUserInteractions(norm.episode)) {
          preservedProtectedPodCount++;
        }
      }
    }
    const prevPodMeta = getPodMeta();
    safeGmSet('pod_index', nextPodIndex, { retryWithEviction: false });
    safeGmSet('pod_meta', {
      entryBytes: nextPodBytes,
      invalidationSeq: plan.nextInvalidationSeq,
      repairedAt: Date.now(),
      migratedAt: prevPodMeta.migratedAt || 0
    }, { retryWithEviction: false });

    if (typeof getPinnedHistoryIds === 'function' && typeof setPinnedHistoryIds === 'function') {
      const pinned = getPinnedHistoryIds();
      if (pinned.length > 0) {
        const nextPinned = pinned.filter((id) => preservedOpenSet.has(id));
        if (nextPinned.length !== pinned.length) {
          setPinnedHistoryIds(nextPinned);
        }
      }
    }

    if (typeof updateDockHistoryTab === 'function') {
      updateDockHistoryTab();
    }

    return {
      clearedCacheCount: plan.deleteCacheKeys.length,
      clearedPodCount: plan.deletePodKeys.length,
      preservedCacheCount: plan.preservedCacheKeys.length,
      preservedOpenCount: preservedOpenSet.size,
      preservedProtectedPodCount,
      invalidationSeq: plan.nextInvalidationSeq
    };
  }

  function getAllCachedSummaries() {
    const rec = reconcileCacheIndex();
    const items = [];
    const seenIds = new Set();
    const index = rec.index;
    const sortedKeys = Object.keys(index).sort((a, b) => ((index[b] || 0) - (index[a] || 0)) || a.localeCompare(b));

    for (const k of sortedKeys) {
      if (!CACHE_PREFIXES.some((p) => k.startsWith(p))) continue;
      const videoId = extractVideoIdFromCacheKey(k);
      if (!videoId || seenIds.has(videoId)) continue;

      const entry = safeGmGet(k, null);
      if (isValidManagedCachePayload(entry)) {
        seenIds.add(videoId);
        const isTranscript = k.startsWith('trn:') || k.startsWith('trt:');
        const isTextSource = k.startsWith('sut:') || k.startsWith('trt:');
        const resolvedMode = isTranscript
          ? 'transcript'
          : normalizeHistoryModeValue(entry.mode) === 'podcast'
          ? 'podcast'
          : 'summary';
        items.push({
          key: k,
          videoId: entry.videoId || videoId,
          title: entry.title || `Video ${videoId}`,
          text: entry.text,
          mode: resolvedMode,
          source: isTextSource ? 'text' : 'video',
          persona: isTranscript ? 'executive' : normalizeSummaryPersona(entry.persona || extractPersonaFromCacheKey(k)),
          model: entry.model || '',
          ts: normalizeTimestampValue(entry.ts, normalizeTimestampValue(index[k], Date.now())),
          turns: Array.isArray(entry.turns) ? entry.turns : [],
          notes: Array.isArray(entry.notes) ? entry.notes : [],
          images: entry.images || null,
          fact: entry.fact || null
        });
      }
    }

    // Include standalone podcast episodes stored in pod_index that lack a summary/transcript entry
    const podIndex = normalizeIndexMap(safeGmGet('pod_index', {}));
    const sortedPodIds = Object.keys(podIndex).sort((a, b) => ((podIndex[b] || 0) - (podIndex[a] || 0)) || a.localeCompare(b));
    for (const vid of sortedPodIds) {
      if (!vid || seenIds.has(vid)) continue;
      const rawEp = safeGmGet('pod:' + vid, null);
      const norm = normalizeLegacyPodcastEpisode(rawEp, vid);
      if (!norm.episode) continue;
      seenIds.add(vid);
      const ep = norm.episode;
      const turnPreview = Array.isArray(ep.turns) && ep.turns.length > 0
        ? ep.turns
            .slice(0, 4)
            .map((t) => `${t?.speaker || 'Host'}: ${t?.text || ''}`.trim())
            .filter(Boolean)
            .join(' ')
            .slice(0, 260)
        : '';
      items.push({
        key: 'pod:' + vid,
        videoId: vid,
        title: ep.title || `Podcast (${vid})`,
        text: turnPreview || 'Multi-host podcast episode ready.',
        mode: 'podcast',
        source: 'video',
        persona: 'executive',
        model: ep.model || '',
        ts: normalizeTimestampValue(ep.updatedAt || ep.createdAt, normalizeTimestampValue(podIndex[vid], Date.now())),
        turns: [],
        notes: [],
        images: null,
        fact: null
      });
    }

    return items;
  }

  function countUniqueCachedVideoIds(allKeys, cacheIndexKeys = []) {
    const seenIds = new Set();
    const combined = [...(Array.isArray(cacheIndexKeys) ? cacheIndexKeys : []), ...(Array.isArray(allKeys) ? allKeys : [])];
    for (let i = 0; i < combined.length; i++) {
      const id = extractVideoIdFromCacheKey(combined[i]);
      if (id) seenIds.add(id);
    }
    return seenIds.size;
  }

  function getCachedSummariesCount() {
    const rawIndex = safeGmGet('cache_index', null);
    if (!rawIndex || typeof rawIndex !== 'object' || Array.isArray(rawIndex)) {
      const rec = reconcileCacheIndex();
      return countUniqueCachedVideoIds([], Object.keys(rec.index));
    }
    const cleanIndex = normalizeIndexMap(rawIndex);
    return countUniqueCachedVideoIds([], Object.keys(cleanIndex));
  }

  function shouldDeferBackgroundAltTitleFetch(options) {
    const opts = options || {};
    if (opts.hasCachedAltTitle || opts.hasTranscriptInMemoryOrMock || opts.isExplicitCall) {
      return { action: 'fetch_now', reason: opts.isExplicitCall ? 'explicit' : 'zero_network_cache' };
    }
    if (!opts.pageLoadSettled) {
      return { action: 'defer_until_load', reason: 'page_loading' };
    }
    if (opts.isIntersectingViewport === false) {
      return { action: 'observe_visibility', reason: 'offscreen' };
    }
    return { action: 'fetch_now', reason: 'visible_after_load' };
  }

  function isRelevantMutationSignal(sig) {
    if (!sig) return false;
    if (sig.type === 'attributes') {
      if (sig.attributeName === 'data-dearrow' || sig.attributeName === 'data-dearrow-title') {
        return true;
      }
      if (sig.attributeName === 'style' || sig.attributeName === 'class') {
        return Boolean(!sig.inNoiseSubtree && sig.inTitleOrDeArrowSubtree);
      }
      return false;
    }
    if (sig.inNoiseSubtree && !sig.inTitleOrDeArrowSubtree) {
      return false;
    }
    if (sig.type === 'characterData') {
      return Boolean(sig.inTitleOrDeArrowSubtree);
    }
    if (sig.type === 'childList') {
      return Boolean(sig.hasFeedOrDeArrowNodes || (sig.inTitleOrDeArrowSubtree && !sig.inNoiseSubtree));
    }
    return false;
  }

  const DEARROW_TITLE_LOWER_WORDS = new Set([
    'a', 'an', 'the', 'and', 'but', 'or', 'nor', 'for', 'yet', 'so',
    'as', 'at', 'by', 'in', 'of', 'on', 'per', 'to', 'via', 'vs', 'v'
  ]);
  const DEARROW_ACRONYM_ALLOW_SINGLE = new Set(['A', 'I']);

  function cleanDeArrowEmojis(title) {
    const raw = String(title || '');
    if (!raw.trim()) return '';
    try {
      const cleaned = raw
        .replace(/\s+(?=\p{Extended_Pictographic}|☆)(?=[^🅰🆎🅱🆑🅾])\S(?:\uFE0F?\uFE0E?\p{Emoji_Modifier}?\u200D?)+(?=\s|$)/gu, ' ')
        .replace(/(?=\p{Extended_Pictographic}|☆)(?=[^🅰🆎🅱🆑🅾])\S(?:\uFE0F?\uFE0E?\p{Emoji_Modifier}?\u200D?)*/gu, '')
        .replace(/[\uFE0E\uFE0F\u200D]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      return cleaned.length > 0 ? cleaned : raw.trim();
    } catch (_) {
      return raw.replace(/\s+/g, ' ').trim();
    }
  }

  function cleanDeArrowUnformattedTitle(title) {
    return String(title || '')
      .replace(/(^|\s)>(\S)/g, '$1$2')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isDeArrowStrictAcronym(word) {
    return /^[^\p{L}]*(\S\.)+(\S)?$/u.test(word);
  }

  function isDeArrowCompoundAcronym(word) {
    const core = word.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '');
    if (!core) return false;
    if (isDeArrowStrictAcronym(core)) return true;
    if (/^[A-Z]{2,5}(?:[-/][A-Z0-9]{1,5})+$/.test(core)) return true;
    if (/^[A-Z0-9]{2,5}[-/]\d+[A-Za-z]?$/.test(core)) return true;
    if (/^(?:JWST|NASA|RISC|ARM|CPU|GPU|API|SDK|LLM|RAG|TTS|FPS|DNA|RNA|CLI|HTML|CSS|JSON|SQL|USB|LED|OLED|HDMI|NVME|PCIe|GPT|HTTP|HTTPS|WiFi)$/i.test(core)) {
      return core === core.toUpperCase() || /^(?:PCIe|WiFi)$/.test(core);
    }
    return core.length >= 2 && core.length <= 4 && /^[A-Z0-9]+$/.test(core) && /[A-Z]/.test(core);
  }

  function cleanDeArrowPunctuation(title) {
    let trimmed = String(title || '').replace(/\s+/g, ' ').trim();
    if (!trimmed) return '';
    const words = trimmed.split(' ');
    const lastWord = words[words.length - 1] || '';
    const keepLast = isDeArrowStrictAcronym(lastWord) && lastWord.endsWith('.');
    if (!keepLast) {
      let qCount = 0;
      let cutIdx = trimmed.length - 1;
      while (cutIdx >= 0) {
        const ch = trimmed[cutIdx];
        if (ch === '?') {
          qCount++;
          cutIdx--;
        } else if (ch === '!' || ch === '.' || ch === ' ') {
          cutIdx--;
        } else {
          break;
        }
      }
      trimmed = trimmed.slice(0, cutIdx + 1).trim();
      if (qCount > 0 && trimmed) {
        trimmed += '?';
      }
    }
    const outWords = trimmed
      .split(' ')
      .map((w, idx, arr) => {
        if (idx === arr.length - 1) return w;
        if (/!{2,}$/.test(w) || (idx < arr.length - 1 && /!$/.test(w) && !/^[-:;~—–|]$/.test(arr[idx + 1]))) {
          return w.replace(/!+$/, '.');
        }
        return w;
      })
      .filter(Boolean);
    return outWords.join(' ').replace(/\s+/g, ' ').trim();
  }

  function formatDeArrowTitle(title, options = {}) {
    let out = String(title || '');
    if (!out.trim()) return '';
    if (options.cleanEmojis !== false) {
      out = cleanDeArrowEmojis(out);
    }
    out = cleanDeArrowUnformattedTitle(out);
    out = cleanDeArrowPunctuation(out);
    if (!out) return '';

    const mode = options.formatMode || 'clean';
    const words = out.split(' ');
    const multiAlphaWords = words.filter((w) => w.replace(/[^A-Za-z]/g, '').length >= 3);
    const allCapsWords = multiAlphaWords.filter((w) => {
      const core = w.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
      return core === core.toUpperCase() && !isDeArrowCompoundAcronym(w);
    });
    const isMostlyShouting =
      multiAlphaWords.length >= 2 && allCapsWords.length / multiAlphaWords.length >= 0.5;

    if (mode === 'original' || (mode === 'clean' && !isMostlyShouting)) {
      return out;
    }

    const effectiveMode = mode === 'clean' ? 'sentence' : mode;
    const formatted = words.map((word, idx) => {
      if (DEARROW_ACRONYM_ALLOW_SINGLE.has(word)) return word;
      if (isDeArrowCompoundAcronym(word)) return word;
      const isStart = idx === 0 || /^[-:;~—–|]$/.test(words[idx - 1]) || /[:?.!]$/.test(words[idx - 1]);
      const isEnd = idx === words.length - 1;
      const lowerCore = word.toLowerCase();
      if (effectiveMode === 'title') {
        if (!isStart && !isEnd && DEARROW_TITLE_LOWER_WORDS.has(lowerCore)) {
          return lowerCore;
        }
        return word.replace(/[A-Za-z][A-Za-z']*/, (m) => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase());
      }
      if (isStart) {
        return word.replace(/[A-Za-z][A-Za-z']*/, (m) => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase());
      }
      if (!isMostlyShouting && /^[A-Z][a-z]/.test(word)) {
        return word;
      }
      return lowerCore;
    });

    return formatted.join(' ').replace(/\s+/g, ' ').trim();
  }

  function classifyDeArrowDomState(snapshot) {
    const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
    const customTxt = norm(snapshot?.cbCustomTitleText);
    const origTxt = norm(snapshot?.originalTitleText);
    const explicitAttr = norm(snapshot?.explicitDeArrowTitleAttr);
    const showOrigTitleLower = norm(snapshot?.showOriginalTitleAttr).toLowerCase();
    const isShowFormattedAttr = showOrigTitleLower.includes('show formatted');

    if (explicitAttr && explicitAttr.toLowerCase() !== 'true') {
      return {
        hasDeArrowTitle: true,
        reason: 'explicit_attr',
        isShowingOriginalOverlay: Boolean(snapshot?.hasOriginalShownClass),
        detectedDeArrowTitle: explicitAttr,
        detectedOriginalTitle: origTxt
      };
    }

    if (snapshot?.hasCbCustomTitle) {
      if (!snapshot.cbCustomTitleHidden && customTxt.length > 0) {
        return {
          hasDeArrowTitle: true,
          reason: 'custom_title_active',
          isShowingOriginalOverlay: false,
          detectedDeArrowTitle: customTxt,
          detectedOriginalTitle: origTxt
        };
      }

      if (
        customTxt.length > 0 &&
        (!origTxt || customTxt.toLowerCase() !== origTxt.toLowerCase()) &&
        !isShowFormattedAttr
      ) {
        return {
          hasDeArrowTitle: true,
          reason: 'custom_title_toggled_original',
          isShowingOriginalOverlay: Boolean(snapshot.hasOriginalShownClass || !snapshot.originalTitleHidden),
          detectedDeArrowTitle: customTxt,
          detectedOriginalTitle: origTxt
        };
      }

      return {
        hasDeArrowTitle: false,
        reason: 'thumbnail_only_empty_custom',
        isShowingOriginalOverlay: false,
        detectedDeArrowTitle: '',
        detectedOriginalTitle: origTxt
      };
    }

    if (snapshot?.hasTitleButtonContainer || snapshot?.hasShowOriginalButton) {
      if (snapshot.hasOriginalShownClass && isShowFormattedAttr && !snapshot.hasExplicitDeArrowAttr && !snapshot.ytaisDearrowDataset) {
        return {
          hasDeArrowTitle: false,
          reason: 'thumbnail_only_formatted_marker',
          isShowingOriginalOverlay: false,
          detectedDeArrowTitle: '',
          detectedOriginalTitle: origTxt
        };
      }

      return {
        hasDeArrowTitle: true,
        reason: 'legacy_button_marker',
        isShowingOriginalOverlay: Boolean(snapshot.hasOriginalShownClass),
        detectedDeArrowTitle: origTxt,
        detectedOriginalTitle: origTxt
      };
    }

    if (snapshot?.hasExplicitDeArrowAttr || snapshot?.ytaisDearrowDataset) {
      return {
        hasDeArrowTitle: true,
        reason: 'explicit_attr',
        isShowingOriginalOverlay: Boolean(snapshot?.hasOriginalShownClass),
        detectedDeArrowTitle: explicitAttr || origTxt,
        detectedOriginalTitle: origTxt
      };
    }

    return {
      hasDeArrowTitle: false,
      reason: 'none',
      isShowingOriginalOverlay: false,
      detectedDeArrowTitle: '',
      detectedOriginalTitle: origTxt
    };
  }
