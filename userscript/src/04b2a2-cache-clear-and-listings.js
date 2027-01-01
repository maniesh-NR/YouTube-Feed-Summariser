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
